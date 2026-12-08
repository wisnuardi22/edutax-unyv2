import { emptyBadan1771Data, type BadanTarifScheme, type SptBadan1771Data, type SptDoc } from './types';

export interface BadanTaxBreakdown {
  pkpFasilitas: number;
  pkpNonFasilitas: number;
  pphFasilitas: number;
  pphNonFasilitas: number;
  totalPphTerutang: number;
  effectivePasal31E: boolean;
}

/**
 * Menghitung PPh Badan Terutang sesuai UU HPP (tarif umum 22%) dan
 * fasilitas pengurangan tarif 50% Pasal 31E UU PPh bagi WP Badan dengan
 * peredaran bruto sampai dengan Rp50.000.000.000.
 */
export function computeBadanTax(
  pkp: number,
  peredaranBruto: number,
  skemaTarif: BadanTarifScheme,
): BadanTaxBreakdown {
  const roundedPkp = Math.floor(Math.max(0, pkp) / 1000) * 1000;
  if (roundedPkp <= 0) {
    return {
      pkpFasilitas: 0,
      pkpNonFasilitas: 0,
      pphFasilitas: 0,
      pphNonFasilitas: 0,
      totalPphTerutang: 0,
      effectivePasal31E: false,
    };
  }

  const eligible31E = skemaTarif === 'PASAL_31E' && peredaranBruto > 0 && peredaranBruto <= 50_000_000_000;
  if (!eligible31E) {
    const tax = Math.floor(roundedPkp * 0.22);
    return {
      pkpFasilitas: 0,
      pkpNonFasilitas: roundedPkp,
      pphFasilitas: 0,
      pphNonFasilitas: tax,
      totalPphTerutang: tax,
      effectivePasal31E: false,
    };
  }

  if (peredaranBruto <= 4_800_000_000) {
    const tax = Math.floor(roundedPkp * 0.11);
    return {
      pkpFasilitas: roundedPkp,
      pkpNonFasilitas: 0,
      pphFasilitas: tax,
      pphNonFasilitas: 0,
      totalPphTerutang: tax,
      effectivePasal31E: true,
    };
  }

  const pkpFasilitas = Math.floor((4_800_000_000 / peredaranBruto) * roundedPkp);
  const pkpNonFasilitas = Math.max(0, roundedPkp - pkpFasilitas);
  const pphFasilitas = Math.floor(pkpFasilitas * 0.11);
  const pphNonFasilitas = Math.floor(pkpNonFasilitas * 0.22);

  return {
    pkpFasilitas,
    pkpNonFasilitas,
    pphFasilitas,
    pphNonFasilitas,
    totalPphTerutang: pphFasilitas + pphNonFasilitas,
    effectivePasal31E: true,
  };
}

export interface Badan1771Summary {
  data: SptBadan1771Data;
  totalBiayaUsaha: number;
  labaUsahaKomersial: number;
  labaBersihKomersial: number;
  totalKoreksiPositif: number;
  totalKoreksiNegatif: number;
  penghasilanNetoFiskal: number;
  pkp: number;
  tax: BadanTaxBreakdown;
  totalKreditPajak: number;
  /** Positif = Kurang Bayar PPh Pasal 29, Negatif = Lebih Bayar PPh Pasal 28A. */
  kurangLebihBayar: number;
  statusHasil: 'KURANG_BAYAR' | 'LEBIH_BAYAR' | 'NIHIL';
  angsuranPph25Berikutnya: number;
}

export function buildBadan1771Summary(spt: SptDoc): Badan1771Summary {
  const data = spt.badan1771 ?? emptyBadan1771Data();
  const totalBiayaUsaha =
    Math.max(0, data.biayaGaji) +
    Math.max(0, data.biayaSewa) +
    Math.max(0, data.biayaPenyusutan) +
    Math.max(0, data.biayaPemasaran) +
    Math.max(0, data.biayaOperasionalLain);

  const labaUsahaKomersial = Math.max(0, data.peredaranBruto) - Math.max(0, data.hpp) - totalBiayaUsaha;
  const labaBersihKomersial =
    labaUsahaKomersial + Math.max(0, data.penghasilanLuarUsaha) - Math.max(0, data.biayaLuarUsaha);

  const totalKoreksiPositif = data.koreksiPositif.reduce((s, r) => s + Math.max(0, r.jumlah), 0);
  const totalKoreksiNegatif = data.koreksiNegatif.reduce((s, r) => s + Math.max(0, r.jumlah), 0);

  const penghasilanNetoFiskal = labaBersihKomersial + totalKoreksiPositif - totalKoreksiNegatif;
  const pkp = Math.floor(Math.max(0, penghasilanNetoFiskal - Math.max(0, data.kompensasiKerugian)) / 1000) * 1000;

  const tax = computeBadanTax(pkp, Math.max(0, data.peredaranBruto), data.skemaTarif);

  const kreditNon25 =
    Math.max(0, data.kreditPph22) + Math.max(0, data.kreditPph23) + Math.max(0, data.kreditPph24);
  const totalKreditPajak = kreditNon25 + Math.max(0, data.angsuranPph25);
  const kurangLebihBayar = tax.totalPphTerutang - totalKreditPajak;
  const angsuranPph25Berikutnya = Math.floor(Math.max(0, tax.totalPphTerutang - kreditNon25) / 12);

  return {
    data,
    totalBiayaUsaha,
    labaUsahaKomersial,
    labaBersihKomersial,
    totalKoreksiPositif,
    totalKoreksiNegatif,
    penghasilanNetoFiskal,
    pkp,
    tax,
    totalKreditPajak,
    kurangLebihBayar,
    statusHasil: kurangLebihBayar > 0 ? 'KURANG_BAYAR' : kurangLebihBayar < 0 ? 'LEBIH_BAYAR' : 'NIHIL',
    angsuranPph25Berikutnya,
  };
}

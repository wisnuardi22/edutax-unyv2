import { emptyOp1770Data, type BupotDoc, type SptDoc, type SptOp1770Data } from './types';

/** Tabel PTKP sesuai UU PPh / UU HPP. */
export const PTKP_ANNUAL: Record<string, number> = {
  'TK/0': 54_000_000,
  'TK/1': 58_500_000,
  'TK/2': 63_000_000,
  'TK/3': 67_500_000,
  'K/0': 58_500_000,
  'K/1': 63_000_000,
  'K/2': 67_500_000,
  'K/3': 72_000_000,
};

/** Tarif progresif Pasal 17 ayat (1) huruf a UU PPh jo. UU HPP 7/2021. */
export function computePasal17Tax(pkp: number): number {
  const roundedPkp = Math.floor(Math.max(0, pkp) / 1000) * 1000;
  if (roundedPkp <= 0) return 0;

  const brackets: [number, number][] = [
    [60_000_000, 0.05],
    [250_000_000, 0.15],
    [500_000_000, 0.25],
    [5_000_000_000, 0.30],
    [Number.POSITIVE_INFINITY, 0.35],
  ];

  let prevLimit = 0;
  let tax = 0;
  for (const [limit, rate] of brackets) {
    if (roundedPkp <= prevLimit) break;
    const slice = Math.min(roundedPkp, limit) - prevLimit;
    tax += slice * rate;
    prevLimit = limit;
  }
  return Math.floor(tax);
}

/** PPh Final UMKM 0,5% (PP 55/2022) dengan batas tidak kena pajak Rp500 juta setahun untuk WP OP. */
export function computeUmkmFinalTaxOp(monthlyOmzet: number[]): {
  totalOmzet: number;
  omzetKenaPajak: number;
  pphTerutang: number;
} {
  let cumulative = 0;
  let taxableTotal = 0;
  for (const m of monthlyOmzet) {
    const val = Math.max(0, m);
    const prev = cumulative;
    cumulative += val;
    if (cumulative > 500_000_000) {
      const taxableThisMonth = prev >= 500_000_000 ? val : cumulative - 500_000_000;
      taxableTotal += taxableThisMonth;
    }
  }
  return {
    totalOmzet: cumulative,
    omzetKenaPajak: taxableTotal,
    pphTerutang: Math.floor(taxableTotal * 0.005),
  };
}

export interface Op1770Summary {
  data: SptOp1770Data;
  nettoUsaha: number;
  jumlahPenghasilanNeto: number;
  penghasilanNetoSetelahZakat: number;
  ptkpNominal: number;
  pkp: number;
  pphTerutang: number;
  kreditDariBupot: number;
  kreditBuktiPotongOp: number;
  totalKreditPajak: number;
  /** Positif = Kurang Bayar PPh Pasal 29, Negatif = Lebih Bayar PPh Pasal 28A. */
  kurangLebihBayar: number;
  statusHasil: 'KURANG_BAYAR' | 'LEBIH_BAYAR' | 'NIHIL';
  umkm: { totalOmzet: number; omzetKenaPajak: number; pphTerutang: number; kurangLebihUmkm: number };
  totalHarta: number;
  totalUtang: number;
}

export function buildOp1770Summary(spt: SptDoc, bupots: BupotDoc[]): Op1770Summary {
  const data = spt.op1770 ?? emptyOp1770Data();
  const nettoUsaha =
    data.metodePencatatan === 'NORMA'
      ? Math.round((Math.max(0, data.peredaranBrutoUsaha) * Math.max(0, data.normaPersen)) / 100)
      : Math.max(0, data.peredaranBrutoUsaha - data.hppDanBiayaUsaha);

  const jumlahPenghasilanNeto = nettoUsaha + Math.max(0, data.nettoPekerjaan) + Math.max(0, data.nettoLainnya);
  const penghasilanNetoSetelahZakat = Math.max(0, jumlahPenghasilanNeto - Math.max(0, data.zakatSumbangan) - Math.max(0, data.kompensasiKerugian));
  const ptkpNominal = PTKP_ANNUAL[data.ptkp] ?? PTKP_ANNUAL['TK/0'];
  const pkp = Math.floor(Math.max(0, penghasilanNetoSetelahZakat - ptkpNominal) / 1000) * 1000;
  const pphTerutang = computePasal17Tax(pkp);

  // Tarik otomatis bukti potong yang counterpartTin-nya sama dengan TIN OP ini pada tahun pajak terkait
  const matchingBupots = bupots.filter(
    (b) =>
      b.status === 'ISSUED' &&
      b.taxPeriodYear === spt.taxPeriodYear &&
      b.counterpartTin === spt.entityTin &&
      ['BPA1', 'BPA2', 'BP21', 'BPPU'].includes(b.kind),
  );
  const kreditDariBupot = matchingBupots.reduce((s, b) => s + Math.max(0, b.withheld), 0);
  const kreditBuktiPotongOp = data.buktiPotongOp.reduce((s, r) => s + Math.max(0, r.jumlahDipotong), 0);
  const totalKreditPajak =
    kreditDariBupot +
    kreditBuktiPotongOp +
    Math.max(0, data.kreditPph21Manual) +
    Math.max(0, data.kreditPph22_23) +
    Math.max(0, data.kreditPph24) +
    Math.max(0, data.angsuranPph25);

  const kurangLebihBayar = pphTerutang - totalKreditPajak;
  const umkmCalc = computeUmkmFinalTaxOp(data.omzetUmkmBulanan);

  return {
    data,
    nettoUsaha,
    jumlahPenghasilanNeto,
    penghasilanNetoSetelahZakat,
    ptkpNominal,
    pkp,
    pphTerutang,
    kreditDariBupot,
    kreditBuktiPotongOp,
    totalKreditPajak,
    kurangLebihBayar,
    statusHasil: kurangLebihBayar > 0 ? 'KURANG_BAYAR' : kurangLebihBayar < 0 ? 'LEBIH_BAYAR' : 'NIHIL',
    umkm: {
      ...umkmCalc,
      kurangLebihUmkm: umkmCalc.pphTerutang - Math.max(0, data.omzetUmkmSudahSetor),
    },
    totalHarta: data.harta.reduce((s, h) => s + Math.max(0, h.hargaPerolehan), 0),
    totalUtang: data.utang.reduce((s, u) => s + Math.max(0, u.saldoAkhir), 0),
  };
}

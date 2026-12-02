import { emptyPpn1111Data, type SptDoc, type TaxInvoiceDoc, type TaxInvoiceReturn } from './types';
import { activeInvoicesForPeriod, summarizeReturns } from './efaktur';

export interface Ppn1111Summary {
  keluaranInvoices: TaxInvoiceDoc[];
  masukanCredited: TaxInvoiceDoc[];
  masukanUncorrected: TaxInvoiceDoc[];
  returKeluaran: { dpp: number; ppn: number; count: number };
  returMasukan: { dpp: number; ppn: number; count: number };
  /** A2: Penyerahan yang PPN-nya harus dipungut sendiri (kode 01, 04, 05, 06, 09, 10). */
  dppDipungutSendiri: number;
  ppnDipungutSendiri: number;
  /** Penyerahan dipungut pemungut (02, 03). */
  dppPemungut: number;
  ppnPemungut: number;
  /** Penyerahan tidak dipungut / dibebaskan (07, 08) + manual. */
  dppTidakDipungut: number;
  dppDibebaskan: number;
  dppEkspor: number;
  totalPenyerahanDpp: number;
  /** Netto Pajak Keluaran dipungut sendiri setelah dikurangi Retur Keluaran. */
  ppnKeluaranNetto: number;
  /** B2: Pajak Masukan yang dapat dikreditkan dikurangi Retur Masukan. */
  dppMasukanKredit: number;
  ppnMasukanKreditBruto: number;
  ppnMasukanKreditNetto: number;
  kompensasiMasaLalu: number;
  ppnDisetorDimuka: number;
  totalPajakDapatDiperhitungkan: number;
  /** Positif = Kurang Bayar, Negatif = Lebih Bayar, 0 = Nihil. */
  kurangLebihBayar: number;
  statusHasil: 'KURANG_BAYAR' | 'LEBIH_BAYAR' | 'NIHIL';
  pendingSigningCount: number;
}

export function buildPpn1111Summary(
  spt: SptDoc,
  invoices: TaxInvoiceDoc[],
  returns: TaxInvoiceReturn[],
): Ppn1111Summary {
  const manual = spt.ppn1111 ?? emptyPpn1111Data();
  const keluaran = activeInvoicesForPeriod(invoices, spt.entityTin, spt.taxPeriodMonth, spt.taxPeriodYear, 'KELUARAN');
  const masukanCredited = activeInvoicesForPeriod(invoices, spt.entityTin, spt.taxPeriodMonth, spt.taxPeriodYear, 'MASUKAN');
  const masukanUncorrected = invoices.filter(
    (inv) =>
      inv.entityTin === spt.entityTin &&
      inv.direction === 'MASUKAN' &&
      inv.status === 'APPROVED' &&
      !inv.credited &&
      inv.taxPeriodMonth === spt.taxPeriodMonth &&
      inv.taxPeriodYear === spt.taxPeriodYear,
  );

  const pendingSigningCount = invoices.filter(
    (inv) =>
      inv.entityTin === spt.entityTin &&
      inv.status === 'SUBMITTED' &&
      inv.taxPeriodMonth === spt.taxPeriodMonth &&
      inv.taxPeriodYear === spt.taxPeriodYear,
  ).length;

  const isDipungutSendiri = (k: string) => ['01', '04', '05', '06', '09', '10'].includes(k);
  const isPemungut = (k: string) => ['02', '03'].includes(k);

  const dppDipungutSendiri = keluaran.filter((i) => isDipungutSendiri(i.kodeTransaksi)).reduce((s, i) => s + i.totalDpp, 0);
  const ppnDipungutSendiri = keluaran.filter((i) => isDipungutSendiri(i.kodeTransaksi)).reduce((s, i) => s + i.totalPpn, 0);
  const dppPemungut = keluaran.filter((i) => isPemungut(i.kodeTransaksi)).reduce((s, i) => s + i.totalDpp, 0);
  const ppnPemungut = keluaran.filter((i) => isPemungut(i.kodeTransaksi)).reduce((s, i) => s + i.totalPpn, 0);
  const dppTidakDipungut =
    keluaran.filter((i) => i.kodeTransaksi === '07').reduce((s, i) => s + i.totalDpp, 0) + manual.penyerahanTidakDipungut;
  const dppDibebaskan =
    keluaran.filter((i) => i.kodeTransaksi === '08').reduce((s, i) => s + i.totalDpp, 0) + manual.penyerahanDibebaskan;
  const dppEkspor = manual.penyerahanEkspor;

  const returKeluaran = summarizeReturns(returns, spt.entityTin, spt.taxPeriodMonth, spt.taxPeriodYear, 'RETUR_KELUARAN');
  const returMasukan = summarizeReturns(returns, spt.entityTin, spt.taxPeriodMonth, spt.taxPeriodYear, 'RETUR_MASUKAN');

  const ppnKeluaranNetto = Math.max(0, ppnDipungutSendiri - returKeluaran.ppn);
  const totalPenyerahanDpp = Math.max(
    0,
    dppDipungutSendiri + dppPemungut + dppTidakDipungut + dppDibebaskan + dppEkspor - returKeluaran.dpp,
  );

  const dppMasukanKredit = Math.max(0, masukanCredited.reduce((s, i) => s + i.totalDpp, 0) - returMasukan.dpp);
  const ppnMasukanKreditBruto = masukanCredited.reduce((s, i) => s + i.totalPpn, 0);
  const ppnMasukanKreditNetto = Math.max(0, ppnMasukanKreditBruto - returMasukan.ppn);

  const totalPajakDapatDiperhitungkan = ppnMasukanKreditNetto + manual.kompensasiMasaLalu + manual.ppnDisetorDimuka;
  const kurangLebihBayar = ppnKeluaranNetto - totalPajakDapatDiperhitungkan;

  return {
    keluaranInvoices: keluaran,
    masukanCredited,
    masukanUncorrected,
    returKeluaran,
    returMasukan,
    dppDipungutSendiri,
    ppnDipungutSendiri,
    dppPemungut,
    ppnPemungut,
    dppTidakDipungut,
    dppDibebaskan,
    dppEkspor,
    totalPenyerahanDpp,
    ppnKeluaranNetto,
    dppMasukanKredit,
    ppnMasukanKreditBruto,
    ppnMasukanKreditNetto,
    kompensasiMasaLalu: manual.kompensasiMasaLalu,
    ppnDisetorDimuka: manual.ppnDisetorDimuka,
    totalPajakDapatDiperhitungkan,
    kurangLebihBayar,
    statusHasil: kurangLebihBayar > 0 ? 'KURANG_BAYAR' : kurangLebihBayar < 0 ? 'LEBIH_BAYAR' : 'NIHIL',
    pendingSigningCount,
  };
}

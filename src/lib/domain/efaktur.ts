import type { TaxInvoiceDoc, TaxInvoiceItem, TaxInvoiceReturn } from './types';

export interface TransactionCodeOption {
  code: string;
  label: string;
  defaultRate: number;
  usesNilaiLain11_12: boolean;
}

/** Kode transaksi e-Faktur Coretax 01–10 beserta perlakuan PPN PMK 131/2024. */
export const EFAKTUR_TRANSACTION_CODES: TransactionCodeOption[] = [
  { code: '01', label: '01 — Penyerahan BKP/JKP kepada Selain Pemungut PPN (Umum / Barang Mewah)', defaultRate: 12, usesNilaiLain11_12: false },
  { code: '02', label: '02 — Penyerahan kepada Pemungut PPN Instansi Pemerintah', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '03', label: '03 — Penyerahan kepada Pemungut PPN Selain Instansi Pemerintah', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '04', label: '04 — DPP Nilai Lain (11/12 x Harga Jual sesuai PMK 131/2024)', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '05', label: '05 — Besaran Tertentu Pasal 9A UU PPN', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '06', label: '06 — Penyerahan Lainnya (Turis Asing / Tarif Khusus)', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '07', label: '07 — Penyerahan PPN Tidak Dipungut / Ditanggung Pemerintah', defaultRate: 0, usesNilaiLain11_12: false },
  { code: '08', label: '08 — Penyerahan BKP/JKP Dibebaskan dari Pengenaan PPN', defaultRate: 0, usesNilaiLain11_12: false },
  { code: '09', label: '09 — Penyerahan Aktiva yang Menurut Tujuan Semula Tidak Untuk Diperjualbelikan (Pasal 16D)', defaultRate: 12, usesNilaiLain11_12: true },
  { code: '10', label: '10 — Penyerahan Lainnya', defaultRate: 12, usesNilaiLain11_12: true },
];

export const KAP_KJS_OPTIONS: { code: string; label: string }[] = [
  { code: '411121-100', label: '411121-100 — PPh Pasal 21 Masa' },
  { code: '411122-100', label: '411122-100 — PPh Pasal 22' },
  { code: '411124-100', label: '411124-100 — PPh Pasal 23' },
  { code: '411125-200', label: '411125-200 — PPh Orang Pribadi Tahunan (Pasal 29)' },
  { code: '411125-100', label: '411125-100 — Angsuran PPh Pasal 25 Orang Pribadi' },
  { code: '411126-200', label: '411126-200 — PPh Badan Tahunan (Pasal 29)' },
  { code: '411127-100', label: '411127-100 — PPh Pasal 26' },
  { code: '411128-402', label: '411128-402 — PPh Final Pengalihan Hak atas Tanah/Bangunan' },
  { code: '411128-403', label: '411128-403 — PPh Final Sewa Tanah/Bangunan' },
  { code: '411128-420', label: '411128-420 — PPh Final UMKM 0,5% (PP 55/2022)' },
  { code: '411211-100', label: '411211-100 — PPN Dalam Negeri (Masa)' },
  { code: '411111-100', label: '411111-100 — Setoran Deposit Pajak' },
];

export function computeInvoiceItem(params: {
  id: string;
  jenis: 'BKP' | 'JKP';
  kodeBarangJasa: string;
  namaBarangJasa: string;
  satuan: string;
  hargaSatuan: number;
  jumlah: number;
  potonganHarga: number;
  kodeTransaksi: string;
  isLuxuryGood: boolean;
  ppnbmRate?: number;
}): TaxInvoiceItem {
  const hargaTotal = Math.max(0, Math.round(params.hargaSatuan * params.jumlah));
  const potongan = Math.max(0, Math.min(hargaTotal, Math.round(params.potonganHarga)));
  const dpp = Math.max(0, hargaTotal - potongan);
  const opt = EFAKTUR_TRANSACTION_CODES.find((c) => c.code === params.kodeTransaksi) ?? EFAKTUR_TRANSACTION_CODES[3];

  if (opt.defaultRate === 0) {
    return {
      id: params.id,
      jenis: params.jenis,
      kodeBarangJasa: params.kodeBarangJasa,
      namaBarangJasa: params.namaBarangJasa,
      satuan: params.satuan,
      hargaSatuan: params.hargaSatuan,
      jumlah: params.jumlah,
      potonganHarga: potongan,
      dpp,
      dppNilaiLain: 0,
      tarifPpn: 0,
      ppn: 0,
      ppnbm: 0,
    };
  }

  // Sesuai PMK 131/2024: barang mewah dikenai tarif 12% atas DPP penuh;
  // non-mewah (atau kode 04) memakai DPP Nilai Lain = 11/12 * DPP dan tarif 12% (= efektif 11%).
  const usesNilaiLain = !params.isLuxuryGood && (opt.usesNilaiLain11_12 || params.kodeTransaksi === '01');
  const dppNilaiLain = usesNilaiLain ? Math.round((dpp * 11) / 12) : dpp;
  const tarifPpn = 12;
  const ppn = Math.floor((dppNilaiLain * tarifPpn) / 100);
  const ppnbm = params.isLuxuryGood ? Math.floor((dpp * (params.ppnbmRate ?? 10)) / 100) : 0;

  return {
    id: params.id,
    jenis: params.jenis,
    kodeBarangJasa: params.kodeBarangJasa,
    namaBarangJasa: params.namaBarangJasa,
    satuan: params.satuan,
    hargaSatuan: params.hargaSatuan,
    jumlah: params.jumlah,
    potonganHarga: potongan,
    dpp,
    dppNilaiLain,
    tarifPpn,
    ppn,
    ppnbm,
  };
}

export function summarizeInvoiceItems(items: TaxInvoiceItem[]): {
  totalHargaJual: number;
  totalPotongan: number;
  totalDpp: number;
  totalDppNilaiLain: number;
  totalPpn: number;
  totalPpnbm: number;
} {
  return items.reduce(
    (acc, it) => ({
      totalHargaJual: acc.totalHargaJual + Math.round(it.hargaSatuan * it.jumlah),
      totalPotongan: acc.totalPotongan + it.potonganHarga,
      totalDpp: acc.totalDpp + it.dpp,
      totalDppNilaiLain: acc.totalDppNilaiLain + it.dppNilaiLain,
      totalPpn: acc.totalPpn + it.ppn,
      totalPpnbm: acc.totalPpnbm + it.ppnbm,
    }),
    { totalHargaJual: 0, totalPotongan: 0, totalDpp: 0, totalDppNilaiLain: 0, totalPpn: 0, totalPpnbm: 0 },
  );
}

/** Hitung total retur approved per arah untuk suatu badan & masa pajak. */
export function summarizeReturns(
  returns: TaxInvoiceReturn[],
  entityTin: string,
  month: number,
  year: number,
  direction: TaxInvoiceReturn['direction'],
): { dpp: number; ppn: number; count: number } {
  const list = returns.filter(
    (r) =>
      r.entityTin === entityTin &&
      r.status === 'APPROVED' &&
      r.direction === direction &&
      r.taxPeriodMonth === month &&
      r.taxPeriodYear === year,
  );
  return {
    dpp: list.reduce((s, r) => s + r.dppRetur, 0),
    ppn: list.reduce((s, r) => s + r.ppnRetur, 0),
    count: list.length,
  };
}

export function activeInvoicesForPeriod(
  invoices: TaxInvoiceDoc[],
  entityTin: string,
  month: number,
  year: number,
  direction: 'KELUARAN' | 'MASUKAN',
): TaxInvoiceDoc[] {
  return invoices.filter(
    (inv) =>
      inv.entityTin === entityTin &&
      inv.direction === direction &&
      inv.status === 'APPROVED' &&
      (direction === 'KELUARAN'
        ? inv.taxPeriodMonth === month && inv.taxPeriodYear === year
        : inv.credited && (inv.creditedPeriodMonth ?? inv.taxPeriodMonth) === month && (inv.creditedPeriodYear ?? inv.taxPeriodYear) === year),
  );
}

const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { computeInvoiceItem, summarizeInvoiceItems } = require('../src/lib/domain/efaktur.ts');
const { buildPpn1111Summary } = require('../src/lib/domain/ppn1111.ts');
const { buildOp1770Summary, computePasal17Tax, computeUmkmFinalTaxOp } = require('../src/lib/domain/op1770.ts');
const { generateUnderOverPaymentPdf } = require('../src/lib/domain/taxPdf.ts');
const { emptyManualRows, emptyOp1770Data, emptyPpn1111Data } = require('../src/lib/domain/types.ts');

test('e-Faktur PMK 131/2024 computes DPP Nilai Lain 11/12 and 12% PPN (11% effective)', () => {
  const item = computeInvoiceItem({
    id: 'i1',
    jenis: 'BKP',
    kodeBarangJasa: '847130',
    namaBarangJasa: 'Laptop',
    satuan: 'Unit',
    hargaSatuan: 12_000_000,
    jumlah: 1,
    potonganHarga: 0,
    kodeTransaksi: '04',
    isLuxuryGood: false,
  });
  assert.equal(item.dpp, 12_000_000);
  assert.equal(item.dppNilaiLain, 11_000_000);
  assert.equal(item.ppn, 1_320_000);

  const lux = computeInvoiceItem({
    id: 'i2',
    jenis: 'BKP',
    kodeBarangJasa: '8703',
    namaBarangJasa: 'Mobil Mewah',
    satuan: 'Unit',
    hargaSatuan: 100_000_000,
    jumlah: 1,
    potonganHarga: 0,
    kodeTransaksi: '01',
    isLuxuryGood: true,
    ppnbmRate: 20,
  });
  assert.equal(lux.dppNilaiLain, 100_000_000);
  assert.equal(lux.ppn, 12_000_000);
  assert.equal(lux.ppnbm, 20_000_000);

  const tot = summarizeInvoiceItems([item, lux]);
  assert.equal(tot.totalPpn, 13_320_000);
});

test('PPN 1111 deducts Retur Keluaran and credits Masukan minus Retur Masukan', () => {
  const spt = {
    id: 'ppn1',
    kind: 'PPN_1111',
    model: 'NORMAL',
    pembetulanKe: 0,
    entityTin: '0012345678910000',
    taxPeriodMonth: 12,
    taxPeriodYear: 2026,
    status: 'KONSEP',
    manualArticle21: emptyManualRows(),
    manualArticle26: emptyManualRows(),
    daftarIISendiri: [],
    daftarIIKumulatif: [],
    ppn1111: emptyPpn1111Data(),
  };

  const invoices = [
    {
      id: 'fk1', entityTin: '0012345678910000', direction: 'KELUARAN', status: 'APPROVED',
      kodeTransaksi: '04', statusKode: '0', nomorFaktur: '04002600000000001',
      tanggalFaktur: '2026-12-05', taxPeriodMonth: 12, taxPeriodYear: 2026,
      totalDpp: 20_000_000, totalPpn: 2_200_000, credited: false,
    },
    {
      id: 'fm1', entityTin: '0012345678910000', direction: 'MASUKAN', status: 'APPROVED',
      kodeTransaksi: '04', statusKode: '0', nomorFaktur: '04002600000009999',
      tanggalFaktur: '2026-12-02', taxPeriodMonth: 12, taxPeriodYear: 2026,
      totalDpp: 10_000_000, totalPpn: 1_100_000, credited: true,
      creditedPeriodMonth: 12, creditedPeriodYear: 2026,
    },
  ];
  const returns = [
    {
      id: 'rk1', entityTin: '0012345678910000', direction: 'RETUR_KELUARAN',
      taxPeriodMonth: 12, taxPeriodYear: 2026, dppRetur: 5_000_000, ppnRetur: 550_000, status: 'APPROVED',
    },
  ];
  const sum = buildPpn1111Summary(spt, invoices, returns);
  assert.equal(sum.ppnKeluaranNetto, 1_650_000);
  assert.equal(sum.ppnMasukanKreditNetto, 1_100_000);
  assert.equal(sum.kurangLebihBayar, 550_000);
  assert.equal(sum.statusHasil, 'KURANG_BAYAR');
});

test('SPT 1770 WPOP calculates Pasal 17 UU HPP, UMKM 500jt exemption, and Kurang/Lebih Bayar', () => {
  assert.equal(computePasal17Tax(60_000_000), 3_000_000);
  assert.equal(computePasal17Tax(100_000_000), 9_000_000);

  const umkm = computeUmkmFinalTaxOp([100_000_000, 200_000_000, 300_000_000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(umkm.totalOmzet, 600_000_000);
  assert.equal(umkm.omzetKenaPajak, 100_000_000);
  assert.equal(umkm.pphTerutang, 500_000);

  const spt = {
    id: 'op1', kind: 'OP_1770', model: 'NORMAL', pembetulanKe: 0,
    entityTin: '25091220079', taxPeriodMonth: 12, taxPeriodYear: 2026, status: 'KONSEP',
    manualArticle21: emptyManualRows(), manualArticle26: emptyManualRows(),
    daftarIISendiri: [], daftarIIKumulatif: [],
    op1770: { ...emptyOp1770Data(), ptkp: 'TK/0', nettoPekerjaan: 114_000_000, kreditPph21Manual: 4_000_000 },
  };
  const sum = buildOp1770Summary(spt, []);
  assert.equal(sum.pkp, 60_000_000);
  assert.equal(sum.pphTerutang, 3_000_000);
  assert.equal(sum.kurangLebihBayar, -1_000_000);
  assert.equal(sum.statusHasil, 'LEBIH_BAYAR');
});

test('generateUnderOverPaymentPdf emits valid PDF header and EOF', () => {
  const bytes = generateUnderOverPaymentPdf({
    sptId: 's1',
    jenisSpt: 'SPT Masa PPN (1111)',
    masaPajak: 'Desember 2026',
    model: 'Normal',
    taxpayerTin: '0012345678910000',
    taxpayerName: 'PT KARYA MANDIRI SEJAHTERA',
    taxpayerAddress: 'Jakarta',
    balance: -500_000,
    rincian: [{ uraian: 'PPN Kurang/Lebih', nilai: 'Rp 500.000' }],
    tindakLanjut: 'Kompensasi ke Masa Pajak Berikutnya',
    statusSpt: 'DILAPORKAN',
  });
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.includes('LEBIH BAYAR'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

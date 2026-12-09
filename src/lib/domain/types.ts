import type { RoleCode } from './roles';

/** Siklus hidup dokumen bukti pemotongan, mengikuti Coretax. */
export type DocStatus = 'DRAFT' | 'SUBMITTED' | 'ISSUED' | 'CANCELLED';

/** Tab daftar pada modul eBupot. */
export type DocTab = 'BELUM_TERBIT' | 'TELAH_TERBIT' | 'TIDAK_VALID';

export function tabOf(status: DocStatus): DocTab {
  if (status === 'ISSUED') return 'TELAH_TERBIT';
  if (status === 'CANCELLED') return 'TIDAK_VALID';
  return 'BELUM_TERBIT';
}

/** Sepuluh jenis dokumen pada modul eBupot (slide 65). */
export type BupotKind =
  | 'BPPU'   // Bukti Potong Pajak Unifikasi
  | 'BPNR'   // Bukti Potong Non Residen
  | 'BPSS'   // Bukti Potong Penyetoran Sendiri
  | 'BPDGG'  // Bukti Pemotongan Secara Digunggung
  | 'BP21'   // Final & Tidak Final Selain Pegawai Tetap
  | 'BP26'   // PPh Pasal 26 bagi WP Luar Negeri
  | 'BPA1'   // Masa Pajak Terakhir A1
  | 'BPA2'   // Masa Pajak Terakhir A2
  | 'BPMP'   // Bulanan Pegawai Tetap dengan TER
  | 'DOKLAIN'; // Dokumen yang dipersamakan

export interface TaxEntity {
  /** NPWP 16 digit. */
  tin: string;
  name: string;
  address: string;
  /** NITKU pusat selalu berakhiran 000000. */
  nitkuPusat: string;
}

export interface Tku {
  nitku: string;          // 22 digit: NPWP16 + 6 digit subunit
  entityTin: string;
  jenis: string;          // Kantor Cabang, Gudang, Unit Pemasaran, dst.
  nama: string;
  deskripsi: string;
  kluKode: string;
  kluDeskripsi: string;
  alamat: string;
  /** NIK 16 digit para PIC. Pusat hanya boleh 1 PIC, TKU boleh banyak. */
  picNiks: string[];
}

export interface Person {
  nik: string;            // 16 digit, jadi ID pengguna
  nama: string;
  alamat: string;
  negara: string;
  email?: string;
  phone?: string;
  npwp16?: string;
  /** false bila NIK tidak padan -> memicu sentinel 9990000000999000 */
  padan: boolean;
  /** Data kepegawaian — dipakai untuk auto-fill BPMP/BP21/BPA2 saat TIN/NIK cocok. */
  gender?: 'Pria' | 'Wanita';
  jabatan?: string;
  /** Status of Tax Exemption bawaan pegawai ini, mis. 'K/0', 'TK/1'. */
  ptkp?: string;
  statusPegawai?: 'Pegawai Tetap' | 'PNS' | 'P3K' | 'Pensiunan' | 'Bukan Pegawai';
  /** NIP/NRP — dipakai khusus BPA2. */
  nip?: string;
  /** Golongan (Class/Rank) PNS, mis. 'IIIa' — dipakai khusus BPA2. */
  golongan?: string;
  /** Gaji pokok / penghasilan bruto bulanan untuk konsistensi simulasi praktikum. */
  gajiBulanan?: number;
  /** NPWP Badan tempat pegawai ini bekerja, untuk konteks/validasi. */
  employerTin?: string;
}

/** Penugasan role: satu orang, satu badan, opsional dibatasi satu TKU. */
export interface RoleAssignment {
  id: string;
  personNik: string;
  entityTin: string;
  role: RoleCode;
  /** null = pihak terkait pusat (lihat semua TKU). Terisi = PIC TKU (terbatas). */
  scopeNitku: string | null;
}

export interface SignatureLog {
  provider: CertificateProvider;
  signerNik: string;
  signedAt: string;
}

/** Bentuk umum seluruh bukti pemotongan. Detail per jenis ada di `fields`. */
export interface BupotDoc {
  id: string;
  kind: BupotKind;
  entityTin: string;
  status: DocStatus;
  /** Nomor bupot, terbit hanya saat status ISSUED. */
  withholdingNumber: string | null;
  taxPeriodMonth: number;
  taxPeriodYear: number;
  /** NIK/NPWP penerima penghasilan. */
  counterpartTin: string;
  counterpartName: string;
  taxObjectCode: string;
  gross: number;
  rate: number;
  withheld: number;
  /** NITKU tempat pemotongan dilakukan. Dasar isolasi data antar cabang. */
  idPlaceOfBusinessActivity: string;
  createdByNik: string;
  createdAt: string;
  signature: SignatureLog | null;
  cancelledAt: string | null;
  fields: Record<string, unknown>;
}

export type SptKind = 'PPH_21_26' | 'PPH_UNIFIKASI' | 'PPN_1111' | 'OP_1770' | 'BADAN_1771';

/**
 * Lima status persis lima menu di sidebar "Surat Pemberitahuan (SPT)"
 * pada panduan Coretax: Konsep SPT, SPT Menunggu Pembayaran, SPT Dilaporkan,
 * SPT Ditolak, SPT Dibatalkan.
 */
export type SptStatus = 'KONSEP' | 'MENUNGGU_PEMBAYARAN' | 'DILAPORKAN' | 'DITOLAK' | 'DIBATALKAN';
export type SptModel = 'NORMAL' | 'PEMBETULAN';

/** Baris manual pada tabel B/C halaman utama, mengikuti slide 121-122. */
export interface SptManualRows {
  /** [14]/[17] Pembayaran PPh yang dipotong & dibayar selain mekanisme LS. */
  nonLsPayment: number;
  /** [15] Pembayaran PPh dengan SP2D, khusus instansi pemerintah. */
  sp2d: number;
  /** [16]/[18] PPh Ditanggung Pemerintah (DTP). */
  dtp: number;
  /** Item 5: PPh yang dibayar pada SPT yang diperbaiki. Hanya untuk Pembetulan. */
  paidOnCorrectedReturn: number;
}

export function emptyManualRows(): SptManualRows {
  return { nonLsPayment: 0, sp2d: 0, dtp: 0, paidOnCorrectedReturn: 0 };
}

export interface BillingInfo {
  kodeBilling: string;
  kapKjs: string;
  masaPajak: string; // MM-YYYY
  nominal: number;
  createdAt: string;
  /** Kode billing berlaku 48 jam sejak diterbitkan, meniru Coretax. */
  expiresAt: string;
}

export interface Declaration {
  agreed: boolean;
  signedAs: 'TAXPAYER' | 'REPRESENTATIVE';
  signerName: string;
}

/** Satu baris pada Daftar-II (PPh Setor Sendiri) SPT Masa PPh Unifikasi — slide 25-26. */
export interface DaftarIISetorSendiriRow {
  id: string;
  jenisPajak: string;
  kodeObjekPajak: string;
  objekPajak: string;
  dpp: number;
  tarif: number;
  pph: number;
  fasilitas: string;
}

export interface SptPpn1111Data {
  penyerahanEkspor: number;
  penyerahanTidakDipungut: number;
  penyerahanDibebaskan: number;
  kompensasiMasaLalu: number;
  ppnDisetorDimuka: number;
  lebihBayarAction: 'KOMPENSASI' | 'RESTITUSI';
}

export function emptyPpn1111Data(): SptPpn1111Data {
  return {
    penyerahanEkspor: 0,
    penyerahanTidakDipungut: 0,
    penyerahanDibebaskan: 0,
    kompensasiMasaLalu: 0,
    ppnDisetorDimuka: 0,
    lebihBayarAction: 'KOMPENSASI',
  };
}

export interface SptOpAssetRow {
  id: string;
  kodeHarta: string;
  namaHarta: string;
  tahunPerolehan: number;
  hargaPerolehan: number;
  keterangan: string;
}

export interface SptOpDebtRow {
  id: string;
  kodeUtang: string;
  pemberiPinjaman: string;
  alamatPemberi: string;
  tahunPeminjaman: number;
  saldoAkhir: number;
}

export interface SptOpFamilyRow {
  id: string;
  nama: string;
  nik: string;
  hubungan: string;
  pekerjaan: string;
}

export interface SptOpWithholdingRow {
  id: string;
  pemotongTin: string;
  pemotongName: string;
  nomorBukti: string;
  tanggal: string;
  jenisPajak: 'PPh 21' | 'PPh 22' | 'PPh 23' | 'PPh 24';
  jumlahDipotong: number;
}

export interface SptOp1770Data {
  ptkp: string;
  metodePencatatan: 'NORMA' | 'PEMBUKUAN';
  normaPersen: number;
  peredaranBrutoUsaha: number;
  hppDanBiayaUsaha: number;
  nettoPekerjaan: number;
  nettoLainnya: number;
  zakatSumbangan: number;
  kompensasiKerugian: number;
  kreditPph21Manual: number;
  kreditPph22_23: number;
  kreditPph24: number;
  angsuranPph25: number;
  penghasilanFinalLain: number;
  pphFinalLain: number;
  penghasilanBukanObjek: number;
  omzetUmkmBulanan: number[];
  omzetUmkmSudahSetor: number;
  lebihBayarAction: 'RESTITUSI' | 'KOMPENSASI';
  angsuranPph25Berikutnya: number;
  harta: SptOpAssetRow[];
  utang: SptOpDebtRow[];
  keluarga: SptOpFamilyRow[];
  buktiPotongOp: SptOpWithholdingRow[];
}

export function emptyOp1770Data(): SptOp1770Data {
  return {
    ptkp: 'TK/0',
    metodePencatatan: 'NORMA',
    normaPersen: 50,
    peredaranBrutoUsaha: 0,
    hppDanBiayaUsaha: 0,
    nettoPekerjaan: 0,
    nettoLainnya: 0,
    zakatSumbangan: 0,
    kompensasiKerugian: 0,
    kreditPph21Manual: 0,
    kreditPph22_23: 0,
    kreditPph24: 0,
    angsuranPph25: 0,
    penghasilanFinalLain: 0,
    pphFinalLain: 0,
    penghasilanBukanObjek: 0,
    omzetUmkmBulanan: Array(12).fill(0),
    omzetUmkmSudahSetor: 0,
    lebihBayarAction: 'RESTITUSI',
    angsuranPph25Berikutnya: 0,
    harta: [],
    utang: [],
    keluarga: [],
    buktiPotongOp: [],
  };
}

export interface SptBadanCorrectionRow {
  id: string;
  uraian: string;
  pasalDasar: string;
  jumlah: number;
}

export interface SptBadanShareholderRow {
  id: string;
  nama: string;
  npwpNik: string;
  jabatan: string;
  persenSaham: number;
  modalDisetor: number;
}

export type BadanTarifScheme = 'PASAL_31E' | 'UMUM_22';

export interface SptBadan1771Data {
  skemaTarif: BadanTarifScheme;
  peredaranBruto: number;
  hpp: number;
  biayaGaji: number;
  biayaSewa: number;
  biayaPenyusutan: number;
  biayaPemasaran: number;
  biayaOperasionalLain: number;
  penghasilanLuarUsaha: number;
  biayaLuarUsaha: number;
  koreksiPositif: SptBadanCorrectionRow[];
  koreksiNegatif: SptBadanCorrectionRow[];
  kompensasiKerugian: number;
  kreditPph22: number;
  kreditPph23: number;
  kreditPph24: number;
  angsuranPph25: number;
  penghasilanFinal: number;
  pphFinalTerutang: number;
  penghasilanBukanObjek: number;
  pengurusSaham: SptBadanShareholderRow[];
  lebihBayarAction: 'RESTITUSI' | 'KOMPENSASI';
}

export function emptyBadan1771Data(): SptBadan1771Data {
  return {
    skemaTarif: 'PASAL_31E',
    peredaranBruto: 0,
    hpp: 0,
    biayaGaji: 0,
    biayaSewa: 0,
    biayaPenyusutan: 0,
    biayaPemasaran: 0,
    biayaOperasionalLain: 0,
    penghasilanLuarUsaha: 0,
    biayaLuarUsaha: 0,
    koreksiPositif: [],
    koreksiNegatif: [],
    kompensasiKerugian: 0,
    kreditPph22: 0,
    kreditPph23: 0,
    kreditPph24: 0,
    angsuranPph25: 0,
    penghasilanFinal: 0,
    pphFinalTerutang: 0,
    penghasilanBukanObjek: 0,
    pengurusSaham: [],
    lebihBayarAction: 'RESTITUSI',
  };
}

export interface SptDoc {
  id: string;
  kind: SptKind;
  model: SptModel;
  pembetulanKe: number;
  entityTin: string;
  taxPeriodMonth: number;
  taxPeriodYear: number;
  status: SptStatus;
  manualArticle21: SptManualRows;
  manualArticle26: SptManualRows;
  /** Daftar-II Tabel I (Pembayaran Sendiri) — khusus kind PPH_UNIFIKASI. */
  daftarIISendiri: DaftarIISetorSendiriRow[];
  /** Daftar-II Tabel II (Pembayaran Kumulatif) — khusus kind PPH_UNIFIKASI. */
  daftarIIKumulatif: DaftarIISetorSendiriRow[];
  /** Khusus kind PPN_1111. */
  ppn1111?: SptPpn1111Data;
  /** Khusus kind OP_1770. */
  op1770?: SptOp1770Data;
  /** Khusus kind BADAN_1771. */
  badan1771?: SptBadan1771Data;
  declaration: Declaration;
  signature: SignatureLog | null;
  billing: BillingInfo | null;
  createdAt: string;
  submittedAt: string | null;
  rejectedReason: string | null;
  cancelledAt: string | null;
}

/** Sesi aktif: siapa yang login dan sedang mewakili badan mana (impersonating). */
export interface Session {
  personNik: string;
  personName: string;
  impersonatingTin: string | null;
  activeNitku: string | null;
  loggedInAt: string;
  isInstructor?: boolean;
}

export type TaxInvoiceDirection = 'KELUARAN' | 'MASUKAN';
export type TaxInvoiceStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REPLACED' | 'CANCELLED';

export interface TaxInvoiceItem {
  id: string;
  jenis: 'BKP' | 'JKP';
  kodeBarangJasa: string;
  namaBarangJasa: string;
  satuan: string;
  hargaSatuan: number;
  jumlah: number;
  potonganHarga: number;
  dpp: number;
  dppNilaiLain: number;
  tarifPpn: number; // 11 atau 12
  ppn: number;
  ppnbm: number;
}

export interface TaxInvoiceDoc {
  id: string;
  entityTin: string;
  direction: TaxInvoiceDirection;
  status: TaxInvoiceStatus;
  kodeTransaksi: string; // '01'..'10'
  statusKode: '0' | '1'; // 0 normal, 1 pengganti
  nomorFaktur: string | null;
  tanggalFaktur: string; // YYYY-MM-DD
  taxPeriodMonth: number;
  taxPeriodYear: number;
  counterpartTin: string;
  counterpartName: string;
  counterpartAddress: string;
  referensi: string;
  isLuxuryGood: boolean;
  items: TaxInvoiceItem[];
  totalHargaJual: number;
  totalPotongan: number;
  totalDpp: number;
  totalDppNilaiLain: number;
  totalPpn: number;
  totalPpnbm: number;
  /** Khusus Faktur Masukan: status pengkreditan (PDF hal. 32-33). */
  credited: boolean;
  creditedAt: string | null;
  creditedPeriodMonth: number | null;
  creditedPeriodYear: number | null;
  replacedInvoiceId: string | null;
  createdByNik: string;
  createdAt: string;
  approvedAt: string | null;
  cancelledAt: string | null;
  signature: SignatureLog | null;
}

export type TaxInvoiceReturnDirection = 'RETUR_KELUARAN' | 'RETUR_MASUKAN';

export interface TaxInvoiceReturn {
  id: string;
  entityTin: string;
  direction: TaxInvoiceReturnDirection;
  invoiceId: string;
  nomorFakturAsal: string;
  nomorRetur: string;
  tanggalRetur: string; // YYYY-MM-DD
  taxPeriodMonth: number;
  taxPeriodYear: number;
  counterpartTin: string;
  counterpartName: string;
  alasanRetur: string;
  dppRetur: number;
  ppnRetur: number;
  ppnbmRetur: number;
  status: 'DRAFT' | 'APPROVED' | 'CANCELLED';
  createdAt: string;
  approvedAt: string | null;
}

export interface BillingRecord {
  id: string;
  entityTin: string;
  kodeBilling: string;
  kapKjs: string;
  kapKjsLabel: string;
  masaPajak: string; // MM-YYYY
  nominal: number;
  uraian: string;
  sourceType: 'MANDIRI' | 'SPT' | 'TAGIHAN';
  sourceId?: string;
  status: 'AKTIF' | 'LUNAS' | 'KADALUWARSA';
  ntpn?: string | null;
  paidAt?: string | null;
  paidVia?: 'BANK_POS' | 'DEPOSIT' | null;
  createdAt: string;
  expiresAt: string;
}

export interface PbkRequest {
  id: string;
  entityTin: string;
  sourceBillingId: string;
  sourceKodeBilling: string;
  fromKapKjs: string;
  toKapKjs: string;
  toMasaPajak: string;
  nominal: number;
  reason: string;
  attachmentName: string;
  status: 'DISETUJUI' | 'DIAJUKAN';
  nomorPbk: string;
  createdAt: string;
}

/**
 * Lima penyedia sertifikat digital yang muncul pada dropdown "Jenis
 * Sertifikat Digital" (slide 20). Kode Otorisasi DJP memakai Passphrase;
 * empat lainnya adalah provider PSrE yang memakai ID Penandatangan (Signer ID).
 */
export type CertificateProvider = 'BRIN' | 'BSSN' | 'KODE_OTORISASI_DJP' | 'PERURI' | 'PRIVY_ID';

export interface SigningCredential {
  provider: CertificateProvider;
  /** Diisi bila provider adalah salah satu PSrE (bukan Kode Otorisasi DJP). */
  signerId: string | null;
  /** Diisi hanya bila provider adalah Kode Otorisasi DJP. */
  passphrase: string | null;
  bpeNumber: string;
  requestedAt: string;
  issuedAt: string;
}

/**
 * Identitas Orang Pribadi yang sedang login (Main Account), terpisah dari
 * `Person` yang menyimpan data pegawai/subjek pemotongan. Field ini yang
 * dipakai formulir Permohonan Kode Otorisasi/Sertifikat Digital (slide 17-22)
 * — permohonan itu hanya berlaku untuk Main Account, tidak untuk Badan yang
 * sedang diwakili.
 */
export interface MainAccountProfile {
  nik: string;
  nama: string;
  alamat: string;
  email: string;
  phone: string;
  signingCredential: SigningCredential | null;
}

export function emptyMainAccountProfile(nik: string, nama: string): MainAccountProfile {
  return { nik, nama, alamat: '', email: '', phone: '', signingCredential: null };
}

/**
 * Pihak Terkait & PIC (slide 23-33, "Penggantian PIC"). Berbeda dari PIC TKU
 * (`Tku.picNiks`, yang mengatur siapa PIC per Tempat Kegiatan Usaha), ini
 * adalah PIC tingkat Badan itu sendiri — satu-satunya orang yang punya akses
 * penuh mengelola seluruh fitur Coretax milik Badan tersebut dan menjadi
 * default penandatangan. Diakses lewat Informasi Umum → Pihak Terkait pada
 * akun Badan.
 */
export type RelatedPartyKind = 'RELATED_PERSON' | 'RELATED_TAXPAYER';
export type RelatedPersonRole = 'DIREKTUR' | 'KOMISARIS' | 'PEMEGANG_SAHAM' | 'WAKIL' | 'LAINNYA';

export interface RelatedParty {
  id: string;
  entityTin: string;
  kind: RelatedPartyKind;
  role: RelatedPersonRole;
  personNik: string;
  personName: string;
  nationality: string;
  countryOfOrigin: string;
  email: string;
  phone: string;
  passportNumber: string;
  /** Persentase saham, string bebas ("0", "25%", atau kosong) — opsional. */
  sharePercentage: string;
  /** Kriteria Pemilik Manfaat (beneficial owner), opsional, kosong bila tak berlaku. */
  beneficialOwnerCriteria: string;
  /** "Apakah Penanggung Jawab" — hanya satu yang boleh true per Badan. */
  isPic: boolean;
  /**
   * Selalu false di praktikum ini: kolom "Adalah Data Eksternal" pada
   * Coretax asli menandai baris yang masuk lewat integrasi sistem lain
   * (mis. AHU Online), bukan diketik manual — tidak ada jalur seperti itu
   * di simulasi ini, jadi field ini tidak diekspos sebagai input pengguna.
   */
  isExternalData: boolean;
  validFrom: string;  // dd-mm-yyyy
  validTo: string | null;
}

export interface AuditEvent {
  id: string;
  at: string;
  actorNik: string;
  action: string;
  context: string;
}

/**
 * "Jenis Wajib Pajak" dan "Kategori Wajib Pajak" pada kolom tabel Pihak
 * Terkait (slide gambar ke-2/3 revisi) adalah klasifikasi status pajak orang
 * itu SENDIRI — bukan jabatannya di badan (itu `role`, dua konsep berbeda
 * yang orthogonal). Untuk Related Person nilainya selalu sama, sesuai
 * screenshot; untuk Related Taxpayer memakai klasifikasi badan.
 */
export function taxpayerClassification(kind: RelatedPartyKind): { jenis: string; kategori: string } {
  return kind === 'RELATED_PERSON'
    ? { jenis: 'Orang Pribadi atau Warisan Belum Terbagi', kategori: 'Orang Pribadi' }
    : { jenis: 'Badan', kategori: 'Dalam Negeri' };
}

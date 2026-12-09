import type { Database } from '../storage/db';
import { getSigningCredential } from '../storage/db';
import { buildBadan1771Summary } from './badan1771';
import { buildOp1770Summary } from './op1770';
import { buildPpn1111Summary } from './ppn1111';

export type PracticumModuleId = 'modul-1' | 'modul-2' | 'modul-3' | 'modul-4' | 'modul-5';

export interface PracticumIndicator {
  label: string;
  passed: boolean;
}

export interface PracticumModuleDef {
  id: PracticumModuleId;
  number: number;
  title: string;
  subtitle: string;
  primaryRoute: string;
  primaryRouteLabel: string;
  secondaryRoutes?: { href: string; label: string }[];
  materi: string[];
  tujuan: string[];
  studiKasus: string;
  dataSimulasi: { label: string; nilai: string }[];
  instruksi: string[];
  output: string[];
  evaluate: (db: Database) => PracticumIndicator[];
}

export const PRACTICUM_MODULES: PracticumModuleDef[] = [
  {
    id: 'modul-1',
    number: 1,
    title: 'Manajemen Akses dan Sertifikat Digital',
    subtitle: 'Otorisasi 2 sumbu Coretax, TKU, PIC, dan Kode Otorisasi DJP',
    primaryRoute: '/manajemen-akses',
    primaryRouteLabel: 'Buka Manajemen Akses',
    secondaryRoutes: [
      { href: '/portal/sertifikat-digital', label: 'Buka Sertifikat Digital' },
      { href: '/portal', label: 'Buka Portal Saya' },
    ],
    materi: [
      'Otorisasi Coretax bekerja pada dua sumbu: Jenis Pajak (BP21, Unifikasi, Faktur Pajak, SPT) dan Tempat Kegiatan Usaha (TKU).',
      'PIC Badan memiliki akses penuh terhadap seluruh fitur Badan, sedangkan PIC TKU dibatasi hanya pada NITKU cabangnya.',
      'Kode Otorisasi DJP / Sertifikat Digital hanya dapat diajukan dari Main Account (Orang Pribadi) untuk menandatangani dokumen perpajakan.',
    ],
    tujuan: [
      'Mengelola identitas Main Account dan melakukan impersonating akun Wajib Pajak Badan.',
      'Mendaftarkan orang/pegawai, menambahkan TKU cabang beserta PIC TKU, dan menetapkan role akses.',
      'Mengajukan, mengaktifkan, dan menguji validasi passphrase Kode Otorisasi DJP.',
    ],
    studiKasus:
      'Anda bertindak sebagai administrator perpajakan PT KARYA MANDIRI SEJAHTERA (0012345678910000). Anda diminta mengaktifkan Kode Otorisasi DJP pada Main Account, menambahkan TKU Cabang Yogyakarta (subunit 000001), mendaftarkan staf pajak baru, dan menetapkan role akses pembuat draft & penandatangan.',
    dataSimulasi: [
      { label: 'WP Badan', nilai: 'PT KARYA MANDIRI SEJAHTERA (NPWP: 0012345678910000)' },
      { label: 'Orang Baru (Padan)', nilai: 'NIK 3404051203900001 — Andi Pratama, Jl. Kaliurang Km 5, Sleman' },
      { label: 'TKU Cabang', nilai: 'Subunit 000001 — Kantor Cabang Yogyakarta (KLU 46511)' },
      { label: 'Sertifikat Digital', nilai: 'Kode Otorisasi DJP (Passphrase: Praktikum2026! atau 123456)' },
    ],
    instruksi: [
      'Pastikan dropdown identitas kanan atas berada di Main Account, lalu buka Portal Saya → Sertifikat Digital.',
      'Pilih Kode Otorisasi DJP, isi Passphrase, unggah foto verifikasi identitas, centang pernyataan, dan ajukan hingga terbit Nomor BPE.',
      'Pindah identitas (impersonating) ke PT KARYA MANDIRI SEJAHTERA melalui dropdown kanan atas.',
      'Buka Manajemen Akses: tambah orang pada tab Orang & Pihak Terkait, tambah TKU 000001 pada tab Tempat Kegiatan Usaha, dan tetapkan role pada tab Wakil/Kuasa Saya.',
    ],
    output: [
      'Kode Otorisasi DJP aktif beserta Nomor BPE 12 digit.',
      'Minimal 1 TKU cabang (selain pusat 000000) dan penugasan role aktif pada PT KARYA MANDIRI SEJAHTERA.',
    ],
    evaluate: (db) => {
      const nik = db.session?.personNik;
      const cred = getSigningCredential(db, nik);
      const hasBranchTku = db.tkus.some((t) => !t.nitku.endsWith('000000'));
      const hasRole = db.roleAssignments.length > 0;
      const hasExtraPerson = db.persons.length > 10;
      return [
        { label: 'Sertifikat Digital / Kode Otorisasi DJP aktif pada Main Account', passed: !!cred },
        { label: 'Wajib Pajak Badan PT KARYA MANDIRI SEJAHTERA tersedia', passed: db.entities.length > 0 },
        { label: 'Minimal 1 TKU cabang (selain 000000) terdaftar', passed: hasBranchTku },
        { label: 'Role akses ditetapkan pada Wakil/Kuasa Saya (atau tambah orang baru)', passed: hasRole || hasExtraPerson },
      ];
    },
  },
  {
    id: 'modul-2',
    number: 2,
    title: 'SPT Tahunan Wajib Pajak Orang Pribadi (1770)',
    subtitle: 'Penghitungan penghasilan neto, PTKP, tarif Pasal 17 UU HPP, dan Harta/Utang',
    primaryRoute: '/spt',
    primaryRouteLabel: 'Buka Daftar SPT (Pilih 1770)',
    materi: [
      'SPT Tahunan 1770 digunakan WP Orang Pribadi yang memiliki penghasilan dari pekerjaan, usaha/pekerjaan bebas (Norma/Pembukuan), atau penghasilan lainnya.',
      'Penghasilan Kena Pajak (PKP) dihitung dari Penghasilan Neto dikurangi Zakat wajib, Kompensasi Kerugian, dan PTKP, dibulatkan ke bawah ribuan penuh.',
      'PPh Terutang dihitung dengan tarif progresif Pasal 17 UU HPP (5%, 15%, 25%, 30%, 35%) dikurangi kredit pajak (PPh 21, 22, 23, 24, 25).',
    ],
    tujuan: [
      'Menyusun konsep SPT Tahunan 1770 dari Main Account.',
      'Menginput penghasilan pekerjaan, usaha (Norma NPPN), harta, utang, keluarga, dan bukti potong.',
      'Memverifikasi status Kurang Bayar (PPh Pasal 29) atau Lebih Bayar (PPh Pasal 28A) dan melaporkannya.',
    ],
    studiKasus:
      'Ramda / RAKA memiliki status PTKP K/1 (Rp 63.000.000). Sepanjang tahun 2025 ia memperoleh penghasilan neto pekerjaan Rp 120.000.000, jasa konsultasi bebas dengan peredaran bruto Rp 300.000.000 (Norma 50% = Rp 150.000.000), penghasilan lain Rp 15.000.000, serta membayar zakat wajib Rp 5.000.000. Kredit pajak: Bukti Potong PPh 21 Rp 4.500.000, PPh 22/23 Rp 2.000.000, dan angsuran PPh 25 Rp 12.000.000.',
    dataSimulasi: [
      { label: 'Status PTKP & Zakat', nilai: 'K/1 (Rp 63.000.000) | Zakat Wajib: Rp 5.000.000' },
      { label: 'Usaha/Bebas (L-3)', nilai: 'NORMA 50% × Rp 300.000.000 = Neto Rp 150.000.000' },
      { label: 'Pekerjaan & Lain (Induk)', nilai: 'Neto Pekerjaan Rp 120.000.000 | Lainnya Rp 15.000.000' },
      { label: 'Kredit Pajak (L-1 & L-3)', nilai: 'PPh 21 Rp 4.500.000 + PPh 22/23 Rp 2.000.000 + PPh 25 Rp 12.000.000' },
      { label: 'Kunci Rujukan', nilai: 'PKP Rp 217.000.000 | PPh Terutang Rp 26.550.000 | Kurang Bayar Rp 8.050.000' },
    ],
    instruksi: [
      'Pastikan identitas aktif di header adalah Main Account, lalu buka Surat Pemberitahuan (SPT) → + Buat Konsep SPT → pilih SPT Tahunan Orang Pribadi (1770).',
      'Pada tab L-3, pilih metode NORMA, isi Peredaran Bruto 300000000, Persentase 50, Kredit PPh 22/23 2000000, dan Angsuran PPh 25 12000000.',
      'Pada tab L-1, tambahkan minimal 1 Harta, 1 Utang, anggota keluarga, dan Bukti Potong PPh 21 sebesar 4500000.',
      'Pada tab Induk (1770), pilih PTKP K/1, isi Neto Pekerjaan 120000000, Neto Lainnya 15000000, Zakat 5000000, cek angka Kurang Bayar Rp 8.050.000, lalu klik Bayar dan Lapor.',
    ],
    output: [
      'SPT Tahunan 1770 berstatus DILAPORKAN dengan Kode Billing KAP 411125-200 lunas.',
      'PDF Ringkasan Kurang/Lebih Bayar dan Daftar Harta/Utang tercatat lengkap.',
    ],
    evaluate: (db) => {
      const opSpts = db.spts.filter((s) => s.kind === 'OP_1770');
      const hasOp = opSpts.length > 0;
      const hasAssets = opSpts.some((s) => buildOp1770Summary(s, db.bupots).totalHarta > 0);
      const hasIncome = opSpts.some((s) => buildOp1770Summary(s, db.bupots).jumlahPenghasilanNeto > 0);
      const reported = opSpts.some((s) => s.status === 'DILAPORKAN');
      return [
        { label: 'Konsep SPT Tahunan OP (1770) telah dibuat', passed: hasOp },
        { label: 'Penghasilan neto pekerjaan/usaha sudah terisi', passed: hasIncome },
        { label: 'Daftar Harta pada Lampiran L-1 sudah dicatat', passed: hasAssets },
        { label: 'SPT Tahunan OP 1770 berhasil ditandatangani & DILAPORKAN', passed: reported },
      ];
    },
  },
  {
    id: 'modul-3',
    number: 3,
    title: 'SPT Tahunan Wajib Pajak Badan (1771)',
    subtitle: 'Rekonsiliasi fiskal, fasilitas Pasal 31E UU PPh, dan PPh Pasal 29/25',
    primaryRoute: '/spt',
    primaryRouteLabel: 'Buka Daftar SPT (Pilih 1771)',
    materi: [
      'Rekonsiliasi fiskal menyesuaikan laba komersial menjadi penghasilan neto fiskal melalui koreksi positif (biaya non-deductible Pasal 9) dan koreksi negatif (penghasilan final/selisih penyusutan).',
      'Tarif PPh Badan umum adalah 22%. WP Badan dengan peredaran bruto s.d. Rp 50.000.000.000 berhak atas fasilitas pengurangan tarif 50% (menjadi 11%) atas bagian PKP dari omzet s.d. Rp 4.800.000.000 (Pasal 31E).',
    ],
    tujuan: [
      'Menyusun laporan peredaran usaha, HPP, dan biaya usaha komersial di Lampiran 1771-II.',
      'Melakukan koreksi fiskal positif dan negatif pada Lampiran 1771-I.',
      'Menghitung PKP, PPh Badan Pasal 31E, kredit pajak (PPh 22/23/25), serta melaporkan SPT 1771.',
    ],
    studiKasus:
      'PT KARYA MANDIRI SEJAHTERA membukukan peredaran bruto Rp 6.000.000.000, HPP Rp 4.000.000.000, Biaya Gaji Rp 800.000.000, dan Bunga Deposito Rp 50.000.000 (Laba Komersial Rp 1.250.000.000). Koreksi Positif: Sanksi Pajak Rp 25.000.000 & Biaya Jamuan tanpa nominatif Rp 75.000.000. Koreksi Negatif: Bunga Deposito Rp 50.000.000 & Selisih Penyusutan Rp 20.000.000. Kompensasi rugi Rp 80.000.000. Kredit: PPh 22 Rp 18.400.000, PPh 23 Rp 12.000.000, PPh 25 Rp 108.000.000.',
    dataSimulasi: [
      { label: '1771-II (Usaha)', nilai: 'Omzet Rp 6.000.000.000 | HPP Rp 4.000.000.000 | Biaya Gaji Rp 800.000.000' },
      { label: '1771-I (Luar Usaha & Koreksi)', nilai: 'Penghasilan Luar Usaha Rp 50.000.000 | Positif Rp 100.000.000 | Negatif Rp 70.000.000' },
      { label: 'Induk & 1771-III', nilai: 'Kompensasi Rugi Rp 80.000.000 | Kredit PPh 22+23+25 = Rp 138.400.000' },
      { label: 'Kunci Rujukan', nilai: 'PKP Rp 1.200.000.000 | PPh Terutang Rp 158.400.000 | Kurang Bayar PPh 29 Rp 20.000.000' },
    ],
    instruksi: [
      'Pastikan identitas aktif di header adalah PT KARYA MANDIRI SEJAHTERA, buka Surat Pemberitahuan (SPT) → + Buat Konsep SPT → pilih SPT Tahunan Wajib Pajak Badan (1771).',
      'Isi Lampiran 1771-II (Omzet, HPP, Biaya Gaji), lalu isi Lampiran 1771-I (Penghasilan Luar Usaha, Koreksi Positif & Negatif).',
      'Isi Lampiran 1771-III (Kredit PPh 22, 23, dan Angsuran PPh 25) dan muat pengurus di Lampiran 1771-IV & V.',
      'Di tab Induk (1771), isi Kompensasi Kerugian 80000000, verifikasi Kurang Bayar Rp 20.000.000, lalu klik Bayar dan Lapor (KAP 411126-200).',
    ],
    output: [
      'SPT Tahunan Badan 1771 berstatus DILAPORKAN dengan pelunasan Kode Billing KAP 411126-200.',
      'Estimasi Angsuran PPh Pasal 25 tahun berikutnya Rp 10.666.666/bulan.',
    ],
    evaluate: (db) => {
      const badanSpts = db.spts.filter((s) => s.kind === 'BADAN_1771');
      const hasBadan = badanSpts.length > 0;
      const hasKoreksi = badanSpts.some((s) => {
        const sum = buildBadan1771Summary(s);
        return sum.totalKoreksiPositif > 0 || sum.totalKoreksiNegatif > 0;
      });
      const hasPkp = badanSpts.some((s) => buildBadan1771Summary(s).pkp > 0);
      const reported = badanSpts.some((s) => s.status === 'DILAPORKAN');
      return [
        { label: 'Konsep SPT Tahunan WP Badan (1771) telah dibuat', passed: hasBadan },
        { label: 'Rekonsiliasi fiskal (koreksi positif/negatif) sudah diisi', passed: hasKoreksi },
        { label: 'Penghasilan Kena Pajak (PKP) Badan telah terhitung', passed: hasPkp },
        { label: 'SPT Tahunan Badan 1771 berhasil DILAPORKAN', passed: reported },
      ];
    },
  },
  {
    id: 'modul-4',
    number: 4,
    title: 'e-Bupot (PPh 21, PPh 23, dan PPh Final Pasal 4(2))',
    subtitle: 'Pembuatan, validasi NIK/NPWP, penerbitan bukti potong, dan posting ke SPT Masa',
    primaryRoute: '/ebupot/bppu',
    primaryRouteLabel: 'Buka eBupot BPPU (Unifikasi)',
    secondaryRoutes: [
      { href: '/ebupot/bpmp', label: 'Buka eBupot BPMP (Pegawai Tetap)' },
      { href: '/ebupot/bp21', label: 'Buka eBupot BP21 (Selain Pegawai Tetap)' },
    ],
    materi: [
      'e-Bupot terbagi menjadi kelompok PPh 21/26 (BPMP untuk pegawai tetap menggunakan TER, BP21 untuk bukan pegawai/final) dan PPh Unifikasi (BPPU untuk Pasal 4(2), 15, 22, 23, 26).',
      'Dokumen yang baru dibuat berstatus DRAFT/SUBMITTED pada tab Belum Terbit dan baru memperoleh Nomor Bukti Potong serta masuk ke SPT Masa setelah diterbitkan (ISSUED).',
    ],
    tujuan: [
      'Membuat bukti pemotongan PPh 21 Pegawai Tetap (BPMP) atau Selain Pegawai Tetap (BP21).',
      'Membuat bukti pemotongan PPh Unifikasi (BPPU) untuk objek Pasal 4(2) Sewa dan Pasal 23 Jasa.',
      'Menerbitkan bukti potong dan memverifikasi rekapitulasi otomatis di SPT Masa PPh.',
    ],
    studiKasus:
      'PT KARYA MANDIRI SEJAHTERA membayar gaji bulan berjalan kepada Ramda (NIK 1871121205870009, PTKP K/0, Gaji Rp 10.000.000) pada BPMP, membayar jasa konsultasi pajak kepada Maya Sari (NIK 3273010311930008, Rp 25.000.000) pada BPPU Pasal 23 (tarif 2% = Rp 500.000), dan membayar sewa kantor kepada Ramda (Rp 50.000.000) pada BPPU Pasal 4(2) (tarif 10% = Rp 5.000.000).',
    dataSimulasi: [
      { label: 'BPMP (Pegawai Tetap)', nilai: 'NIK 1871121205870009 (Ramda, K/0) | Penghasilan Bruto Rp 10.000.000' },
      { label: 'BPPU #1 (PPh 4(2) Final)', nilai: 'NIK 1871121205870009 | Persewaan Tanah/Bangunan | DPP Rp 50.000.000 → PPh Rp 5.000.000' },
      { label: 'BPPU #2 (PPh 23)', nilai: 'NIK 3273010311930008 (Maya Sari) | Jasa Konsultan | DPP Rp 25.000.000 → PPh Rp 500.000' },
      { label: 'Total PPh Unifikasi', nilai: 'Rp 5.500.000 (otomatis masuk Induk SPT Masa PPh Unifikasi)' },
    ],
    instruksi: [
      'Pada akun PT KARYA MANDIRI SEJAHTERA, buka menu eBupot → Bukti Pemotongan Bulanan Pegawai Tetap (BPMP), buat & terbitkan 1 bupot untuk Ramda (Bruto 10000000).',
      'Buka eBupot → BPPU, klik + Create eBupot BPU untuk membuat bupot Sewa Tanah/Bangunan (DPP 50000000) dan bupot Jasa Konsultan Pasal 23 (DPP 25000000).',
      'Pada tab Belum Terbit di BPPU, centang kedua dokumen lalu klik Terbitkan hingga berpindah ke tab Telah Terbit (ISSUED).',
      'Buka menu Surat Pemberitahuan (SPT) → buat SPT Masa PPh Unifikasi atau PPh 21/26 untuk melihat angka bupot masuk otomatis.',
    ],
    output: [
      'Bukti potong BPMP dan minimal 2 bukti potong BPPU berstatus ISSUED dengan nomor bukti potong resmi.',
    ],
    evaluate: (db) => {
      const issuedBppu = db.bupots.filter((b) => b.kind === 'BPPU' && b.status === 'ISSUED');
      const issued21 = db.bupots.filter((b) => ['BPMP', 'BP21', 'BPA2'].includes(b.kind) && b.status === 'ISSUED');
      const hasSptPph = db.spts.some((s) => s.kind === 'PPH_UNIFIKASI' || s.kind === 'PPH_21_26');
      return [
        { label: 'Minimal 1 bukti potong PPh 21 (BPMP/BP21) berstatus ISSUED', passed: issued21.length >= 1 },
        { label: 'Minimal 2 bukti potong PPh Unifikasi (BPPU) berstatus ISSUED', passed: issuedBppu.length >= 2 },
        { label: 'SPT Masa PPh (21/26 atau Unifikasi) telah dibuat dari hasil bupot', passed: hasSptPph },
      ];
    },
  },
  {
    id: 'modul-5',
    number: 5,
    title: 'e-Faktur dan SPT Masa PPN 1111',
    subtitle: 'Faktur Keluaran, Faktur Masukan (Credited), Retur, dan Pelaporan PPN 1111',
    primaryRoute: '/e-faktur',
    primaryRouteLabel: 'Buka e-Faktur',
    secondaryRoutes: [{ href: '/spt', label: 'Buka SPT Masa PPN (1111)' }],
    materi: [
      'Sesuai PMK 131/2024, penyerahan non-mewah (kode 01/04) memakai DPP Nilai Lain = 11/12 × Harga Jual dengan tarif 12% (efektif 11%).',
      'Faktur Pajak Keluaran harus disetujui (APPROVED) dan memperoleh NSFP 17 digit; Faktur Pajak Masukan harus dikreditkan (Credit Invoices) agar masuk ke Lampiran B2 SPT Masa PPN 1111.',
      'Nota Retur mengurangi Pajak Keluaran atau Pajak Masukan pada masa diterbitkannya retur.',
    ],
    tujuan: [
      'Membuat, meng-upload, dan menandatangani Faktur Pajak Keluaran hingga berstatus APPROVED.',
      'Mengkreditkan Faktur Pajak Masukan (termasuk data pre-populated) dan menerbitkan Nota Retur.',
      'Menyusun SPT Masa PPN (1111), menghitung PPN Kurang/Lebih Bayar, dan melaporkannya.',
    ],
    studiKasus:
      'PT KARYA MANDIRI SEJAHTERA menerbitkan 2 Faktur Keluaran kode 04: (1) PT MAJU BERSAMA Rp 60.000.000 (PPN Rp 6.600.000) dan (2) CV SENTOSA ABADI Rp 30.000.000 (PPN Rp 3.300.000), lalu menerbitkan Retur Keluaran Rp 10.000.000 (PPN Retur Rp 1.100.000). Pada Pajak Masukan, PKP mengkreditkan 2 faktur pre-populated (Rp 1.320.000 + Rp 660.000) serta Kompensasi Masa Lalu Rp 500.000.',
    dataSimulasi: [
      { label: 'Keluaran #1 (Kode 04)', nilai: 'PT MAJU BERSAMA (0123456789012000) | DPP Rp 60.000.000 → PPN Rp 6.600.000' },
      { label: 'Keluaran #2 (Kode 04)', nilai: 'CV SENTOSA ABADI (0234567890123000) | DPP Rp 30.000.000 → PPN Rp 3.300.000' },
      { label: 'Retur Keluaran', nilai: 'Atas CV SENTOSA ABADI | DPP Retur Rp 10.000.000 → PPN Retur Rp 1.100.000' },
      { label: 'Masukan (Pre-populated)', nilai: 'Kreditkan 2 faktur seed (Rp 1.320.000 + Rp 660.000 = Rp 1.980.000)' },
      { label: 'Kunci Rujukan 1111', nilai: 'Keluaran Netto Rp 8.800.000 − (Masukan Rp 1.980.000 + Kompensasi Rp 500.000) = Kurang Bayar Rp 6.320.000' },
    ],
    instruksi: [
      'Buka menu e-Faktur → Pajak Keluaran → + Buat Pajak Keluaran, buat 2 faktur kode 04 di atas lalu klik Upload & TTD hingga status APPROVED.',
      'Buka sidebar Pajak Masukan, centang faktur masukan yang tersedia lalu klik Credit Invoices.',
      'Buka sidebar Retur Faktur Pajak → buat 1 Nota Retur Keluaran atas faktur CV SENTOSA ABADI sebesar 10000000.',
      'Buka Surat Pemberitahuan (SPT) → + Buat Konsep SPT → SPT Masa PPN (Formulir 1111), isi Kompensasi Masa Lalu 500000 di Induk II.E, lalu klik Bayar dan Lapor.',
    ],
    output: [
      'Minimal 2 Faktur Keluaran APPROVED, Faktur Masukan berstatus Credited, dan 1 Nota Retur APPROVED.',
      'SPT Masa PPN (1111) berstatus DILAPORKAN.',
    ],
    evaluate: (db) => {
      const keluaranApproved = db.taxInvoices.filter((f) => f.direction === 'KELUARAN' && f.status === 'APPROVED');
      const masukanCredited = db.taxInvoices.filter((f) => f.direction === 'MASUKAN' && f.credited);
      const hasReturn = db.taxInvoiceReturns.some((r) => r.status === 'APPROVED');
      const ppnReported = db.spts.some((s) => {
        if (s.kind !== 'PPN_1111') return false;
        buildPpn1111Summary(s, db.taxInvoices, db.taxInvoiceReturns);
        return s.status === 'DILAPORKAN';
      });
      return [
        { label: 'Minimal 2 Faktur Pajak Keluaran berstatus APPROVED', passed: keluaranApproved.length >= 2 },
        { label: 'Minimal 1 Faktur Pajak Masukan sudah dikreditkan (Credited)', passed: masukanCredited.length >= 1 },
        { label: 'Minimal 1 Nota Retur Faktur Pajak berstatus APPROVED', passed: hasReturn },
        { label: 'SPT Masa PPN (1111) berhasil disusun dan DILAPORKAN', passed: ppnReported },
      ];
    },
  },
];

export function getPracticumModule(id: PracticumModuleId): PracticumModuleDef {
  return PRACTICUM_MODULES.find((m) => m.id === id) ?? PRACTICUM_MODULES[0];
}

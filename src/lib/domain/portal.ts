import type { Database } from '@/lib/storage/db';

/**
 * Identitas contoh persis slide 15-16 panduan: RAKA sebagai Main Account.
 * Nama badan sengaja DIGANTI dari "PT NYA RAKA" (jelas nama plesetan/
 * placeholder ala DJP) menjadi nama perusahaan yang terasa sungguhan, sesuai
 * permintaan eksplisit — NPWP-nya tetap sama seperti contoh (0012345678910000).
 */
export const MAIN_ACCOUNT_SEED = { nik: '3271022601770007', name: 'RAKA' };
export const INSTRUCTOR_SEED = { nik: '0099887766550000', name: 'Norviana' };

export const PRACTICE_PERSON_SEEDS = [
  {
    nik: '1871121205870009',
    npwp16: '1871121205870009',
    nama: 'Ramda',
    alamat: 'Jl. Pendidikan No. 1, Yogyakarta',
    negara: 'Indonesia',
    email: 'ramda@edutax.ac.id',
    phone: '081234567890',
    gender: 'Pria',
    jabatan: 'Staf Keuangan',
    ptkp: 'K/0',
    statusPegawai: 'Pegawai Tetap',
    nip: '198507012010011001',
    golongan: 'IIIa',
    gajiBulanan: 10_000_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3404051503890002',
    npwp16: '3404051503890002',
    nama: 'Siti Rahmawati',
    alamat: 'Jl. Kaliurang No. 12, Sleman',
    negara: 'Indonesia',
    email: 'siti.rahmawati@edutax.ac.id',
    phone: '081234567891',
    gender: 'Wanita',
    jabatan: 'Kepala Bagian Umum',
    ptkp: 'K/1',
    statusPegawai: 'PNS',
    nip: '198903152012022002',
    golongan: 'IIIb',
    gajiBulanan: 12_500_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3471081108920003',
    npwp16: '3471081108920003',
    nama: 'Budi Santoso',
    alamat: 'Jl. Malioboro No. 45, Yogyakarta',
    negara: 'Indonesia',
    email: 'budi.santoso@edutax.ac.id',
    phone: '081234567892',
    gender: 'Pria',
    jabatan: 'Staf IT',
    ptkp: 'TK/0',
    statusPegawai: 'Pegawai Tetap',
    nip: '199208112015011003',
    golongan: 'IIa',
    gajiBulanan: 8_500_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3372022009910004',
    npwp16: '3372022009910004',
    nama: 'Dewi Kusuma',
    alamat: 'Jl. Slamet Riyadi No. 78, Surakarta',
    negara: 'Indonesia',
    email: 'dewi.kusuma@edutax.ac.id',
    phone: '081234567893',
    gender: 'Wanita',
    jabatan: 'Bendahara',
    ptkp: 'TK/0',
    statusPegawai: 'Pegawai Tetap',
    nip: '199109202016022004',
    golongan: 'IIIa',
    gajiBulanan: 9_500_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3578040207880005',
    npwp16: '3578040207880005',
    nama: 'Ahmad Fauzi',
    alamat: 'Jl. Diponegoro No. 5, Surabaya',
    negara: 'Indonesia',
    email: 'ahmad.fauzi@edutax.ac.id',
    phone: '081234567894',
    gender: 'Pria',
    jabatan: 'Kepala Divisi Operasional',
    ptkp: 'K/2',
    statusPegawai: 'PNS',
    nip: '198804072009011005',
    golongan: 'IVa',
    gajiBulanan: 15_000_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3216091412870006',
    npwp16: '3216091412870006',
    nama: 'Rina Marlina',
    alamat: 'Jl. Ahmad Yani No. 23, Bogor',
    negara: 'Indonesia',
    email: 'rina.marlina@edutax.ac.id',
    phone: '081234567895',
    gender: 'Wanita',
    jabatan: 'Staf Administrasi',
    ptkp: 'K/0',
    statusPegawai: 'Pegawai Tetap',
    nip: '198712142011022006',
    golongan: 'IIb',
    gajiBulanan: 7_500_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3175051006950007',
    npwp16: '3175051006950007',
    nama: 'Hendra Wijaya',
    alamat: 'Jl. Fatmawati No. 67, Jakarta Selatan',
    negara: 'Indonesia',
    email: 'hendra.wijaya@edutax.ac.id',
    phone: '081234567896',
    gender: 'Pria',
    jabatan: 'Pensiunan Staf',
    ptkp: 'K/0',
    statusPegawai: 'Pensiunan',
    gajiBulanan: 5_000_000,
    employerTin: '0012345678910000',
  },
  {
    nik: '3273010311930008',
    npwp16: '3273010311930008',
    nama: 'Maya Sari',
    alamat: 'Jl. Braga No. 34, Bandung',
    negara: 'Indonesia',
    email: 'maya.sari@edutax.ac.id',
    phone: '081234567897',
    gender: 'Wanita',
    jabatan: 'Konsultan Pajak',
    ptkp: 'TK/0',
    statusPegawai: 'Bukan Pegawai',
    gajiBulanan: 25_000_000,
    employerTin: '0012345678910000',
  },
  {
    // Contoh pegawai berstatus asing/WNA — untuk menguji toggle Foreign Employee di BPMP.
    nik: '9500000000000009',
    npwp16: '9500000000000009',
    nama: 'John Smith',
    alamat: 'Apartment Menteng Park, Jakarta Pusat',
    negara: 'Amerika Serikat',
    email: 'john.smith@edutax.ac.id',
    phone: '081234567898',
    gender: 'Pria',
    jabatan: 'Advisor Teknis',
    ptkp: 'TK/0',
    statusPegawai: 'Pegawai Tetap',
    nip: '200001012021011009',
    golongan: '-',
    gajiBulanan: 30_000_000,
    employerTin: '0012345678910000',
  },
  {
    // Contoh NIK yang SENGAJA tidak padan — untuk menguji sentinel 9990000000999000.
    nik: '3200000000000010',
    nama: 'Contoh Tidak Padan',
    alamat: 'Tidak diketahui',
    negara: 'Indonesia',
    employerTin: '0012345678910000',
    padan: false,
  },
] as const;

export const PRACTICE_VENDOR_SEEDS = [
  {
    tin: '0134567890123000',
    name: 'PT SUMBER MAKMUR ELEKTRONIK',
    address: 'Jl. Gajah Mada No. 88, Jakarta Barat',
    peran: 'Vendor / PKP Penjual (Faktur Masukan)',
  },
  {
    tin: '0245678901234000',
    name: 'CV GRAHA KOMPUTINDO JAYA',
    address: 'Jl. Gejayan No. 14, Sleman, DIY',
    peran: 'Vendor Jasa IT / PKP Penjual (Faktur Masukan)',
  },
  {
    tin: '0123456789012000',
    name: 'PT MAJU BERSAMA',
    address: 'Jl. HR Rasuna Said Kav. 10, Jakarta Selatan',
    peran: 'Pelanggan / PKP Pembeli (Faktur Keluaran)',
  },
  {
    tin: '0234567890123000',
    name: 'CV SENTOSA ABADI',
    address: 'Jl. Pemuda No. 45, Semarang',
    peran: 'Pelanggan / PKP Pembeli (Faktur Keluaran)',
  },
  {
    tin: '0356789012345000',
    name: 'PT MITRA JAYA LOGISTIK',
    address: 'Jl. Perak Timur No. 120, Surabaya',
    peran: 'Vendor Logistik / PKP Penjual (Faktur Masukan)',
  },
] as const;

export const SEED_ENTITY = {
  tin: '0012345678910000',
  name: 'PT KARYA MANDIRI SEJAHTERA',
  address: 'Jl. Sudirman Kav. 25, Jakarta Pusat',
};

/**
 * Mengisi identitas contoh begitu mahasiswa login, supaya dropdown identitas
 * langsung terisi (Main Account + satu Taxpayer) tanpa perlu pendaftaran
 * manual lebih dulu. Dipanggil dari halaman login, dijaga idempoten lewat
 * pengecekan TIN supaya tidak dobel kalau mahasiswa login berkali-kali.
 */
export function ensureSeedData(db: Database, customUser?: { nik: string; name: string }) {
  const mainNik = customUser?.nik || db.session?.personNik || MAIN_ACCOUNT_SEED.nik;
  const mainName = customUser?.name || db.session?.personName || MAIN_ACCOUNT_SEED.name;

  if (!db.entities.some((e) => e.tin === SEED_ENTITY.tin)) {
    db.entities.push({
      tin: SEED_ENTITY.tin,
      name: SEED_ENTITY.name,
      address: SEED_ENTITY.address,
      nitkuPusat: `${SEED_ENTITY.tin}000000`,
    });
    db.tkus.push({
      nitku: `${SEED_ENTITY.tin}000000`,
      entityTin: SEED_ENTITY.tin,
      jenis: 'Pusat',
      nama: SEED_ENTITY.name,
      deskripsi: 'Tempat kegiatan usaha pusat',
      kluKode: '',
      kluDeskripsi: '',
      alamat: SEED_ENTITY.address,
      picNiks: [mainNik],
    });
  }

  const tku = db.tkus.find((t) => t.entityTin === SEED_ENTITY.tin && t.jenis === 'Pusat');
  if (tku && !tku.picNiks.includes(mainNik)) {
    tku.picNiks.push(mainNik);
  }

  if (!db.relatedParties.some((p) => p.entityTin === SEED_ENTITY.tin && p.personNik === mainNik)) {
    db.relatedParties.push({
      id: crypto.randomUUID(),
      entityTin: SEED_ENTITY.tin,
      kind: 'RELATED_PERSON',
      role: 'WAKIL',
      personNik: mainNik,
      personName: mainName,
      nationality: 'Indonesia',
      countryOfOrigin: 'Indonesia',
      email: `${mainNik.toLowerCase()}@student.uny.ac.id`,
      phone: '+628****6789',
      passportNumber: '',
      sharePercentage: '',
      beneficialOwnerCriteria: '',
      isPic: true,
      isExternalData: false,
      validFrom: new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-'),
      validTo: null,
    });
  }

  // Alamat, email, dan nomor telepon di bawah ini tertulis eksplisit pada
  // slide Permohonan Sertifikat Digital sebagai contoh nilai yang "akan
  // terisi secara otomatis oleh sistem" — disemai di sini supaya formulir
  // itu langsung terisi penuh sejak kunjungan pertama, tanpa mahasiswa harus
  // mengetik alamat/kontak sendiri lebih dulu.
  if (!db.signingCredentialsByAccount) {
    db.signingCredentialsByAccount = {};
  }
  if (!db.mainAccountProfile) {
    db.mainAccountProfile = {
      nik: mainNik,
      nama: mainName,
      alamat: 'Jl. Jenderal Gatot Subroto Kav. 40-42, Senayan, Kebayoran Baru, Jakarta Selatan',
      email: `${mainNik.toLowerCase()}@student.uny.ac.id`,
      phone: '+628123456789',
      signingCredential: db.signingCredentialsByAccount[mainNik] ?? null,
    };
  } else if (customUser) {
    const prevNik = db.mainAccountProfile.nik?.trim();
    if (prevNik && db.mainAccountProfile.signingCredential && !db.signingCredentialsByAccount[prevNik]) {
      db.signingCredentialsByAccount[prevNik] = db.mainAccountProfile.signingCredential;
    }
    db.mainAccountProfile.nik = mainNik;
    db.mainAccountProfile.nama = mainName;
    if (!db.mainAccountProfile.email) {
      db.mainAccountProfile.email = `${mainNik.toLowerCase()}@student.uny.ac.id`;
    }
    db.mainAccountProfile.signingCredential =
      db.signingCredentialsByAccount[mainNik] ??
      (prevNik === mainNik ? db.mainAccountProfile.signingCredential : null);
  }

  for (const person of PRACTICE_PERSON_SEEDS) {
    if (!db.persons.some((p) => p.nik === person.nik)) {
      // Default padan: true, kecuali seed itu sendiri sudah menyatakan false
      // (dipakai untuk contoh "NIK tidak padan" — lihat entri terakhir di atas).
      db.persons.push({ padan: true, ...person });
    }
  }

  // Pre-populasi Faktur Pajak Masukan dari lawan transaksi PKP (mengikuti Panduan
  // Coretax hal. 32: daftar pajak masukan terprepopulasi otomatis oleh sistem).
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  if (!db.taxInvoices) db.taxInvoices = [];
  if (!db.taxInvoiceReturns) db.taxInvoiceReturns = [];
  if (!db.billings) db.billings = [];
  if (!db.pbks) db.pbks = [];
  if (typeof db.depositBalance !== 'number' || (db.depositBalance === 0 && db.billings.length === 0)) {
    db.depositBalance = 5_000_000;
  }

  const hasSeedMasukan = db.taxInvoices.some(
    (f) => f.entityTin === SEED_ENTITY.tin && f.direction === 'MASUKAN',
  );
  if (!hasSeedMasukan) {
    const isoDate = `${curYear}-${String(curMonth).padStart(2, '0')}-10`;
    const isoDate2 = `${curYear}-${String(curMonth).padStart(2, '0')}-15`;
    db.taxInvoices.push(
      {
        id: 'seed-pm-1',
        entityTin: SEED_ENTITY.tin,
        direction: 'MASUKAN',
        status: 'APPROVED',
        kodeTransaksi: '04',
        statusKode: '0',
        nomorFaktur: `0400${String(curYear).slice(-2)}00000001021`,
        tanggalFaktur: isoDate,
        taxPeriodMonth: curMonth,
        taxPeriodYear: curYear,
        counterpartTin: '0134567890123000',
        counterpartName: 'PT SUMBER MAKMUR ELEKTRONIK',
        counterpartAddress: 'Jl. Gajah Mada No. 88, Jakarta Barat',
        referensi: 'INV-SME-2026-019',
        isLuxuryGood: false,
        items: [
          {
            id: 'seed-pm-1-item-1',
            jenis: 'BKP',
            kodeBarangJasa: '847130',
            namaBarangJasa: 'Laptop Kerja Operasional (10 Unit)',
            satuan: 'Unit',
            hargaSatuan: 12_000_000,
            jumlah: 1,
            potonganHarga: 0,
            dpp: 12_000_000,
            dppNilaiLain: 11_000_000,
            tarifPpn: 12,
            ppn: 1_320_000,
            ppnbm: 0,
          },
        ],
        totalHargaJual: 12_000_000,
        totalPotongan: 0,
        totalDpp: 12_000_000,
        totalDppNilaiLain: 11_000_000,
        totalPpn: 1_320_000,
        totalPpnbm: 0,
        credited: false,
        creditedAt: null,
        creditedPeriodMonth: null,
        creditedPeriodYear: null,
        replacedInvoiceId: null,
        createdByNik: '0134567890123000',
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        cancelledAt: null,
        signature: null,
      },
      {
        id: 'seed-pm-2',
        entityTin: SEED_ENTITY.tin,
        direction: 'MASUKAN',
        status: 'APPROVED',
        kodeTransaksi: '04',
        statusKode: '0',
        nomorFaktur: `0400${String(curYear).slice(-2)}00000004412`,
        tanggalFaktur: isoDate2,
        taxPeriodMonth: curMonth,
        taxPeriodYear: curYear,
        counterpartTin: '0245678901234000',
        counterpartName: 'CV GRAHA KOMPUTINDO JAYA',
        counterpartAddress: 'Jl. Gejayan No. 14, Sleman, DIY',
        referensi: 'INV-GKJ-2026-088',
        isLuxuryGood: false,
        items: [
          {
            id: 'seed-pm-2-item-1',
            jenis: 'JKP',
            kodeBarangJasa: '620200',
            namaBarangJasa: 'Jasa Pemeliharaan Sistem & Jaringan Kantor',
            satuan: 'Paket',
            hargaSatuan: 6_000_000,
            jumlah: 1,
            potonganHarga: 0,
            dpp: 6_000_000,
            dppNilaiLain: 5_500_000,
            tarifPpn: 12,
            ppn: 660_000,
            ppnbm: 0,
          },
        ],
        totalHargaJual: 6_000_000,
        totalPotongan: 0,
        totalDpp: 6_000_000,
        totalDppNilaiLain: 5_500_000,
        totalPpn: 660_000,
        totalPpnbm: 0,
        credited: false,
        creditedAt: null,
        creditedPeriodMonth: null,
        creditedPeriodYear: null,
        replacedInvoiceId: null,
        createdByNik: '0245678901234000',
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        cancelledAt: null,
        signature: null,
      },
    );
  }
}

/** Item dropdown navigasi "Portal Saya" di header, persis daftar slide 17. */
export const PORTAL_NAV_MENU: { label: string; href: string }[] = [
  { label: 'Dokumen Saya', href: '/portal/menu/dokumen-saya' },
  { label: 'Notifikasi Saya', href: '/portal/menu/notifikasi-saya' },
  { label: 'Kasus Saya', href: '/portal/menu/kasus-saya' },
  { label: 'Kasus Berjalan Saya', href: '/portal/menu/kasus-berjalan-saya' },
  { label: 'Profil Saya', href: '/portal/menu/profil-saya' },
  { label: 'Aktivasi NIK', href: '/portal/menu/aktivasi-nik' },
  { label: 'Permohonan Kode Otorisasi/Sertifikat Digital', href: '/portal/sertifikat-digital' },
  { label: 'Pengukuhan PKP', href: '/portal/menu/pengukuhan-pkp' },
  { label: 'Pendaftaran Objek Pajak PBB P5L', href: '/portal/menu/pbb-p5l' },
  { label: 'Perubahan Data', href: '/portal/menu/perubahan-data' },
  { label: 'Perubahan Status', href: '/portal/menu/perubahan-status' },
  { label: 'Penghapusan & Pencabutan', href: '/portal/menu/penghapusan-pencabutan' },
];

/** Sidebar "Informasi Rincian" di halaman Taxpayer 360, persis slide 15-16. */
/**
 * Sidebar "Informasi Rincian" di halaman Taxpayer 360, urutan dan daftar
 * persis screenshot revisi (gabungan gambar 1 dan 2): 17 item, tanpa
 * "Kewajiban Perpajakan" yang sempat salah saya masukkan sebelumnya —
 * sebagai gantinya ada "Nomor Identifikasi Eksternal" dan "Jenis Pajak".
 * "Wakil/Kuasa Saya" dan "Wajib Pajak yang Diwakili" sengaja muncul lagi di
 * sini meski juga tampil sebagai pintasan di atas — itu memang begitu pada
 * screenshot aslinya, bukan duplikasi yang salah ketik.
 */
export const INFORMASI_RINCIAN_MENU = [
  { key: 'ikhtisar', label: 'Ikhtisar Profil Wajib Pajak' },
  { key: 'informasi-umum', label: 'Informasi Umum' },
  { key: 'alamat', label: 'Alamat' },
  { key: 'detail-kontak', label: 'Detail Kontak' },
  { key: 'pihak-terkait', label: 'Pihak Terkait' },
  { key: 'pbb', label: 'Objek Pajak Bumi dan Bangunan (PBB)' },
  { key: 'klu', label: 'Klasifikasi Lapangan Usaha (KLU)' },
  { key: 'detail-bank', label: 'Detail Bank' },
  { key: 'unit-keluarga', label: 'Data Unit Keluarga' },
  { key: 'tku', label: 'Tempat Kegiatan Usaha/Sub Unit' },
  { key: 'nomor-id-eksternal', label: 'Nomor Identifikasi Eksternal' },
  { key: 'jenis-pajak', label: 'Jenis Pajak' },
  { key: 'wakil-kuasa', label: 'Wakil/Kuasa Saya' },
  { key: 'wp-diwakili', label: 'Wajib Pajak yang Diwakili' },
  { key: 'verifikasi-2fa', label: 'Verifikasi Dua Langkah' },
  { key: 'permohonan-tertunda', label: 'Permohonan Tertunda' },
  { key: 'semua-permohonan', label: 'Semua Permohonan' },
] as const;

/**
 * Dua pintasan yang tampil DI ATAS "Informasi Detail" pada sidebar, persis
 * screenshot — merujuk key yang sama dengan item di dalam
 * `INFORMASI_RINCIAN_MENU` (bukan tab terpisah), karena memang konten yang
 * dituju sama persis.
 */
export const PROFIL_SHORTCUT_KEYS = ['wakil-kuasa', 'wp-diwakili'] as const;

export interface Profile360 {
  name: string;
  tin: string;
  address: string;
  mainActivity: string;
  taxpayerType: string;
  taxpayerCategory: string;
  tinStatus: string;
  dateRegistered: string;
  activationDate: string;
  vatStatus: string;
  vatAppointmentDate: string;
  regionalTaxOffice: string;
  localTaxOffice: string;
  supervisorySection: string;
  lastProfileUpdate: string;
}

/**
 * Nilai field di bawah ini sebagian eksplisit tertulis pada slide (Name,
 * Taxpayer Identification Number, Main Activity, Alamat), dan sebagian lagi
 * diisi sendiri karena tertutup kotak anotasi merah pada screenshot asli —
 * ditandai di sini supaya jelas mana yang otentik dan mana yang rekaan wajar.
 */
export function profileForMainAccount(nik: string, name: string): Profile360 {
  return {
    name,
    tin: nik,
    // Alamat ini eksplisit tertulis pada slide Permohonan Sertifikat Digital.
    address: 'Jl. Jenderal Gatot Subroto Kav. 40-42, Senayan, Kebayoran Baru, Jakarta Selatan',
    // Eksplisit tertulis pada slide dropdown identitas.
    mainActivity: 'PEGAWAI SWASTA',
    // Di bawah ini tertutup anotasi pada screenshot asli — diisi wajar.
    taxpayerType: 'Orang Pribadi',
    taxpayerCategory: 'Dalam Negeri',
    tinStatus: 'ACTIVE',
    dateRegistered: '15/03/2015',
    activationDate: '20/03/2015',
    vatStatus: 'NON PKP',
    vatAppointmentDate: '-',
    regionalTaxOffice: 'Kanwil DJP Jakarta Selatan II',
    localTaxOffice: 'KPP Pratama Jakarta Kebayoran Baru Tiga',
    supervisorySection: 'Seksi Pengawasan dan Konsultasi I',
    lastProfileUpdate: '31/10/2024',
  };
}

export function profileForEntity(tin: string, name: string, address: string): Profile360 {
  // Field "Name" pada slide untuk Badan tertulis "NYA RAKA" (tanpa awalan PT),
  // jadi awalan "PT " dilepas di sini agar pola sama persis dengan aslinya.
  const displayName = name.replace(/^PT\s+/i, '');
  return {
    name: displayName,
    tin,
    address,
    mainActivity: 'PERDAGANGAN BESAR BERBAGAI MACAM BARANG',
    taxpayerType: 'Badan',
    taxpayerCategory: 'Dalam Negeri',
    tinStatus: 'ACTIVE',
    dateRegistered: '10/01/2018',
    activationDate: '15/01/2018',
    vatStatus: 'PKP',
    vatAppointmentDate: '15/01/2018',
    regionalTaxOffice: 'Kanwil DJP Jakarta Selatan II',
    localTaxOffice: 'KPP Pratama Jakarta Kebayoran Baru Tiga',
    supervisorySection: 'Seksi Pengawasan dan Konsultasi II',
    lastProfileUpdate: '31/10/2024',
  };
}

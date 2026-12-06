'use client';

import type {
  BupotDoc, MainAccountProfile, Person, RelatedParty, RoleAssignment, Session, SigningCredential, SptDoc, TaxEntity, Tku,
  AuditEvent, OutputInvoice, BillingRecord, PemindahbukuanRequest, RepresentativeAppointment,
} from '@/lib/domain/types';

/**
 * Seluruh state praktikum disimpan di localStorage browser.
 * Identitas contoh (Main Account RAKA + satu Taxpayer) disemai otomatis saat
 * login lewat `ensureSeedData()` di `lib/domain/portal.ts`, mengikuti slide
 * 15-16 panduan — bukan lagi zero-data murni. Data transaksi (bupot, SPT,
 * role akses, dst.) tetap kosong dan diisi mahasiswa sendiri selama praktikum.
 * Migrasi dilakukan secara non-destruktif agar data praktikum mahasiswa
 * tidak pernah terhapus saat versi skema berubah atau terjadi reload.
 */
const PREFIX = 'edutax.uny.v1';
const SCHEMA_VERSION = 4;
export const DEFAULT_DJP_PASSPHRASE = '123456';

export interface Database {
  schemaVersion: number;
  persons: Person[];
  entities: TaxEntity[];
  tkus: Tku[];
  roleAssignments: RoleAssignment[];
  relatedParties: RelatedParty[];
  bupots: BupotDoc[];
  spts: SptDoc[];
  invoices: OutputInvoice[];
  billings: BillingRecord[];
  pbkRequests: PemindahbukuanRequest[];
  depositBalance: Record<string, number>;
  representatives: RepresentativeAppointment[];
  session: Session | null;
  /** Profil Main Account (Orang Pribadi) untuk permohonan sertifikat digital. */
  mainAccountProfile: MainAccountProfile | null;
  /** Peta kredensial tanda tangan per NIK/NPWP akun agar konsisten lintas sesi. */
  signingCredentialsByAccount?: Record<string, SigningCredential>;
  /** Counter nomor bupot per badan per tahun, agar penomoran urut. */
  counters: Record<string, number>;
  auditTrail: AuditEvent[];
}

export const EMPTY_DB: Database = {
  schemaVersion: SCHEMA_VERSION,
  persons: [],
  entities: [],
  tkus: [],
  roleAssignments: [],
  relatedParties: [],
  bupots: [],
  spts: [],
  invoices: [],
  billings: [],
  pbkRequests: [],
  depositBalance: {},
  representatives: [],
  session: null,
  mainAccountProfile: null,
  signingCredentialsByAccount: {},
  counters: {},
  auditTrail: [],
};

const KEY = `${PREFIX}.db`;
const CORRUPT_BACKUP_KEY = `${PREFIX}.db.corrupt_backup`;
const PRE_IMPORT_BACKUP_KEY = `${PREFIX}.db.pre_import_backup`;

function isBrowser() {
  return typeof window !== 'undefined';
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Migrasi non-destruktif: pertahankan seluruh data lama mahasiswa apa adanya
 * dan hanya tambahkan field baru dengan nilai default yang aman.
 */
export function migrateDb(rawParsed: unknown): Database {
  const base = structuredClone(EMPTY_DB);
  if (!isPlainObject(rawParsed)) return base;

  const parsed = rawParsed as Partial<Database>;
  const migrated: Database = {
    ...base,
    ...parsed,
    schemaVersion: SCHEMA_VERSION,
    persons: Array.isArray(parsed.persons) ? parsed.persons : [],
    entities: Array.isArray(parsed.entities) ? parsed.entities : [],
    tkus: Array.isArray(parsed.tkus) ? parsed.tkus : [],
    roleAssignments: Array.isArray(parsed.roleAssignments) ? parsed.roleAssignments : [],
    relatedParties: Array.isArray(parsed.relatedParties) ? parsed.relatedParties : [],
    bupots: Array.isArray(parsed.bupots) ? parsed.bupots : [],
    spts: Array.isArray(parsed.spts) ? parsed.spts : [],
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    billings: Array.isArray(parsed.billings) ? parsed.billings : [],
    pbkRequests: Array.isArray(parsed.pbkRequests) ? parsed.pbkRequests : [],
    depositBalance: isPlainObject(parsed.depositBalance) ? (parsed.depositBalance as Record<string, number>) : {},
    representatives: Array.isArray(parsed.representatives) ? parsed.representatives : [],
    session: isPlainObject(parsed.session) ? (parsed.session as unknown as Session) : null,
    mainAccountProfile: isPlainObject(parsed.mainAccountProfile)
      ? (parsed.mainAccountProfile as unknown as MainAccountProfile)
      : null,
    signingCredentialsByAccount: isPlainObject(parsed.signingCredentialsByAccount)
      ? { ...(parsed.signingCredentialsByAccount as Record<string, SigningCredential>) }
      : {},
    counters: isPlainObject(parsed.counters) ? (parsed.counters as Record<string, number>) : {},
    auditTrail: Array.isArray(parsed.auditTrail) ? parsed.auditTrail : [],
  };

  // Backfill non-destruktif dari mainAccountProfile.signingCredential ke peta per akun.
  if (migrated.mainAccountProfile?.signingCredential) {
    if (
      migrated.mainAccountProfile.signingCredential.provider === 'KODE_OTORISASI_DJP' &&
      !migrated.mainAccountProfile.signingCredential.passphrase
    ) {
      migrated.mainAccountProfile.signingCredential.passphrase = DEFAULT_DJP_PASSPHRASE;
    }
    if (migrated.mainAccountProfile.nik) {
      const nik = migrated.mainAccountProfile.nik.trim();
      if (nik && !migrated.signingCredentialsByAccount![nik]) {
        migrated.signingCredentialsByAccount![nik] = migrated.mainAccountProfile.signingCredential;
      }
    }
  }

  return migrated;
}

export function loadDb(): Database {
  if (!isBrowser()) return structuredClone(EMPTY_DB);
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return structuredClone(EMPTY_DB);
    const parsed = JSON.parse(raw);
    return migrateDb(parsed);
  } catch {
    // Jangan timpa atau hapus data mentah; simpan salinan darurat bila belum ada.
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw && !window.localStorage.getItem(CORRUPT_BACKUP_KEY)) {
        window.localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      }
    } catch {
      // Abaikan jika storage penuh.
    }
    return structuredClone(EMPTY_DB);
  }
}

export function getSigningCredential(db: Database, accountKey?: string | null): SigningCredential | null {
  const key = (accountKey ?? db.session?.personNik ?? db.mainAccountProfile?.nik ?? '').trim();
  const byAccount = db.signingCredentialsByAccount ?? {};
  if (key && byAccount[key]) {
    return byAccount[key];
  }
  const legacyCred = db.mainAccountProfile?.signingCredential ?? null;
  if (!legacyCred) return null;
  const profileNik = db.mainAccountProfile?.nik?.trim() ?? '';
  if (!key || !profileNik || profileNik === key || Object.keys(byAccount).length === 0) {
    return legacyCred;
  }
  return null;
}

export function setSigningCredential(
  db: Database,
  credential: SigningCredential | null,
  accountKey?: string | null,
) {
  const key = (accountKey ?? db.session?.personNik ?? db.mainAccountProfile?.nik ?? '').trim();
  if (!db.signingCredentialsByAccount) {
    db.signingCredentialsByAccount = {};
  }
  if (key) {
    if (credential) {
      db.signingCredentialsByAccount[key] = credential;
    } else {
      delete db.signingCredentialsByAccount[key];
    }
  }
  if (db.mainAccountProfile) {
    db.mainAccountProfile.signingCredential = credential;
  }
}

export function addAuditEvent(db: Database, action: string, context: string) {
  db.auditTrail.push({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    actorNik: db.session?.personNik ?? 'SYSTEM',
    action,
    context,
  });
}

export function saveDb(db: Database) {
  if (!isBrowser()) return;
  window.localStorage.setItem(KEY, JSON.stringify(db));
  window.dispatchEvent(new CustomEvent('edutax:db-changed'));
}

export function updateDb(fn: (db: Database) => void): Database {
  const db = loadDb();
  fn(db);
  saveDb(db);
  return db;
}

/** Tombol "Reset data praktikum" — kembalikan ke kondisi kosong. */
export function resetDb() {
  if (!isBrowser()) return;
  window.localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent('edutax:db-changed'));
}

/** Ekspor seluruh state agar mahasiswa bisa mengumpulkan hasil praktikum. */
export function exportDb(): string {
  return JSON.stringify(loadDb(), null, 2);
}

export function importDb(json: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('File bukan JSON yang valid.');
  }
  if (!isPlainObject(parsed)) {
    throw new Error('Struktur file backup tidak valid (harus berupa objek JSON).');
  }
  const hasKnownShape =
    'schemaVersion' in parsed ||
    'entities' in parsed ||
    'bupots' in parsed ||
    'spts' in parsed ||
    'persons' in parsed ||
    'mainAccountProfile' in parsed;
  if (!hasKnownShape) {
    throw new Error('File JSON ini bukan backup database EduTax.');
  }

  if (isBrowser()) {
    try {
      const currentRaw = window.localStorage.getItem(KEY);
      if (currentRaw) {
        window.localStorage.setItem(PRE_IMPORT_BACKUP_KEY, currentRaw);
      }
    } catch {
      // Abaikan jika storage penuh.
    }
  }

  saveDb(migrateDb(parsed));
}

/**
 * Penomoran bukti pemotongan. Coretax memakai nomor urut per pemotong per
 * tahun; di sini dibuat sederhana namun konsisten agar mudah dijelaskan.
 */
export function nextWithholdingNumber(db: Database, entityTin: string, year: number): string {
  const key = `${entityTin}:${year}`;
  const next = (db.counters[key] ?? 0) + 1;
  db.counters[key] = next;
  return `${String(year).slice(-2)}${String(next).padStart(8, '0')}`;
}

/** Penomoran Faktur Pajak Keluaran (16 digit format Coretax: kodeTransaksi + 0 + tahun2digit + urut). */
export function nextInvoiceNumber(db: Database, entityTin: string, transactionCode: string, year: number): string {
  const key = `INV:${entityTin}:${year}`;
  const next = (db.counters[key] ?? 0) + 1;
  db.counters[key] = next;
  return `${transactionCode}00${String(year).slice(-2)}${String(next).padStart(8, '0')}`;
}

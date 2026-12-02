'use client';

import type {
  BillingRecord,
  BupotDoc,
  MainAccountProfile,
  PbkRequest,
  Person,
  RelatedParty,
  RoleAssignment,
  Session,
  SptDoc,
  TaxEntity,
  TaxInvoiceDoc,
  TaxInvoiceReturn,
  Tku,
  AuditEvent,
} from '@/lib/domain/types';

/**
 * Seluruh state praktikum disimpan di localStorage browser.
 * Skema v5 mendukung e-Faktur (Keluaran, Masukan, Retur), Pembayaran/Billing/Pbk,
 * SPT Masa PPN 1111, SPT Tahunan 1770 WPOP, serta akun Instruktur (Norviana).
 * Migrasi dari versi sebelumnya mempertahankan seluruh data yang sudah ada.
 */
const PREFIX = 'edutax.uny.v1';
const SCHEMA_VERSION = 5;

export interface Database {
  schemaVersion: number;
  persons: Person[];
  entities: TaxEntity[];
  tkus: Tku[];
  roleAssignments: RoleAssignment[];
  relatedParties: RelatedParty[];
  bupots: BupotDoc[];
  spts: SptDoc[];
  taxInvoices: TaxInvoiceDoc[];
  taxInvoiceReturns: TaxInvoiceReturn[];
  billings: BillingRecord[];
  pbks: PbkRequest[];
  depositBalance: number;
  session: Session | null;
  /** Profil Main Account (Orang Pribadi) untuk permohonan sertifikat digital. */
  mainAccountProfile: MainAccountProfile | null;
  /** Counter nomor bupot & nomor faktur per badan per tahun, agar penomoran urut. */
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
  taxInvoices: [],
  taxInvoiceReturns: [],
  billings: [],
  pbks: [],
  depositBalance: 0,
  session: null,
  mainAccountProfile: null,
  counters: {},
  auditTrail: [],
};

const KEY = `${PREFIX}.db`;

function isBrowser() {
  return typeof window !== 'undefined';
}

export function loadDb(): Database {
  if (!isBrowser()) return structuredClone(EMPTY_DB);
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return structuredClone(EMPTY_DB);
    const parsed = JSON.parse(raw) as Partial<Database>;
    if (!parsed || typeof parsed !== 'object') return structuredClone(EMPTY_DB);
    return {
      ...structuredClone(EMPTY_DB),
      ...parsed,
      schemaVersion: SCHEMA_VERSION,
      taxInvoices: parsed.taxInvoices ?? [],
      taxInvoiceReturns: parsed.taxInvoiceReturns ?? [],
      billings: parsed.billings ?? [],
      pbks: parsed.pbks ?? [],
      depositBalance: typeof parsed.depositBalance === 'number' ? parsed.depositBalance : 0,
      counters: parsed.counters ?? {},
      auditTrail: parsed.auditTrail ?? [],
    };
  } catch {
    return structuredClone(EMPTY_DB);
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
  const parsed = JSON.parse(json) as Database;
  saveDb({ ...structuredClone(EMPTY_DB), ...parsed, schemaVersion: SCHEMA_VERSION });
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

/**
 * Penomoran Seri Faktur Pajak Coretax 17 digit:
 * [KodeTransaksi 2d][Status 1d][KodeCabang 1d = 0][Tahun 2d][NomorUrut 11d].
 */
export function nextTaxInvoiceNumber(
  db: Database,
  entityTin: string,
  kodeTransaksi: string,
  statusKode: '0' | '1',
  year: number,
): string {
  const key = `efaktur:${entityTin}:${year}`;
  const next = (db.counters[key] ?? 0) + 1;
  db.counters[key] = next;
  return `${kodeTransaksi.padStart(2, '0')}${statusKode}0${String(year).slice(-2)}${String(next).padStart(11, '0')}`;
}

export function nextReturnNumber(db: Database, entityTin: string, year: number): string {
  const key = `retur:${entityTin}:${year}`;
  const next = (db.counters[key] ?? 0) + 1;
  db.counters[key] = next;
  return `RET-${year}-${String(next).padStart(6, '0')}`;
}

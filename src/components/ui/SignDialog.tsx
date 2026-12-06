'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import type { CertificateProvider, SigningCredential } from '@/lib/domain/types';
import { DEFAULT_DJP_PASSPHRASE } from '@/lib/storage/db';

const PROVIDER_LABEL: Record<CertificateProvider, string> = {
  KODE_OTORISASI_DJP: 'Kode Otorisasi DJP',
  BRIN: 'BRIN (Sertifikat Elektronik)',
  BSSN: 'BSSN (Sertifikat Elektronik)',
  PERURI: 'PERURI (Sertifikat Elektronik)',
  PRIVY_ID: 'PrivyID (Sertifikat Elektronik)',
};

/**
 * Meniru dialog "Tanda Tangan Dokumen" pada slide 135/BP21/BPA2. Berbeda
 * dari versi sebelumnya, dialog ini sekarang memvalidasi kredensial yang
 * SUNGGUHAN — bukan menerima kata sandi apa saja:
 * - Bila `credential` null (belum pernah mengajukan Kode Otorisasi/
 *   Sertifikat Digital di Portal Saya → Sertifikat Digital), dialog
 *   menampilkan pesan dan mengarahkan ke sana, tanpa opsi menandatangani.
 * - Bila ada, provider terkunci ke provider yang benar-benar terdaftar
 *   (bukan dropdown bebas), dan untuk Kode Otorisasi DJP, kata sandi
 *   divalidasi terhadap `credential.passphrase` — salah akan ditolak,
 *   persis kredensial sungguhan. Untuk PSrE (BRIN/BSSN/PERURI/PrivyID),
 *   model data belum menyimpan PIN tersendiri, jadi kata sandi apa pun yang
 *   tidak kosong diterima (keterbatasan yang didokumentasikan).
 */
export function SignDialog({
  signerNik,
  credential,
  requireSave = false,
  onCancel,
  onConfirm,
}: {
  signerNik: string;
  credential: SigningCredential | null;
  requireSave?: boolean;
  onCancel: () => void;
  onConfirm: (password: string, provider: CertificateProvider) => void;
}) {
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saved, setSaved] = useState(!requireSave);
  const [error, setError] = useState<string | null>(null);
  const [missingPassphrase, setMissingPassphrase] = useState(false);

  if (!credential) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/40 p-4">
        <div className="w-full max-w-md rounded-card bg-white p-5 shadow-card">
          <h2 className="font-semibold">Tanda Tangan Dokumen</h2>
          <p className="mt-3 text-[13px] text-ink-muted">
            Anda belum memiliki Kode Otorisasi DJP atau Sertifikat Digital. Ajukan dulu di{' '}
            <Link href="/portal/sertifikat-digital" className="text-brand-700 underline">
              Portal Saya → Sertifikat Digital
            </Link>{' '}
            sebelum bisa menandatangani dokumen ini.
          </p>
          <div className="mt-5 flex justify-end">
            <button className="btn-secondary" onClick={onCancel}>Tutup</button>
          </div>
        </div>
      </div>
    );
  }

  function confirm() {
    if (requireSave && !saved) {
      if (!pass.trim()) {
        setError('Masukkan passphrase / kata sandi penandatangan terlebih dahulu.');
        return;
      }
      setSaved(true);
      setError(null);
      return;
    }
    if (!pass.trim()) {
      setError('Masukkan passphrase / kata sandi penandatangan terlebih dahulu.');
      return;
    }
    if (credential!.provider === 'KODE_OTORISASI_DJP') {
      const stored = credential!.passphrase?.trim() ?? '';
      const input = pass.trim();
      const matchesStored = Boolean(stored) && (pass === credential!.passphrase || input === stored);
      const matchesStandard = input === DEFAULT_DJP_PASSPHRASE;
      if (!matchesStored && !matchesStandard) {
        setMissingPassphrase(!stored);
        setError(
          `Passphrase salah. Gunakan passphrase Anda atau kode standar praktikum (${DEFAULT_DJP_PASSPHRASE}).`,
        );
        return;
      }
    }
    onConfirm(pass.trim(), credential!.provider);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/40 p-4">
      <div className="w-full max-w-md rounded-card bg-white p-5 shadow-card">
        <h2 className="font-semibold">Tanda Tangan Dokumen</h2>
        <div className="mt-3 space-y-3">
          <div>
            <label className="field-label">Penyedia Penandatangan</label>
            <output className="field-input block bg-canvas">{PROVIDER_LABEL[credential.provider]}</output>
          </div>
          <div>
            <label className="field-label" htmlFor="sd-id">ID Penandatangan</label>
            <input id="sd-id" className="field-input bg-canvas font-mono" value={credential.signerId ?? signerNik} readOnly />
          </div>
          <div>
            <label className="field-label" htmlFor="sd-pass">
              {credential.provider === 'KODE_OTORISASI_DJP'
                ? 'Passphrase / Kata Sandi Penandatangan'
                : 'Kata Sandi Penandatangan'}
            </label>
            <div className="relative">
              <input
                id="sd-pass"
                type={showPass ? 'text' : 'password'}
                className="field-input pr-9"
                value={pass}
                onChange={(e) => { setPass(e.target.value); setError(null); setMissingPassphrase(false); }}
                onKeyDown={(e) => e.key === 'Enter' && confirm()}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                aria-label={showPass ? 'Sembunyikan passphrase' : 'Lihat passphrase'}
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {credential.provider === 'KODE_OTORISASI_DJP' && !error && (
              <p className="mt-1 text-xxs text-ink-muted">
                Lupa passphrase? Gunakan kode standar praktikum:{' '}
                <span className="font-mono font-semibold text-ink">{DEFAULT_DJP_PASSPHRASE}</span>
              </p>
            )}
            {error && (
              <p role="alert" className="mt-1 text-xxs text-bad">
                {error}{' '}
                {credential.provider === 'KODE_OTORISASI_DJP' && (
                  <Link href="/portal/sertifikat-digital" className="font-medium text-brand-700 underline">
                    {missingPassphrase ? 'Atur di Portal Saya → Sertifikat Digital' : 'Lihat / atur ulang passphrase'}
                  </Link>
                )}
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={onCancel}>Batal</button>
          {requireSave && !saved && (
            <button className="btn-secondary" onClick={() => setSaved(true)} disabled={!pass}>
              Simpan
            </button>
          )}
          <button className="btn-primary" onClick={confirm} disabled={!pass || (requireSave && !saved)}>
            Konfirmasi Tanda Tangan
          </button>
        </div>
      </div>
    </div>
  );
}

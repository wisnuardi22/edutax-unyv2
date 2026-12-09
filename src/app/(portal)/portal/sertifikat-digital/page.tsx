'use client';

import { useState, type ChangeEvent } from 'react';
import { Eye, EyeOff, Copy, Check, KeyRound } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { addAuditEvent, DEFAULT_DJP_PASSPHRASE, getSigningCredential, setSigningCredential } from '@/lib/storage/db';
import { emptyMainAccountProfile, type CertificateProvider, type SigningCredential } from '@/lib/domain/types';
import { PracticumGuide } from '@/components/ui/PracticumGuide';

/**
 * Permohonan Kode Otorisasi/Sertifikat Digital, mengikuti slide 17-22.
 * Hanya bisa diakses dari Main Account — bila sedang impersonating Badan,
 * halaman ini menampilkan penjelasan dan mengarahkan kembali ke dropdown
 * identitas, bukan formulirnya.
 */

const PROVIDER_OPTIONS: { value: CertificateProvider; label: string }[] = [
  { value: 'BRIN', label: 'BRIN' },
  { value: 'BSSN', label: 'BSSN' },
  { value: 'KODE_OTORISASI_DJP', label: 'Kode Otorisasi DJP' },
  { value: 'PERURI', label: 'Peruri' },
  { value: 'PRIVY_ID', label: 'Privy ID' },
];

function todayDMY() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SertifikatDigitalPage() {
  const { db, mutate } = useDb();
  const session = db.session!;
  const isMainAccount = !session.impersonatingTin;
  const profile = db.mainAccountProfile ?? emptyMainAccountProfile(session.personNik, session.personName);
  const activeCred = getSigningCredential(db, session.personNik);
  const alreadyIssued = !!activeCred;

  // Semua hook dideklarasikan lebih dulu, tanpa syarat, supaya urutan hook
  // tetap konsisten walau `isMainAccount` berubah saat halaman ini masih
  // terbuka (mis. pengguna berpindah identitas lewat dropdown header).
  const [alamat, setAlamat] = useState(profile.alamat);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [provider, setProvider] = useState<CertificateProvider | ''>('');
  const [signerId, setSignerId] = useState('');
  const [passphrase, setPassphrase] = useState(DEFAULT_DJP_PASSPHRASE);
  const [showInputPass, setShowInputPass] = useState(false);
  const [photoVerified, setPhotoVerified] = useState(false);
  const [photoName, setPhotoName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [justIssued, setJustIssued] = useState<SigningCredential | null>(null);
  const [showIssuedPass, setShowIssuedPass] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [newPassphrase, setNewPassphrase] = useState('');
  const [confirmNewPassphrase, setConfirmNewPassphrase] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const contactLocked = !!profile.email;
  const isPsre = provider && provider !== 'KODE_OTORISASI_DJP';

  if (!isMainAccount) {
    const entity = db.entities.find((e) => e.tin === session.impersonatingTin);
    return (
      <section className="rounded-card bg-white p-5 shadow-card">
        <h1 className="text-lg font-semibold">Permohonan Kode Otorisasi/Sertifikat Digital</h1>
        <p className="mt-3 rounded-md border border-warn/40 bg-[#FFF4E8] px-3 py-2 text-[13px] text-ink">
          Pengajuan KO DJP/Sertel hanya bisa dilakukan di akun Orang Pribadi (tidak bisa akun
          badan/Instansi Pemerintah). Anda saat ini sedang impersonating sebagai{' '}
          <strong>{entity?.name ?? session.impersonatingTin}</strong>. Beralihlah ke <strong>Main
          Account</strong> lewat dropdown identitas di header untuk membuka menu ini.
        </p>
      </section>
    );
  }

  function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Simulasi: tidak ada pencocokan Dukcapil/Imigrasi sungguhan di praktikum ini.
    setPhotoName(file.name);
    setPhotoVerified(true);
  }

  function submit() {
    if (!alamat.trim() || !email.trim() || !phone.trim()) {
      setError('Lengkapi Alamat, Email, dan Nomor Telepon Seluler terlebih dahulu.');
      return;
    }
    if (!provider) {
      setError('Pilih Jenis Sertifikat Digital.');
      return;
    }
    if (isPsre && !signerId.trim()) {
      setError('Isi ID Penandatangan untuk provider PSrE yang dipilih.');
      return;
    }
    if (provider === 'KODE_OTORISASI_DJP' && !passphrase.trim()) {
      setError('Isi Passphrase untuk Kode Otorisasi DJP.');
      return;
    }
    if (!photoVerified) {
      setError('Ambil atau unggah foto pada bagian Verifikasi Identitas.');
      return;
    }
    if (!agreed) {
      setError('Centang pernyataan sebelum mengirim permohonan.');
      return;
    }
    setError(null);

    const now = new Date().toISOString();
    const cleanPass = passphrase.trim();
    const credential: SigningCredential = {
      provider,
      signerId: isPsre ? signerId.trim() : null,
      passphrase: provider === 'KODE_OTORISASI_DJP' ? cleanPass : null,
      bpeNumber: String(Math.floor(100_000_000_000 + Math.random() * 900_000_000_000)),
      requestedAt: now,
      issuedAt: now,
    };

    mutate((d) => {
      d.mainAccountProfile = {
        ...(d.mainAccountProfile ?? emptyMainAccountProfile(session.personNik, session.personName)),
        nik: session.personNik,
        nama: session.personName,
        alamat: alamat.trim(),
        email: email.trim(),
        phone: phone.trim(),
        signingCredential: credential,
      };
      setSigningCredential(d, credential, session.personNik);
      addAuditEvent(d, 'Sertifikat Digital', `Penerbitan ${provider} (BPE ${credential.bpeNumber})`);
    });
    setJustIssued(credential);
  }

  function handleCopyPassphrase(value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedPass(true);
    setTimeout(() => setCopiedPass(false), 2000);
  }

  function handleResetPassphrase(cred: SigningCredential) {
    const clean = newPassphrase.trim();
    if (!clean) {
      setResetError('Isi passphrase baru terlebih dahulu.');
      return;
    }
    if (clean !== confirmNewPassphrase.trim()) {
      setResetError('Konfirmasi passphrase baru tidak cocok.');
      return;
    }
    const updated: SigningCredential = {
      ...cred,
      passphrase: clean,
      issuedAt: new Date().toISOString(),
    };
    mutate((d) => {
      if (!d.mainAccountProfile) {
        d.mainAccountProfile = emptyMainAccountProfile(session.personNik, session.personName);
      }
      setSigningCredential(d, updated, session.personNik);
      addAuditEvent(d, 'Reset Passphrase', `Pembaruan passphrase Kode Otorisasi DJP untuk ${session.personNik}`);
    });
    if (justIssued) setJustIssued(updated);
    setNewPassphrase('');
    setConfirmNewPassphrase('');
    setResetError(null);
    setResetOpen(false);
    setResetNotice('Passphrase berhasil diperbarui tanpa menghapus riwayat pekerjaan Anda.');
  }

  const displayedCred = justIssued ?? (alreadyIssued ? activeCred : null);

  if (displayedCred) {
    const effectiveProfile = {
      ...profile,
      alamat: profile.alamat || alamat.trim(),
      email: profile.email || email.trim(),
      phone: profile.phone || phone.trim(),
    };
    const isKoDjp = displayedCred.provider === 'KODE_OTORISASI_DJP';
    return (
      <section className="rounded-card bg-white p-5 shadow-card">
        <h1 className="text-lg font-semibold">Permohonan Kode Otorisasi/Sertifikat Digital</h1>
        <p className="mt-3 rounded-md border border-good/40 bg-[#EAF7EE] px-3 py-2 text-[13px] font-medium text-good">
          {justIssued
            ? 'Sertifikat Digital Berhasil Dibuat! Simpan atau unduh surat penerbitan di bawah ini.'
            : 'Sertifikat digital sudah terdaftar untuk akun ini.'}
        </p>

        {isKoDjp && !displayedCred.passphrase && (
          <p className="mt-3 rounded-md border border-warn/40 bg-[#FFF4E8] px-3 py-2 text-[13px] text-ink">
            Passphrase Kode Otorisasi DJP belum tercatat pada akun ini. Klik{' '}
            <strong>Atur Ulang Passphrase</strong> di bawah untuk menetapkan passphrase baru.
          </p>
        )}

        {resetNotice && (
          <p className="mt-3 rounded-md border border-good/40 bg-[#EAF7EE] px-3 py-2 text-[13px] text-good">
            {resetNotice}
          </p>
        )}

        <div className="mt-4 grid gap-3 text-[13px] sm:grid-cols-2">
          <ReadRow
            label="Jenis Sertifikat Digital"
            value={PROVIDER_OPTIONS.find((p) => p.value === displayedCred.provider)?.label ?? displayedCred.provider}
          />
          {isKoDjp ? (
            <div>
              <p className="text-xxs text-ink-muted">Passphrase Kode Otorisasi DJP</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="font-mono font-medium">
                  {displayedCred.passphrase
                    ? showIssuedPass
                      ? displayedCred.passphrase
                      : '••••••••'
                    : '(belum diatur)'}
                </span>
                {displayedCred.passphrase && (
                  <>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-xxs text-ink-muted hover:bg-canvas hover:text-ink"
                      onClick={() => setShowIssuedPass((v) => !v)}
                    >
                      {showIssuedPass ? <EyeOff size={12} /> : <Eye size={12} />}
                      {showIssuedPass ? 'Sembunyikan' : 'Lihat'}
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-xxs text-ink-muted hover:bg-canvas hover:text-ink"
                      onClick={() => handleCopyPassphrase(displayedCred.passphrase!)}
                    >
                      {copiedPass ? <Check size={12} className="text-good" /> : <Copy size={12} />}
                      {copiedPass ? 'Tersalin' : 'Salin'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <ReadRow label="ID Penandatangan" value={displayedCred.signerId ?? '—'} />
          )}
          <ReadRow label="Nomor BPE" value={displayedCred.bpeNumber} />
          <ReadRow label="Diterbitkan" value={new Date(displayedCred.issuedAt).toLocaleString('id-ID')} />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            onClick={() => downloadText(`BPE-${displayedCred.bpeNumber}.txt`, buildBpeText(effectiveProfile, displayedCred))}
          >
            Unduh Bukti Tanda Terima
          </button>
          <button
            className="btn-primary"
            onClick={() =>
              downloadText(
                `Surat-Penerbitan-Sertel-${displayedCred.bpeNumber}.txt`,
                buildSuratText(effectiveProfile, displayedCred),
              )
            }
          >
            Unduh Surat Penerbitan Sertifikat Digital
          </button>
          {isKoDjp && (
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1.5"
              onClick={() => {
                setResetOpen((v) => !v);
                setResetError(null);
                setResetNotice(null);
              }}
            >
              <KeyRound size={14} /> Atur Ulang Passphrase
            </button>
          )}
        </div>

        {isKoDjp && resetOpen && (
          <div className="mt-4 rounded-md border border-line bg-canvas p-4">
            <p className="text-[13px] font-semibold text-ink">Konfirmasi Atur Ulang Passphrase</p>
            <p className="mt-1 text-xxs text-ink-muted">
              Pengaturan ulang ini hanya memperbarui passphrase Kode Otorisasi DJP untuk akun{' '}
              <span className="font-mono">{session.personNik}</span> dan tidak menghapus data wajib
              pajak, e-Bupot, e-Faktur, maupun SPT Anda.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="new-passphrase">Passphrase Baru</label>
                <input
                  id="new-passphrase"
                  type="password"
                  className="field-input bg-white"
                  value={newPassphrase}
                  onChange={(e) => { setNewPassphrase(e.target.value); setResetError(null); }}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="confirm-new-passphrase">Ulangi Passphrase Baru</label>
                <input
                  id="confirm-new-passphrase"
                  type="password"
                  className="field-input bg-white"
                  value={confirmNewPassphrase}
                  onChange={(e) => { setConfirmNewPassphrase(e.target.value); setResetError(null); }}
                />
              </div>
            </div>
            {resetError && <p role="alert" className="mt-2 text-xxs text-bad">{resetError}</p>}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleResetPassphrase(displayedCred)}
              >
                Simpan Passphrase Baru
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setResetOpen(false);
                  setResetError(null);
                  setNewPassphrase('');
                  setConfirmNewPassphrase('');
                }}
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-card bg-white p-5 shadow-card">
      <div className="mb-4">
        <PracticumGuide moduleId="modul-1" />
      </div>
      <h1 className="text-lg font-semibold">Permintaan Sertifikat Digital</h1>

      <div className="mt-4 space-y-4">
        <FormSection title="Manajemen Kasus">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReadOnlyField label="Kanal" value="Daring (Portal Wajib Pajak)" />
            <ReadOnlyField label="Tanggal Permohonan" value={todayDMY()} />
          </div>
        </FormSection>

        <FormSection title="Identitas Wajib Pajak">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReadOnlyField label="NIK/NPWP" value={session.personNik} mono />
            <ReadOnlyField label="Nama Wajib Pajak" value={session.personName} />
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="alamat">Alamat</label>
              <input
                id="alamat"
                className="field-input disabled:bg-canvas"
                value={alamat}
                disabled={!!profile.alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Alamat sesuai KTP"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Detail Kontak">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                className="field-input disabled:bg-canvas"
                value={email}
                disabled={contactLocked}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="phone">Nomor Telepon Seluler</label>
              <input
                id="phone"
                className="field-input disabled:bg-canvas"
                value={phone}
                disabled={contactLocked}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+62…"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Rincian Sertifikat">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="jenis">Jenis Sertifikat Digital</label>
              <select
                id="jenis"
                className="field-input"
                value={provider}
                onChange={(e) => setProvider(e.target.value as CertificateProvider)}
              >
                <option value="">Silakan Pilih</option>
                {PROVIDER_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            {isPsre && (
              <div>
                <label className="field-label" htmlFor="signerId">ID Penandatangan</label>
                <input id="signerId" className="field-input" value={signerId} onChange={(e) => setSignerId(e.target.value)} />
              </div>
            )}
            {provider === 'KODE_OTORISASI_DJP' && (
              <div>
                <label className="field-label" htmlFor="passphrase">Passphrase</label>
                <div className="relative">
                  <input
                    id="passphrase"
                    type={showInputPass ? 'text' : 'password'}
                    className="field-input pr-9"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowInputPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                    aria-label={showInputPass ? 'Sembunyikan passphrase' : 'Lihat passphrase'}
                  >
                    {showInputPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </FormSection>

        <FormSection title="Verifikasi Identitas">
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed border-line bg-canvas px-4 py-6 text-center text-[13px] text-ink-muted hover:border-brand-400">
            <input type="file" accept="image/*" capture="user" className="hidden" onChange={handlePhoto} />
            {photoVerified ? (
              <span className="font-medium text-good">Foto tersimpan: {photoName} (simulasi terverifikasi)</span>
            ) : (
              <span>Silakan ambil foto atau unggah dari komputer Anda (Take a photo / Upload photo)</span>
            )}
          </label>
          <p className="mt-1 text-xxs text-ink-muted">
            Pada praktikum ini foto tidak benar-benar dicocokkan ke Dukcapil/Imigrasi seperti Coretax
            asli — mengunggah berkas apa pun sudah dianggap "terverifikasi" untuk keperluan simulasi.
          </p>
        </FormSection>

        <FormSection title="Pernyataan Wajib Pajak">
          <label className="flex items-start gap-2 text-[13px]">
            <input type="checkbox" className="mt-0.5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            Dengan menyadari sepenuhnya akan segala akibatnya termasuk sanksi sesuai dengan ketentuan
            peraturan perundang-undangan yang berlaku, saya menyatakan bahwa apa yang saya sampaikan di
            atas adalah benar dan lengkap, dan saya menyetujui untuk menggunakan Akun Wajib Pajak saya
            sebagai sarana penerimaan surat dan dokumen perpajakan.
          </label>
        </FormSection>

        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <button className="btn-primary" onClick={submit}>Kirim</button>
      </div>
    </section>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-line">
      <p className="border-b border-line bg-brand-50 px-3 py-2 text-[13px] font-semibold text-brand-800">{title}</p>
      <div className="p-3">{children}</div>
    </div>
  );
}

function ReadOnlyField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <output className={`field-input block bg-canvas ${mono ? 'font-mono' : ''}`}>{value}</output>
    </div>
  );
}

function ReadRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xxs text-ink-muted">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function buildBpeText(
  profile: { nik: string; nama: string; alamat: string; email: string; phone: string },
  cred: NonNullable<ReturnType<typeof emptyMainAccountProfile>['signingCredential']>,
) {
  return [
    'BUKTI PENERIMAAN ELEKTRONIK (BPE)',
    'Permohonan Kode Otorisasi/Sertifikat Digital',
    '',
    `Nomor BPE     : ${cred.bpeNumber}`,
    `NIK/NPWP      : ${profile.nik}`,
    `Nama          : ${profile.nama}`,
    `Alamat        : ${profile.alamat}`,
    `Email         : ${profile.email}`,
    `Telepon       : ${profile.phone}`,
    `Diterima pada : ${new Date(cred.requestedAt).toLocaleString('id-ID')}`,
    '',
    'Dokumen ini dibuat oleh simulasi EduTax UNY untuk keperluan praktikum,',
    'bukan dokumen resmi Direktorat Jenderal Pajak.',
  ].join('\n');
}

function buildSuratText(
  profile: { nik: string; nama: string; alamat: string; email: string; phone: string },
  cred: NonNullable<ReturnType<typeof emptyMainAccountProfile>['signingCredential']>,
) {
  const providerLabel = PROVIDER_OPTIONS.find((p) => p.value === cred.provider)?.label ?? cred.provider;
  const authLines = cred.signerId
    ? [`ID Penandatangan   : ${cred.signerId}`]
    : [
        'Autentikasi        : Kode Otorisasi DJP (Passphrase)',
        `Passphrase         : ${cred.passphrase ?? '(belum diatur)'}`,
      ];
  return [
    'SURAT PENERBITAN SERTIFIKAT DIGITAL',
    '',
    `Nomor BPE          : ${cred.bpeNumber}`,
    `NIK/NPWP           : ${profile.nik}`,
    `Nama               : ${profile.nama}`,
    `Jenis Sertifikat   : ${providerLabel}`,
    ...authLines,
    `Diterbitkan pada   : ${new Date(cred.issuedAt).toLocaleString('id-ID')}`,
    '',
    'Simpan passphrase di atas untuk menandatangani dokumen e-Bupot dan SPT.',
    'Dokumen ini dibuat oleh simulasi EduTax UNY untuk keperluan praktikum,',
    'bukan dokumen resmi Direktorat Jenderal Pajak.',
  ].join('\n');
}

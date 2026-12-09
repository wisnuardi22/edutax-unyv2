'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Circle, Users, Building2, BookOpenCheck } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { PRACTICUM_MODULES, type PracticumModuleId } from '@/lib/domain/practicumModules';
import { PRACTICE_PERSON_SEEDS, PRACTICE_VENDOR_SEEDS, SEED_ENTITY } from '@/lib/domain/portal';

const rupiah = (n: number) => n.toLocaleString('id-ID');

export default function PracticumHubPage() {
  const { db } = useDb();
  const [selectedId, setSelectedId] = useState<PracticumModuleId>('modul-1');
  const [showDirectory, setShowDirectory] = useState(false);

  const evaluations = PRACTICUM_MODULES.map((m) => {
    const indicators = m.evaluate(db);
    const passed = indicators.filter((i) => i.passed).length;
    return { mod: m, indicators, passed, total: indicators.length };
  });

  const totalPassed = evaluations.reduce((s, e) => s + e.passed, 0);
  const totalIndicators = evaluations.reduce((s, e) => s + e.total, 0);
  const activeEval = evaluations.find((e) => e.mod.id === selectedId) ?? evaluations[0];

  return (
    <div className="space-y-4">
      <section className="rounded-card border border-brand-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-semibold text-brand-900">
              <BookOpenCheck size={20} className="text-brand-600" />
              Modul Praktikum Perpajakan EduTax UNY
            </h1>
            <p className="mt-1 text-[13px] text-ink-muted">
              Panduan praktikum berbasis studi kasus terintegrasi untuk 5 modul utama. Progres Anda divalidasi otomatis dari aktivitas simulasi di browser.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-right">
              <p className="text-xxs font-medium text-brand-700">Total Progres Praktikum</p>
              <p className="text-base font-bold text-brand-900">
                {totalPassed} / {totalIndicators} Indikator
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDirectory((v) => !v)}
              className="btn-secondary flex items-center gap-1.5 text-xs"
            >
              <Users size={14} />
              {showDirectory ? 'Tutup Data Master' : 'Lihat Data Karyawan & Vendor'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {evaluations.map(({ mod, passed, total }) => {
            const active = mod.id === selectedId;
            const complete = passed === total;
            return (
              <button
                key={mod.id}
                onClick={() => setSelectedId(mod.id)}
                className={`rounded-md border p-3 text-left transition ${
                  active
                    ? 'border-brand-600 bg-brand-50 shadow-sm'
                    : 'border-line bg-white hover:bg-canvas'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xxs font-bold uppercase tracking-wide text-brand-700">
                    Modul {mod.number}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xxs font-semibold ${
                      complete ? 'bg-good/15 text-good' : 'bg-canvas text-ink-muted'
                    }`}
                  >
                    {passed}/{total}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-semibold leading-snug text-ink">{mod.title}</p>
              </button>
            );
          })}
        </div>
      </section>

      {showDirectory && (
        <section className="space-y-4 rounded-card bg-white p-5 shadow-card">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900">
              <Building2 size={16} /> Data Perusahaan & Lawan Transaksi Simulasi
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Entitas utama: <strong>{SEED_ENTITY.name}</strong> (NPWP: <code className="font-mono">{SEED_ENTITY.tin}</code>, Alamat: {SEED_ENTITY.address})
            </p>
            <div className="mt-2 overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr><th>NPWP 16 Digit</th><th>Nama Perusahaan</th><th>Alamat</th><th>Peran Simulasi</th></tr>
                </thead>
                <tbody>
                  {PRACTICE_VENDOR_SEEDS.map((v) => (
                    <tr key={v.tin}>
                      <td className="font-mono">{v.tin}</td>
                      <td className="font-medium">{v.name}</td>
                      <td>{v.address}</td>
                      <td>{v.peran}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900">
              <Users size={16} /> Data Master Karyawan & Subjek Pajak ({SEED_ENTITY.name})
            </h2>
            <div className="mt-2 overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>NIK / NPWP16</th>
                    <th>Nama</th>
                    <th>Jabatan</th>
                    <th>Status</th>
                    <th>PTKP</th>
                    <th className="text-right">Gaji / Honor Bulanan</th>
                    <th>Padan</th>
                  </tr>
                </thead>
                <tbody>
                  {PRACTICE_PERSON_SEEDS.map((p) => (
                    <tr key={p.nik}>
                      <td className="font-mono">{p.nik}</td>
                      <td className="font-medium">{p.nama}</td>
                      <td>{'jabatan' in p ? p.jabatan : '—'}</td>
                      <td>{'statusPegawai' in p ? p.statusPegawai : '—'}</td>
                      <td>{'ptkp' in p ? p.ptkp : '—'}</td>
                      <td className="text-right font-mono">
                        {'gajiBulanan' in p && p.gajiBulanan ? `Rp ${rupiah(p.gajiBulanan)}` : '—'}
                      </td>
                      <td className={'padan' in p && p.padan === false ? 'text-bad' : 'text-good'}>
                        {'padan' in p && p.padan === false ? 'Tidak Padan' : 'Padan'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-card bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-brand-600">
              Modul {activeEval.mod.number}
            </span>
            <h2 className="text-lg font-semibold text-ink">{activeEval.mod.title}</h2>
            <p className="text-[13px] text-ink-muted">{activeEval.mod.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={activeEval.mod.primaryRoute} className="btn-primary inline-flex items-center gap-1.5">
              {activeEval.mod.primaryRouteLabel} <ArrowRight size={15} />
            </Link>
            {activeEval.mod.secondaryRoutes?.map((r) => (
              <Link key={r.href} href={r.href} className="btn-secondary inline-flex items-center gap-1.5">
                {r.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="rounded-md border border-line p-4">
              <h3 className="text-[13px] font-semibold text-brand-800">1. Materi Singkat</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] text-ink">
                {activeEval.mod.materi.map((m) => <li key={m}>{m}</li>)}
              </ul>
              <h3 className="mt-4 text-[13px] font-semibold text-brand-800">2. Tujuan Pembelajaran</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] text-ink">
                {activeEval.mod.tujuan.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>

            <div className="rounded-md border border-line p-4">
              <h3 className="text-[13px] font-semibold text-brand-800">3. Studi Kasus Praktikum</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-ink">{activeEval.mod.studiKasus}</p>

              <h3 className="mt-4 text-[13px] font-semibold text-brand-800">4. Data Simulasi</h3>
              <dl className="mt-2 space-y-2">
                {activeEval.mod.dataSimulasi.map((d) => (
                  <div key={d.label} className="rounded bg-canvas px-3 py-2">
                    <dt className="text-xxs font-semibold text-ink-muted">{d.label}</dt>
                    <dd className="mt-0.5 font-mono text-xs text-ink">{d.nilai}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-md border border-line p-4">
              <h3 className="text-[13px] font-semibold text-brand-800">5. Instruksi Pengerjaan Bertahap</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-4 text-[13px] text-ink">
                {activeEval.mod.instruksi.map((step) => <li key={step}>{step}</li>)}
              </ol>

              <h3 className="mt-4 text-[13px] font-semibold text-brand-800">6. Output Praktikum</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] text-ink">
                {activeEval.mod.output.map((o) => <li key={o}>{o}</li>)}
              </ul>
            </div>

            <div className="rounded-md border border-brand-200 bg-brand-50/60 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-brand-900">
                  7. Indikator Keberhasilan & Validasi Pengerjaan
                </h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                  {activeEval.passed}/{activeEval.total} selesai
                </span>
              </div>
              <ul className="mt-3 space-y-2 text-[13px]">
                {activeEval.indicators.map((ind) => (
                  <li key={ind.label} className="flex items-start gap-2 rounded bg-white px-3 py-2">
                    {ind.passed ? (
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-good" />
                    ) : (
                      <Circle size={16} className="mt-0.5 shrink-0 text-ink-muted" />
                    )}
                    <span className={ind.passed ? 'font-medium text-good' : 'text-ink'}>{ind.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

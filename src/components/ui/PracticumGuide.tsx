'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Circle, ClipboardList, ArrowRight } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { getPracticumModule, type PracticumModuleId } from '@/lib/domain/practicumModules';

export function PracticumGuide({
  moduleId,
  defaultOpen = false,
}: {
  moduleId: PracticumModuleId;
  defaultOpen?: boolean;
}) {
  const { db } = useDb();
  const [open, setOpen] = useState(defaultOpen);
  const mod = getPracticumModule(moduleId);
  const indicators = mod.evaluate(db);
  const doneCount = indicators.filter((i) => i.passed).length;
  const allPassed = doneCount === indicators.length;

  return (
    <section className="rounded-card border border-brand-200 bg-brand-50/70 p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">
            M{mod.number}
          </span>
          <div>
            <p className="text-[13px] font-semibold text-brand-900">
              Panduan Praktikum Modul {mod.number}: {mod.title}
            </p>
            <p className="text-xxs text-brand-700">{mod.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xxs font-semibold ${
              allPassed ? 'bg-good/15 text-good' : 'bg-white text-brand-700'
            }`}
          >
            {doneCount}/{indicators.length} indikator tercapai
          </span>
          <Link href="/praktikum" className="rounded border border-brand-300 bg-white px-2.5 py-1 text-xxs font-medium text-brand-700 hover:bg-brand-50">
            Semua Modul
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded bg-brand-700 px-2.5 py-1 text-xxs font-medium text-white hover:bg-brand-800"
          >
            <BookOpen size={12} />
            {open ? 'Sembunyikan Kasus' : 'Lihat Kasus & Langkah'}
            {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-4 grid gap-4 border-t border-brand-200 pt-3 text-[12.5px] lg:grid-cols-2">
          <div className="space-y-3">
            <div className="rounded-md bg-white p-3">
              <p className="font-semibold text-brand-900">Ringkasan Materi & Tujuan</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-ink-muted">
                {mod.materi.map((m) => <li key={m}>{m}</li>)}
              </ul>
              <p className="mt-2 font-semibold text-brand-900">Studi Kasus</p>
              <p className="mt-1 text-ink">{mod.studiKasus}</p>
            </div>

            <div className="rounded-md bg-white p-3">
              <p className="flex items-center gap-1.5 font-semibold text-brand-900">
                <ClipboardList size={14} /> Data Simulasi Siap Input
              </p>
              <dl className="mt-2 space-y-1.5">
                {mod.dataSimulasi.map((d) => (
                  <div key={d.label} className="border-b border-line pb-1 last:border-0 last:pb-0">
                    <dt className="text-xxs font-semibold text-ink-muted">{d.label}</dt>
                    <dd className="font-mono text-xs text-ink">{d.nilai}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-md bg-white p-3">
              <p className="font-semibold text-brand-900">Instruksi Pengerjaan Bertahap</p>
              <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-ink">
                {mod.instruksi.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </div>

            <div className="rounded-md bg-white p-3">
              <p className="font-semibold text-brand-900">Indikator Keberhasilan (Validasi Otomatis)</p>
              <ul className="mt-2 space-y-1.5">
                {indicators.map((ind) => (
                  <li key={ind.label} className="flex items-start gap-2">
                    {ind.passed ? (
                      <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-good" />
                    ) : (
                      <Circle size={15} className="mt-0.5 shrink-0 text-ink-muted" />
                    )}
                    <span className={ind.passed ? 'font-medium text-good' : 'text-ink-muted'}>{ind.label}</span>
                  </li>
                ))}
              </ul>
              {mod.secondaryRoutes && mod.secondaryRoutes.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2.5">
                  {mod.secondaryRoutes.map((r) => (
                    <Link key={r.href} href={r.href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                      {r.label} <ArrowRight size={12} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

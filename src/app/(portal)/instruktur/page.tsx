'use client';

import { useMemo, useState } from 'react';
import { Award, Download, FileJson, Upload } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { exportDb, importDb, type Database } from '@/lib/storage/db';
import { INSTRUCTOR_SEED } from '@/lib/domain/portal';
import { downloadInstructorReportPdf } from '@/lib/domain/taxPdf';

function evaluateDatabase(d: Database) {
  const hasCert = !!d.mainAccountProfile?.signingCredential;
  const hasRoles = d.roleAssignments.length > 0 || d.relatedParties.some((p) => p.isPic);
  const bupotIssued = d.bupots.filter((b) => b.status === 'ISSUED').length;
  const keluaranApproved = d.taxInvoices.filter((f) => f.direction === 'KELUARAN' && f.status === 'APPROVED').length;
  const masukanCredited = d.taxInvoices.filter((f) => f.direction === 'MASUKAN' && f.credited).length;
  const retursApproved = d.taxInvoiceReturns.filter((r) => r.status === 'APPROVED').length;
  const paidBills = d.billings.filter((b) => b.status === 'LUNAS').length;
  const spt1721 = d.spts.filter((s) => s.kind === 'PPH_21_26').length;
  const sptPpn = d.spts.filter((s) => s.kind === 'PPN_1111').length;
  const spt1770 = d.spts.filter((s) => s.kind === 'OP_1770').length;
  const sptReported = d.spts.filter((s) => s.status === 'DILAPORKAN').length;

  const modules = [
    {
      modul: '1. Akses & Sertifikat Digital',
      detail: `Role: ${d.roleAssignments.length}, Sertel: ${hasCert ? 'Terbit' : 'Belum'}`,
      done: hasCert && hasRoles,
    },
    {
      modul: '2. eBupot (PPh 21/26 & Unifikasi)',
      detail: `Total: ${d.bupots.length} | Terbit: ${bupotIssued}`,
      done: bupotIssued > 0,
    },
    {
      modul: '3. e-Faktur Keluaran, Masukan & Retur',
      detail: `Keluaran: ${keluaranApproved}, Masukan Kredit: ${masukanCredited}, Retur: ${retursApproved}`,
      done: keluaranApproved > 0 || masukanCredited > 0 || retursApproved > 0,
    },
    {
      modul: '4. Pembayaran, Billing & Pbk',
      detail: `Billing Aktif/Lunas: ${d.billings.length} (Lunas: ${paidBills}), Pbk: ${d.pbks.length}`,
      done: d.billings.length > 0 || d.pbks.length > 0,
    },
    {
      modul: '5. SPT Masa (1721 & PPN 1111)',
      detail: `SPT 1721: ${spt1721}, PPN 1111: ${sptPpn}, Dilaporkan: ${sptReported}`,
      done: spt1721 > 0 || sptPpn > 0,
    },
    {
      modul: '6. SPT Tahunan WPOP (1770)',
      detail: `SPT 1770: ${spt1770} (Dilaporkan: ${d.spts.filter((s) => s.kind === 'OP_1770' && s.status === 'DILAPORKAN').length})`,
      done: spt1770 > 0,
    },
  ];

  const completed = modules.filter((m) => m.done).length;
  const totalScore = Math.round((completed / modules.length) * 100);
  return { modules, totalScore };
}

export default function InstrukturPage() {
  const { db } = useDb();
  const [inspectingDb, setInspectingDb] = useState<Database | null>(null);
  const [inspectFileName, setInspectFileName] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const targetDb = inspectingDb ?? db;
  const isInstructor = !!db.session?.isInstructor;
  const evaluation = useMemo(() => evaluateDatabase(targetDb), [targetDb]);

  const studentNik = targetDb.session?.personNik ?? targetDb.mainAccountProfile?.nik ?? '-';
  const studentName = targetDb.session?.personName ?? targetDb.mainAccountProfile?.nama ?? 'Peserta Praktikum';
  const activeEntity = targetDb.entities.find((e) => e.tin === targetDb.session?.impersonatingTin) ?? targetDb.entities[0];

  function handleExportJson() {
    const json = exportDb();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutax-${studentNik}-${studentName.replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('File pekerjaan praktikum (.json) berhasil diekspor untuk diserahkan ke User Instruktur (Norviana).');
  }

  function handleInspectStudentJson(mode: 'PREVIEW' | 'RESTORE') {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = String(reader.result ?? '');
          if (mode === 'RESTORE') {
            importDb(text);
            setInspectingDb(null);
            setNotice(`Data dari ${f.name} dimuat ke workspace browser saat ini.`);
          } else {
            const parsed = JSON.parse(text) as Database;
            setInspectingDb(parsed);
            setInspectFileName(f.name);
            setNotice(`Menampilkan pratinjau penilaian dari file mahasiswa: ${f.name}`);
          }
        } catch {
          setNotice('File JSON tidak valid.');
        }
      };
      reader.readAsText(f);
    };
    inp.click();
  }

  function handleDownloadPdf() {
    downloadInstructorReportPdf({
      instructorName: `${INSTRUCTOR_SEED.name} (User Instruktur — ${INSTRUCTOR_SEED.nik})`,
      studentNik,
      studentName,
      entityTin: activeEntity?.tin ?? '-',
      entityName: activeEntity?.name ?? '-',
      modules: evaluation.modules.map((m) => ({
        modul: m.modul,
        detail: m.detail,
        status: m.done ? 'SELESAI' : 'BELUM',
      })),
      totalScore: evaluation.totalScore,
      auditCount: targetDb.auditTrail.length,
    });
  }

  return (
    <div className="space-y-4">
      <section className="rounded-card bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Award size={20} className="text-brand-600" />
              <h1 className="text-lg font-semibold">
                {isInstructor ? `Panel User Instruktur — ${INSTRUCTOR_SEED.name}` : 'Rekapitulasi & Ekspor Penilaian Praktikum (PDF)'}
              </h1>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Dosen / Pembina: <strong>{INSTRUCTOR_SEED.name}</strong> (ID: <code className="font-mono">{INSTRUCTOR_SEED.nik}</code>).
              Ekspor laporan capaian praktikum per mahasiswa dalam format PDF untuk penilaian.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary flex items-center gap-1.5" onClick={handleDownloadPdf}>
              <Download size={15} /> Unduh Laporan Penilaian (PDF)
            </button>
            <button className="btn-secondary flex items-center gap-1.5" onClick={handleExportJson}>
              <FileJson size={15} /> Ekspor Data (.json)
            </button>
            <button className="btn-secondary flex items-center gap-1.5" onClick={() => handleInspectStudentJson('PREVIEW')}>
              <Upload size={15} /> Nilai File Mahasiswa (.json)
            </button>
          </div>
        </div>

        {notice && (
          <p className="mt-3 rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-[13px] text-brand-800">
            {notice}
          </p>
        )}

        {inspectingDb && (
          <div className="mt-3 flex items-center justify-between rounded border border-accent bg-[#FFF8E6] px-3 py-2 text-xs">
            <span>Sedang menilai berkas eksternal: <strong>{inspectFileName}</strong></span>
            <button className="text-brand-700 underline" onClick={() => { setInspectingDb(null); setInspectFileName(null); }}>
              Kembali ke data browser aktif
            </button>
          </div>
        )}

        <div className="mt-4 grid gap-3 rounded-md border border-line bg-canvas p-3 text-[13px] sm:grid-cols-4">
          <div><span className="text-ink-muted">NIM/NIK Peserta:</span> <strong className="font-mono">{studentNik}</strong></div>
          <div><span className="text-ink-muted">Nama Peserta:</span> <strong>{studentName}</strong></div>
          <div><span className="text-ink-muted">Badan Aktif:</span> <strong>{activeEntity?.name ?? '-'}</strong></div>
          <div><span className="text-ink-muted">Skor Kelengkapan:</span> <strong className="text-brand-700">{evaluation.totalScore}% ({targetDb.auditTrail.length} aktivitas)</strong></div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Modul Praktikum</th>
                <th>Ringkasan Capaian</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {evaluation.modules.map((m) => (
                <tr key={m.modul}>
                  <td className="font-medium">{m.modul}</td>
                  <td>{m.detail}</td>
                  <td>
                    <span className={`rounded px-2 py-0.5 text-xxs font-semibold ${m.done ? 'bg-good/10 text-good' : 'bg-canvas text-ink-muted'}`}>
                      {m.done ? 'SELESAI' : 'BELUM'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import type { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import type { Database } from '@/lib/storage/db';
import { addAuditEvent, getSigningCredential } from '@/lib/storage/db';
import { SignDialog } from '@/components/ui/SignDialog';
import { buildBadan1771Summary } from '@/lib/domain/badan1771';
import { downloadBillingPdf } from '@/lib/domain/billingPdf';
import { downloadUnderOverPaymentPdf } from '@/lib/domain/taxPdf';
import {
  emptyBadan1771Data,
  type BadanTarifScheme,
  type CertificateProvider,
  type SptBadan1771Data,
  type SptDoc,
} from '@/lib/domain/types';

type BadanTab = 'UTAMA' | 'L-I' | 'L-II' | 'L-III' | 'L-IV-V';
const BADAN_TABS: { key: BadanTab; label: string }[] = [
  { key: 'UTAMA', label: 'Induk (1771)' },
  { key: 'L-I', label: '1771-I (Rekonsiliasi Fiskal)' },
  { key: 'L-II', label: '1771-II (HPP & Biaya)' },
  { key: 'L-III', label: '1771-III (Kredit Pajak)' },
  { key: 'L-IV-V', label: '1771-IV & V (Final & Pengurus)' },
];

const rupiah = (n: number) => n.toLocaleString('id-ID');

export function Badan1771SptView({
  spt,
  db,
  mutate,
  router,
  canDraftSptRole,
  canSignSptRole,
}: {
  spt: SptDoc;
  db: Database;
  mutate: (fn: (d: Database) => void) => void;
  router: ReturnType<typeof useRouter>;
  canDraftSptRole: boolean;
  canSignSptRole: boolean;
}) {
  const [tab, setTab] = useState<BadanTab>('UTAMA');
  const [signing, setSigning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const entity = db.entities.find((e) => e.tin === spt.entityTin);
  const wpName = entity?.name ?? 'Wajib Pajak Badan';
  const wpAddress = entity?.address ?? '-';

  const sum = useMemo(() => buildBadan1771Summary(spt), [spt]);
  const d1771 = sum.data;
  const isKonsep = spt.status === 'KONSEP';
  const editable = isKonsep && canDraftSptRole;
  const declarationEditable = isKonsep && canSignSptRole;

  function patchBadan(patch: Partial<SptBadan1771Data>) {
    mutate((d) => {
      const s = d.spts.find((x) => x.id === spt.id);
      if (!s) return;
      s.badan1771 = { ...(s.badan1771 ?? emptyBadan1771Data()), ...patch };
    });
  }

  function addKoreksi(kind: 'koreksiPositif' | 'koreksiNegatif') {
    const defaultItem =
      kind === 'koreksiPositif'
        ? { id: crypto.randomUUID(), uraian: 'Biaya Non-Deductible', pasalDasar: 'Pasal 9 ayat (1)', jumlah: 0 }
        : { id: crypto.randomUUID(), uraian: 'Penghasilan PPh Final', pasalDasar: 'Pasal 4 ayat (2)', jumlah: 0 };
    patchBadan({
      [kind]: [...d1771[kind], defaultItem],
    });
  }

  function addPengurus() {
    patchBadan({
      pengurusSaham: [
        ...d1771.pengurusSaham,
        { id: crypto.randomUUID(), nama: '', npwpNik: '', jabatan: 'Direktur', persenSaham: 0, modalDisetor: 0 },
      ],
    });
  }

  function syncPengurusFromRelatedParties() {
    const parties = db.relatedParties.filter((p) => p.entityTin === spt.entityTin);
    if (parties.length === 0) {
      setNotice('Belum ada Pihak Terkait terdaftar untuk Badan ini.');
      return;
    }
    patchBadan({
      pengurusSaham: parties.map((p) => ({
        id: crypto.randomUUID(),
        nama: p.personName,
        npwpNik: p.personNik,
        jabatan: p.role,
        persenSaham: parseFloat(p.sharePercentage) || 0,
        modalDisetor: 0,
      })),
    });
    setNotice(`${parties.length} pengurus/pemegang saham dimuat dari Pihak Terkait.`);
  }

  function downloadStatusPdf() {
    downloadUnderOverPaymentPdf({
      sptId: spt.id,
      jenisSpt: 'SPT Tahunan Wajib Pajak Badan (1771)',
      masaPajak: `Tahun Pajak ${spt.taxPeriodYear}`,
      model: spt.model === 'NORMAL' ? 'Normal' : `Pembetulan ke-${spt.pembetulanKe}`,
      taxpayerTin: spt.entityTin,
      taxpayerName: wpName,
      taxpayerAddress: wpAddress,
      balance: sum.kurangLebihBayar,
      rincian: [
        { uraian: 'Peredaran Bruto Usaha', nilai: `Rp ${rupiah(d1771.peredaranBruto)}` },
        { uraian: 'Laba Bersih Komersial Sebelum Pajak', nilai: `Rp ${rupiah(sum.labaBersihKomersial)}` },
        { uraian: 'Koreksi Fiskal Positif', nilai: `Rp ${rupiah(sum.totalKoreksiPositif)}` },
        { uraian: 'Koreksi Fiskal Negatif', nilai: `(Rp ${rupiah(sum.totalKoreksiNegatif)})` },
        { uraian: 'Penghasilan Neto Fiskal', nilai: `Rp ${rupiah(sum.penghasilanNetoFiskal)}` },
        { uraian: 'Penghasilan Kena Pajak (PKP)', nilai: `Rp ${rupiah(sum.pkp)}` },
        { uraian: 'PPh Badan Terutang', nilai: `Rp ${rupiah(sum.tax.totalPphTerutang)}` },
        { uraian: 'Total Kredit Pajak (PPh 22, 23, 24, 25)', nilai: `Rp ${rupiah(sum.totalKreditPajak)}` },
      ],
      tindakLanjut:
        sum.kurangLebihBayar > 0
          ? 'PPh Pasal 29 Kurang Bayar — Lunasi via Kode Billing KAP 411126-200'
          : sum.kurangLebihBayar < 0
            ? `PPh Pasal 28A Lebih Bayar — ${d1771.lebihBayarAction}`
            : 'Nihil — Tidak ada pajak kurang/lebih bayar',
      kodeBilling: spt.billing?.kodeBilling,
      statusSpt: spt.status,
    });
  }

  function submit(password: string, provider: CertificateProvider) {
    if (!password || !canSignSptRole) return;
    let createdBilling: SptDoc['billing'] = null;
    const due = Math.max(0, sum.kurangLebihBayar);
    mutate((d) => {
      const s = d.spts.find((x) => x.id === spt.id);
      if (!s) return;
      s.signature = { provider, signerNik: d.session!.personNik, signedAt: new Date().toISOString() };
      if (due > 0) {
        s.status = 'MENUNGGU_PEMBAYARAN';
        const created = new Date();
        const expires = new Date(created.getTime() + 48 * 3600 * 1000);
        const masaPajak = `00-${s.taxPeriodYear}`;
        const kodeBilling = String(Math.floor(100_000_000_000_000 + Math.random() * 900_000_000_000_000));
        s.billing = {
          kodeBilling,
          kapKjs: '411126-200',
          masaPajak,
          nominal: due,
          createdAt: created.toISOString(),
          expiresAt: expires.toISOString(),
        };
        createdBilling = s.billing;
        d.billings.push({
          id: crypto.randomUUID(),
          entityTin: s.entityTin,
          kodeBilling,
          kapKjs: '411126-200',
          kapKjsLabel: '411126-200 — PPh Badan Tahunan (Pasal 29)',
          masaPajak,
          nominal: due,
          uraian: `Kurang Bayar SPT Tahunan Badan 1771 Tahun ${s.taxPeriodYear}`,
          sourceType: 'SPT',
          sourceId: s.id,
          status: 'AKTIF',
          createdAt: created.toISOString(),
          expiresAt: expires.toISOString(),
        });
      } else {
        s.status = 'DILAPORKAN';
        s.submittedAt = new Date().toISOString();
      }
      addAuditEvent(d, 'Laporkan SPT Tahunan Badan 1771', `Tahun ${s.taxPeriodYear} (${sum.statusHasil})`);
    });
    setSigning(false);
    if (createdBilling) {
      const cb = createdBilling as NonNullable<SptDoc['billing']>;
      downloadBillingPdf({
        kodeBilling: cb.kodeBilling,
        kapKjs: cb.kapKjs,
        masaPajak: cb.masaPajak.replace('-', ''),
        nominal: cb.nominal,
        createdAt: cb.createdAt,
        expiresAt: cb.expiresAt,
        taxpayerTin: spt.entityTin,
        taxpayerName: wpName,
        taxpayerAddress: wpAddress,
        uraian: `Pembayaran SPT Tahunan Badan 1771 Tahun ${spt.taxPeriodYear}`,
      });
    }
    setNotice(
      due > 0
        ? 'SPT Tahunan Badan 1771 ditandatangani. Kode billing PPh Pasal 29 terbit — lunasi di kartu di bawah atau menu Pembayaran.'
        : 'SPT Tahunan Badan 1771 berhasil dilaporkan (Dilaporkan).',
    );
  }

  function payNow() {
    if (!canSignSptRole) return;
    const nowIso = new Date().toISOString();
    mutate((d) => {
      const s = d.spts.find((x) => x.id === spt.id);
      if (!s) return;
      s.status = 'DILAPORKAN';
      s.submittedAt = nowIso;
      const b = d.billings.find((x) => x.sourceId === spt.id && x.status === 'AKTIF');
      if (b) {
        b.status = 'LUNAS';
        b.paidAt = nowIso;
        b.paidVia = 'BANK_POS';
      }
    });
    setNotice('Pembayaran PPh Pasal 29 Badan tercatat. SPT Tahunan 1771 berstatus DILAPORKAN.');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="text-[13px] text-brand-600 hover:underline" onClick={() => router.push('/spt')}>
          ← Kembali ke daftar SPT
        </button>
        <button className="btn-secondary flex items-center gap-1.5 text-xs" onClick={downloadStatusPdf}>
          <Download size={14} /> Unduh PDF Kurang/Lebih Bayar
        </button>
      </div>

      <section className="rounded-card bg-white p-4 shadow-card">
        <h1 className="text-lg font-semibold">SPT TAHUNAN WAJIB PAJAK BADAN (1771)</h1>
        <p className="text-xs text-ink-muted">
          Tahun Pajak {spt.taxPeriodYear} — {wpName} ({spt.entityTin})
        </p>

        <nav className="mt-3 flex flex-wrap gap-3 border-b border-line text-[13px]">
          {BADAN_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-1 pb-2 ${
                tab === t.key ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-ink-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {notice && (
          <p className="mt-3 rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-[13px] text-brand-800">
            {notice}
          </p>
        )}

        {tab === 'UTAMA' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-md border border-line p-3">
              <p className="mb-2 text-[13px] font-semibold text-brand-800">A. Tarif PPh Badan & Penghitungan Pajak</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="field-label">Skema Tarif PPh Badan</label>
                  <select
                    className="field-input"
                    disabled={!editable}
                    value={d1771.skemaTarif}
                    onChange={(e) => patchBadan({ skemaTarif: e.target.value as BadanTarifScheme })}
                  >
                    <option value="PASAL_31E">Fasilitas Pasal 31E UU PPh (Omzet s.d. Rp50 Miliar)</option>
                    <option value="UMUM_22">Tarif Umum Pasal 17 (22% Penuh)</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Kompensasi Kerugian Fiskal (Rp)</label>
                  <input
                    type="number"
                    className="field-input text-right"
                    disabled={!editable}
                    value={d1771.kompensasiKerugian}
                    onChange={(e) => patchBadan({ kompensasiKerugian: +e.target.value })}
                  />
                </div>
              </div>

              <table className="data-table mt-3">
                <tbody>
                  <tr><td>1. Peredaran Bruto Usaha (1771-II)</td><td className="text-right font-mono">Rp {rupiah(d1771.peredaranBruto)}</td></tr>
                  <tr><td>2. Laba Bersih Komersial Sebelum Pajak (1771-I)</td><td className="text-right font-mono">Rp {rupiah(sum.labaBersihKomersial)}</td></tr>
                  <tr><td>3. Koreksi Fiskal Positif (1771-I)</td><td className="text-right font-mono">+ Rp {rupiah(sum.totalKoreksiPositif)}</td></tr>
                  <tr><td>4. Koreksi Fiskal Negatif (1771-I)</td><td className="text-right font-mono text-bad">- Rp {rupiah(sum.totalKoreksiNegatif)}</td></tr>
                  <tr className="font-semibold"><td>5. Penghasilan Neto Fiskal</td><td className="text-right font-mono">Rp {rupiah(sum.penghasilanNetoFiskal)}</td></tr>
                  <tr><td>6. Kompensasi Kerugian Fiskal</td><td className="text-right font-mono">- Rp {rupiah(d1771.kompensasiKerugian)}</td></tr>
                  <tr className="font-semibold"><td>7. Penghasilan Kena Pajak (PKP)</td><td className="text-right font-mono">Rp {rupiah(sum.pkp)}</td></tr>
                  {sum.tax.effectivePasal31E && (
                    <>
                      <tr>
                        <td className="pl-6 text-xs text-ink-muted">• Bagian PKP Fasilitas Pasal 31E (11%): Rp {rupiah(sum.tax.pkpFasilitas)}</td>
                        <td className="text-right font-mono text-xs">Rp {rupiah(sum.tax.pphFasilitas)}</td>
                      </tr>
                      <tr>
                        <td className="pl-6 text-xs text-ink-muted">• Bagian PKP Non-Fasilitas (22%): Rp {rupiah(sum.tax.pkpNonFasilitas)}</td>
                        <td className="text-right font-mono text-xs">Rp {rupiah(sum.tax.pphNonFasilitas)}</td>
                      </tr>
                    </>
                  )}
                  <tr className="font-semibold"><td>8. PPh Badan Terutang</td><td className="text-right font-mono">Rp {rupiah(sum.tax.totalPphTerutang)}</td></tr>
                  <tr><td>9. Total Kredit Pajak (PPh 22, 23, 24 & Angsuran PPh 25)</td><td className="text-right font-mono">Rp {rupiah(sum.totalKreditPajak)}</td></tr>
                  <tr className={`font-bold ${sum.kurangLebihBayar > 0 ? 'bg-[#FFF3F0] text-bad' : sum.kurangLebihBayar < 0 ? 'bg-[#EAF7EE] text-good' : 'bg-canvas'}`}>
                    <td>
                      10. {sum.kurangLebihBayar > 0 ? 'PPh Kurang Bayar (Pasal 29)' : sum.kurangLebihBayar < 0 ? 'PPh Lebih Bayar (Pasal 28A)' : 'Status Nihil'}
                    </td>
                    <td className="text-right font-mono">Rp {rupiah(Math.abs(sum.kurangLebihBayar))}</td>
                  </tr>
                  <tr>
                    <td>11. Estimasi Angsuran PPh Pasal 25 Tahun Berikutnya / Bulan</td>
                    <td className="text-right font-mono">Rp {rupiah(sum.angsuranPph25Berikutnya)}</td>
                  </tr>
                </tbody>
              </table>

              {sum.kurangLebihBayar < 0 && (
                <div className="mt-3 rounded border border-good/30 bg-[#EAF7EE] p-3 text-[13px]">
                  <span className="font-semibold text-good">Permohonan PPh Pasal 28A Lebih Bayar: </span>
                  <label className="ml-3 inline-flex items-center gap-1">
                    <input type="radio" disabled={!editable} checked={d1771.lebihBayarAction === 'RESTITUSI'} onChange={() => patchBadan({ lebihBayarAction: 'RESTITUSI' })} />
                    Restitusi
                  </label>
                  <label className="ml-3 inline-flex items-center gap-1">
                    <input type="radio" disabled={!editable} checked={d1771.lebihBayarAction === 'KOMPENSASI'} onChange={() => patchBadan({ lebihBayarAction: 'KOMPENSASI' })} />
                    Kompensasi
                  </label>
                </div>
              )}
            </div>

            {spt.status === 'MENUNGGU_PEMBAYARAN' && spt.billing && (
              <div className="rounded-md border border-accent bg-[#FFF8E6] p-4">
                <p className="text-[13px] font-semibold">Kode Billing PPh Pasal 29 Badan: <span className="font-mono">{spt.billing.kodeBilling}</span></p>
                <p className="mt-1 text-xs text-ink-muted">Nominal: Rp {rupiah(spt.billing.nominal)} (KAP 411126-200)</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-primary" onClick={payNow} disabled={!canSignSptRole}>Simulasikan Pembayaran</button>
                  <button
                    className="btn-secondary"
                    onClick={() =>
                      downloadBillingPdf({
                        kodeBilling: spt.billing!.kodeBilling,
                        kapKjs: spt.billing!.kapKjs,
                        masaPajak: spt.billing!.masaPajak.replace('-', ''),
                        nominal: spt.billing!.nominal,
                        createdAt: spt.billing!.createdAt,
                        expiresAt: spt.billing!.expiresAt,
                        taxpayerTin: spt.entityTin,
                        taxpayerName: wpName,
                        taxpayerAddress: wpAddress,
                      })
                    }
                  >
                    Unduh Billing (PDF)
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-md border border-line p-3">
              <p className="mb-2 text-[13px] font-semibold text-brand-800">B. Pernyataan & Penandatangan</p>
              {declarationEditable ? (
                <div className="space-y-2 text-[13px]">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={spt.declaration.agreed}
                      onChange={(e) =>
                        mutate((d) => {
                          const s = d.spts.find((x) => x.id === spt.id);
                          if (s) s.declaration.agreed = e.target.checked;
                        })
                      }
                    />
                    Saya menyatakan bahwa seluruh data pada SPT Tahunan Badan 1771 beserta lampiran 1771-I s.d. 1771-V adalah benar, lengkap, dan jelas.
                  </label>
                  <div className="max-w-sm">
                    <label className="field-label">Nama Penandatangan</label>
                    <input
                      className="field-input"
                      value={spt.declaration.signerName}
                      placeholder={db.session!.personName}
                      onChange={(e) =>
                        mutate((d) => {
                          const s = d.spts.find((x) => x.id === spt.id);
                          if (s) s.declaration.signerName = e.target.value;
                        })
                      }
                    />
                  </div>
                  <div className="pt-2">
                    <button
                      className="btn-primary"
                      onClick={() => setSigning(true)}
                      disabled={!spt.declaration.agreed || !spt.declaration.signerName}
                    >
                      Bayar dan Lapor
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[13px] text-ink-muted">
                  Penandatangan: <strong>{spt.declaration.signerName || '-'}</strong> | Status: <strong>{spt.status}</strong>
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'L-I' && (
          <div className="mt-4 space-y-5">
            <div className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Penghasilan dari Luar Usaha (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.penghasilanLuarUsaha} onChange={(e) => patchBadan({ penghasilanLuarUsaha: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya dari Luar Usaha (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaLuarUsaha} onChange={(e) => patchBadan({ biayaLuarUsaha: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Laba Bersih Komersial Sebelum Pajak</label>
                <output className="field-input block bg-canvas text-right font-mono font-semibold">Rp {rupiah(sum.labaBersihKomersial)}</output>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">Koreksi Fiskal Positif (Menambah Laba Fiskal — Total: Rp {rupiah(sum.totalKoreksiPositif)})</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={() => addKoreksi('koreksiPositif')}>+ Tambah Koreksi Positif</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Uraian Pos Biaya / Koreksi</th><th>Dasar Pasal</th><th className="text-right">Jumlah (Rp)</th><th /></tr></thead>
                <tbody>
                  {d1771.koreksiPositif.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-ink-muted">Belum ada koreksi fiskal positif.</td></tr>}
                  {d1771.koreksiPositif.map((r) => (
                    <tr key={r.id}>
                      <td><input className="field-input" disabled={!editable} value={r.uraian} onChange={(e) => patchBadan({ koreksiPositif: d1771.koreksiPositif.map((x) => x.id === r.id ? { ...x, uraian: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={r.pasalDasar} onChange={(e) => patchBadan({ koreksiPositif: d1771.koreksiPositif.map((x) => x.id === r.id ? { ...x, pasalDasar: e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={r.jumlah} onChange={(e) => patchBadan({ koreksiPositif: d1771.koreksiPositif.map((x) => x.id === r.id ? { ...x, jumlah: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchBadan({ koreksiPositif: d1771.koreksiPositif.filter((x) => x.id !== r.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">Koreksi Fiskal Negatif (Mengurangi Laba Fiskal — Total: Rp {rupiah(sum.totalKoreksiNegatif)})</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={() => addKoreksi('koreksiNegatif')}>+ Tambah Koreksi Negatif</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Uraian Pos Penghasilan / Koreksi</th><th>Dasar Pasal</th><th className="text-right">Jumlah (Rp)</th><th /></tr></thead>
                <tbody>
                  {d1771.koreksiNegatif.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-ink-muted">Belum ada koreksi fiskal negatif.</td></tr>}
                  {d1771.koreksiNegatif.map((r) => (
                    <tr key={r.id}>
                      <td><input className="field-input" disabled={!editable} value={r.uraian} onChange={(e) => patchBadan({ koreksiNegatif: d1771.koreksiNegatif.map((x) => x.id === r.id ? { ...x, uraian: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={r.pasalDasar} onChange={(e) => patchBadan({ koreksiNegatif: d1771.koreksiNegatif.map((x) => x.id === r.id ? { ...x, pasalDasar: e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={r.jumlah} onChange={(e) => patchBadan({ koreksiNegatif: d1771.koreksiNegatif.map((x) => x.id === r.id ? { ...x, jumlah: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchBadan({ koreksiNegatif: d1771.koreksiNegatif.filter((x) => x.id !== r.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'L-II' && (
          <div className="mt-4 space-y-4">
            <h2 className="text-[13px] font-semibold">1771-II — Peredaran Usaha, HPP, dan Perincian Biaya Usaha Komersial</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Peredaran Bruto Usaha (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.peredaranBruto} onChange={(e) => patchBadan({ peredaranBruto: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Harga Pokok Penjualan / HPP (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.hpp} onChange={(e) => patchBadan({ hpp: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya Gaji, Upah & Tunjangan (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaGaji} onChange={(e) => patchBadan({ biayaGaji: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya Sewa (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaSewa} onChange={(e) => patchBadan({ biayaSewa: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya Penyusutan & Amortisasi (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaPenyusutan} onChange={(e) => patchBadan({ biayaPenyusutan: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya Pemasaran & Promosi (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaPemasaran} onChange={(e) => patchBadan({ biayaPemasaran: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Biaya Operasional Lainnya (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.biayaOperasionalLain} onChange={(e) => patchBadan({ biayaOperasionalLain: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Total Biaya Usaha</label>
                <output className="field-input block bg-canvas text-right font-mono">Rp {rupiah(sum.totalBiayaUsaha)}</output>
              </div>
              <div>
                <label className="field-label">Laba Usaha Komersial</label>
                <output className="field-input block bg-canvas text-right font-mono font-semibold">Rp {rupiah(sum.labaUsahaKomersial)}</output>
              </div>
            </div>
          </div>
        )}

        {tab === 'L-III' && (
          <div className="mt-4 space-y-4">
            <h2 className="text-[13px] font-semibold">1771-III — Kredit Pajak Dalam Negeri, Luar Negeri & Angsuran PPh 25</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="field-label">Kredit PPh Pasal 22 (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.kreditPph22} onChange={(e) => patchBadan({ kreditPph22: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Kredit PPh Pasal 23 (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.kreditPph23} onChange={(e) => patchBadan({ kreditPph23: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Kredit PPh Pasal 24 LN (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.kreditPph24} onChange={(e) => patchBadan({ kreditPph24: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Angsuran PPh Pasal 25 Disetor (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.angsuranPph25} onChange={(e) => patchBadan({ angsuranPph25: +e.target.value })} />
              </div>
            </div>
            <div className="rounded border border-line bg-canvas p-3 text-[13px]">
              Total Kredit Pajak Diperhitungkan: <strong className="font-mono">Rp {rupiah(sum.totalKreditPajak)}</strong>
            </div>
          </div>
        )}

        {tab === 'L-IV-V' && (
          <div className="mt-4 space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Penghasilan Kena PPh Final (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.penghasilanFinal} onChange={(e) => patchBadan({ penghasilanFinal: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">PPh Final Terutang (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.pphFinalTerutang} onChange={(e) => patchBadan({ pphFinalTerutang: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Penghasilan Bukan Objek Pajak (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1771.penghasilanBukanObjek} onChange={(e) => patchBadan({ penghasilanBukanObjek: +e.target.value })} />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold">1771-V — Daftar Pemegang Saham & Pengurus</h2>
                {editable && (
                  <div className="flex gap-2">
                    <button className="btn-secondary text-xxs" onClick={syncPengurusFromRelatedParties}>Muat dari Pihak Terkait</button>
                    <button className="btn-secondary text-xxs" onClick={addPengurus}>+ Tambah Pengurus/Pemegang Saham</button>
                  </div>
                )}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Nama</th><th>NPWP / NIK</th><th>Jabatan</th><th className="text-right">Saham (%)</th><th className="text-right">Modal Disetor (Rp)</th><th /></tr></thead>
                <tbody>
                  {d1771.pengurusSaham.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-ink-muted">Belum ada data pengurus/pemegang saham.</td></tr>}
                  {d1771.pengurusSaham.map((p) => (
                    <tr key={p.id}>
                      <td><input className="field-input" disabled={!editable} value={p.nama} onChange={(e) => patchBadan({ pengurusSaham: d1771.pengurusSaham.map((x) => x.id === p.id ? { ...x, nama: e.target.value } : x) })} /></td>
                      <td><input className="field-input font-mono" disabled={!editable} value={p.npwpNik} onChange={(e) => patchBadan({ pengurusSaham: d1771.pengurusSaham.map((x) => x.id === p.id ? { ...x, npwpNik: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={p.jabatan} onChange={(e) => patchBadan({ pengurusSaham: d1771.pengurusSaham.map((x) => x.id === p.id ? { ...x, jabatan: e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input w-20 text-right" disabled={!editable} value={p.persenSaham} onChange={(e) => patchBadan({ pengurusSaham: d1771.pengurusSaham.map((x) => x.id === p.id ? { ...x, persenSaham: +e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={p.modalDisetor} onChange={(e) => patchBadan({ pengurusSaham: d1771.pengurusSaham.map((x) => x.id === p.id ? { ...x, modalDisetor: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchBadan({ pengurusSaham: d1771.pengurusSaham.filter((x) => x.id !== p.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {signing && (
        <SignDialog
          signerNik={db.session!.personNik}
          credential={getSigningCredential(db, db.session?.personNik)}
          requireSave={true}
          onCancel={() => setSigning(false)}
          onConfirm={submit}
        />
      )}
    </div>
  );
}

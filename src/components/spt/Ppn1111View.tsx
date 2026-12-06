'use client';

import { useMemo, useState } from 'react';
import type { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import type { Database } from '@/lib/storage/db';
import { addAuditEvent, getSigningCredential } from '@/lib/storage/db';
import { SignDialog } from '@/components/ui/SignDialog';
import { buildPpn1111Summary } from '@/lib/domain/ppn1111';
import { downloadBillingPdf } from '@/lib/domain/billingPdf';
import { downloadUnderOverPaymentPdf } from '@/lib/domain/taxPdf';
import { emptyPpn1111Data, type CertificateProvider, type SptDoc, type SptPpn1111Data } from '@/lib/domain/types';

type PpnTab = 'UTAMA' | 'AB' | 'A1' | 'A2' | 'B1' | 'B2';
const PPN_TABS: { key: PpnTab; label: string }[] = [
  { key: 'UTAMA', label: 'Induk (I–IV)' },
  { key: 'AB', label: 'Lampiran AB' },
  { key: 'A1', label: 'A1 (Ekspor)' },
  { key: 'A2', label: 'A2 (Keluaran & Retur)' },
  { key: 'B1', label: 'B1 (Impor)' },
  { key: 'B2', label: 'B2 (Masukan & Retur)' },
];

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const rupiah = (n: number) => n.toLocaleString('id-ID');

export function Ppn1111SptView({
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
  const [tab, setTab] = useState<PpnTab>('UTAMA');
  const [signing, setSigning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const entity = db.entities.find((e) => e.tin === spt.entityTin);
  const manual = spt.ppn1111 ?? emptyPpn1111Data();
  const sum = useMemo(
    () => buildPpn1111Summary(spt, db.taxInvoices, db.taxInvoiceReturns),
    [spt, db.taxInvoices, db.taxInvoiceReturns],
  );

  const isKonsep = spt.status === 'KONSEP';
  const editable = isKonsep && canDraftSptRole;
  const declarationEditable = isKonsep && canSignSptRole;

  function patchPpn(patch: Partial<SptPpn1111Data>) {
    mutate((d) => {
      const s = d.spts.find((x) => x.id === spt.id);
      if (!s) return;
      s.ppn1111 = { ...(s.ppn1111 ?? emptyPpn1111Data()), ...patch };
    });
  }

  function downloadStatusPdf() {
    downloadUnderOverPaymentPdf({
      sptId: spt.id,
      jenisSpt: 'SPT Masa PPN (Formulir 1111)',
      masaPajak: `${MONTHS[spt.taxPeriodMonth - 1]} ${spt.taxPeriodYear}`,
      model: spt.model === 'NORMAL' ? 'Normal' : `Pembetulan ke-${spt.pembetulanKe}`,
      taxpayerTin: spt.entityTin,
      taxpayerName: entity?.name ?? '-',
      taxpayerAddress: entity?.address ?? '-',
      balance: sum.kurangLebihBayar,
      rincian: [
        { uraian: 'Penyerahan DPP Total (A1 + A2 - Retur)', nilai: `Rp ${rupiah(sum.totalPenyerahanDpp)}` },
        { uraian: 'PPN Keluaran Dipungut Sendiri', nilai: `Rp ${rupiah(sum.ppnDipungutSendiri)}` },
        { uraian: 'Dikurangi: Retur Pajak Keluaran', nilai: `Rp ${rupiah(sum.returKeluaran.ppn)}` },
        { uraian: 'PPN Masukan Dapat Dikreditkan (Credited)', nilai: `Rp ${rupiah(sum.ppnMasukanKreditBruto)}` },
        { uraian: 'Dikurangi: Retur Pajak Masukan', nilai: `Rp ${rupiah(sum.returMasukan.ppn)}` },
        { uraian: 'Kompensasi Kelebihan PPN Masa Lalu & Setoran Dimuka', nilai: `Rp ${rupiah(sum.kompensasiMasaLalu + sum.ppnDisetorDimuka)}` },
      ],
      tindakLanjut:
        sum.kurangLebihBayar > 0
          ? 'Buat Kode Billing / Bayar via Deposit (KAP 411211-100)'
          : sum.kurangLebihBayar < 0
            ? manual.lebihBayarAction === 'KOMPENSASI'
              ? 'Dikompensasikan ke Masa Pajak Berikutnya'
              : 'Permohonan Pengembalian (Restitusi)'
            : 'Nihil — Tidak ada pembayaran pajak',
      kodeBilling: spt.billing?.kodeBilling,
      statusSpt: spt.status,
    });
  }

  function submit(password: string, provider: CertificateProvider) {
    if (!password || !canSignSptRole || sum.pendingSigningCount > 0) return;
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
        const masaPajak = `${String(s.taxPeriodMonth).padStart(2, '0')}-${s.taxPeriodYear}`;
        const kodeBilling = String(Math.floor(100_000_000_000_000 + Math.random() * 900_000_000_000_000));
        s.billing = {
          kodeBilling,
          kapKjs: '411211-100',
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
          kapKjs: '411211-100',
          kapKjsLabel: '411211-100 — PPN Dalam Negeri (Masa)',
          masaPajak,
          nominal: due,
          uraian: `Kurang Bayar SPT Masa PPN 1111 Masa ${masaPajak}`,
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
      addAuditEvent(d, 'Laporkan SPT Masa PPN 1111', `${MONTHS[s.taxPeriodMonth - 1]} ${s.taxPeriodYear} (${sum.statusHasil})`);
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
        taxpayerName: entity?.name ?? '-',
        taxpayerAddress: entity?.address ?? '-',
        uraian: `Pembayaran SPT Masa PPN 1111 Masa ${cb.masaPajak}`,
      });
    }
    setNotice(
      due > 0
        ? 'SPT Masa PPN ditandatangani. Kode billing Kurang Bayar diterbitkan — lanjutkan pembayaran di menu Pembayaran atau kartu di bawah.'
        : 'SPT Masa PPN ditandatangani dan langsung tercatat sebagai Dilaporkan.',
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
      addAuditEvent(d, 'Bayar SPT Masa PPN 1111', `${MONTHS[spt.taxPeriodMonth - 1]} ${spt.taxPeriodYear}`);
    });
    setNotice('Pembayaran PPN tercatat. SPT Masa PPN 1111 berstatus DILAPORKAN.');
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
        <h1 className="text-lg font-semibold">SPT MASA PPN (FORMULIR 1111)</h1>
        <p className="text-xs text-ink-muted">
          Periode {MONTHS[spt.taxPeriodMonth - 1]} {spt.taxPeriodYear} — {entity?.name ?? spt.entityTin}
        </p>

        <nav className="mt-3 flex flex-wrap gap-3 border-b border-line text-[13px]">
          {PPN_TABS.map((t) => (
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

        {sum.pendingSigningCount > 0 && (
          <p className="mt-3 rounded-md border border-warn/40 bg-[#FFF4E8] px-3 py-2 text-[13px] text-ink">
            Ada <strong>{sum.pendingSigningCount} faktur pajak</strong> pada masa ini yang masih menunggu tanda tangan (`SUBMITTED`). Setujui atau batalkan dulu di menu e-Faktur sebelum melaporkan SPT PPN.
          </p>
        )}

        {tab === 'UTAMA' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-md border border-line p-3">
              <p className="mb-2 text-[13px] font-semibold text-brand-800">I. Penyerahan Barang dan Jasa</p>
              <table className="data-table">
                <tbody>
                  <tr><td>A. Terutang PPN: Ekspor (Lampiran A1)</td><td className="text-right font-mono">Rp {rupiah(sum.dppEkspor)}</td></tr>
                  <tr><td>B. Penyerahan yang PPN-nya Harus Dipungut Sendiri (Netto Retur)</td><td className="text-right font-mono">Rp {rupiah(Math.max(0, sum.dppDipungutSendiri - sum.returKeluaran.dpp))}</td></tr>
                  <tr><td>C. Penyerahan yang PPN-nya Dipungut oleh Pemungut PPN</td><td className="text-right font-mono">Rp {rupiah(sum.dppPemungut)}</td></tr>
                  <tr><td>D. Penyerahan Tidak Dipungut / Dibebaskan PPN</td><td className="text-right font-mono">Rp {rupiah(sum.dppTidakDipungut + sum.dppDibebaskan)}</td></tr>
                  <tr className="font-semibold bg-canvas"><td>Total Dasar Pengenaan Pajak (DPP) Penyerahan</td><td className="text-right font-mono">Rp {rupiah(sum.totalPenyerahanDpp)}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-md border border-line p-3">
              <p className="mb-2 text-[13px] font-semibold text-brand-800">II. Penghitungan PPN Kurang Bayar / Lebih Bayar</p>
              <table className="data-table">
                <tbody>
                  <tr><td>A. Pajak Keluaran yang Harus Dipungut Sendiri (Bruto)</td><td className="text-right font-mono">Rp {rupiah(sum.ppnDipungutSendiri)}</td></tr>
                  <tr><td>B. Dikurangi: Retur Pajak Keluaran ({sum.returKeluaran.count} nota)</td><td className="text-right font-mono text-bad">- Rp {rupiah(sum.returKeluaran.ppn)}</td></tr>
                  <tr className="font-semibold"><td>C. Pajak Keluaran Netto</td><td className="text-right font-mono">Rp {rupiah(sum.ppnKeluaranNetto)}</td></tr>
                  <tr><td>D. Pajak Masukan yang Dapat Dikreditkan (Netto Retur Masukan)</td><td className="text-right font-mono">Rp {rupiah(sum.ppnMasukanKreditNetto)}</td></tr>
                  <tr>
                    <td>E. Kompensasi Kelebihan PPN Masa Pajak Sebelumnya</td>
                    <td className="text-right">
                      {editable ? (
                        <input
                          type="number"
                          className="field-input w-44 text-right"
                          value={manual.kompensasiMasaLalu}
                          onChange={(e) => patchPpn({ kompensasiMasaLalu: +e.target.value })}
                        />
                      ) : `Rp ${rupiah(manual.kompensasiMasaLalu)}`}
                    </td>
                  </tr>
                  <tr>
                    <td>F. PPN Disetor Dimuka dalam Masa Pajak yang Sama</td>
                    <td className="text-right">
                      {editable ? (
                        <input
                          type="number"
                          className="field-input w-44 text-right"
                          value={manual.ppnDisetorDimuka}
                          onChange={(e) => patchPpn({ ppnDisetorDimuka: +e.target.value })}
                        />
                      ) : `Rp ${rupiah(manual.ppnDisetorDimuka)}`}
                    </td>
                  </tr>
                  <tr className={`font-bold ${sum.kurangLebihBayar > 0 ? 'bg-[#FFF3F0] text-bad' : sum.kurangLebihBayar < 0 ? 'bg-[#EAF7EE] text-good' : 'bg-canvas'}`}>
                    <td>
                      G. Status Akhir: {sum.statusHasil.replace('_', ' ')}
                    </td>
                    <td className="text-right font-mono">
                      Rp {rupiah(Math.abs(sum.kurangLebihBayar))}
                    </td>
                  </tr>
                </tbody>
              </table>

              {sum.kurangLebihBayar < 0 && (
                <div className="mt-3 rounded border border-good/30 bg-[#EAF7EE] p-3 text-[13px]">
                  <p className="font-semibold text-good">III. Permohonan Kelebihan Pembayaran PPN:</p>
                  <div className="mt-1.5 flex gap-4">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        disabled={!editable}
                        checked={manual.lebihBayarAction === 'KOMPENSASI'}
                        onChange={() => patchPpn({ lebihBayarAction: 'KOMPENSASI' })}
                      />
                      Dikompensasikan ke Masa Pajak Berikutnya
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        disabled={!editable}
                        checked={manual.lebihBayarAction === 'RESTITUSI'}
                        onChange={() => patchPpn({ lebihBayarAction: 'RESTITUSI' })}
                      />
                      Dikembalikan (Restitusi)
                    </label>
                  </div>
                </div>
              )}
            </div>

            {spt.status === 'MENUNGGU_PEMBAYARAN' && spt.billing && (
              <div className="rounded-md border border-accent bg-[#FFF8E6] p-4">
                <p className="text-[13px] font-semibold">Kode Billing PPN Kurang Bayar: <span className="font-mono">{spt.billing.kodeBilling}</span></p>
                <p className="mt-1 text-xs text-ink-muted">Nominal: Rp {rupiah(spt.billing.nominal)} (KAP 411211-100)</p>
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
                        taxpayerName: entity?.name ?? '-',
                        taxpayerAddress: entity?.address ?? '-',
                      })
                    }
                  >
                    Unduh Billing (PDF)
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-md border border-line p-3">
              <p className="mb-2 text-[13px] font-semibold text-brand-800">IV. Pernyataan & Penandatangan</p>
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
                    Saya menyatakan bahwa apa yang telah saya beritahukan di atas beserta lampiran-lampirannya adalah benar, lengkap, dan jelas.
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
                  <div className="pt-2 flex gap-2">
                    <button
                      className="btn-primary"
                      onClick={() => setSigning(true)}
                      disabled={!spt.declaration.agreed || !spt.declaration.signerName || sum.pendingSigningCount > 0}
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

        {tab === 'AB' && (
          <div className="mt-4 space-y-3 text-[13px]">
            <h2 className="font-semibold">Lampiran AB — Rekapitulasi Penyerahan dan Perolehan</h2>
            <table className="data-table">
              <tbody>
                <tr><td>A. Penyerahan Dalam Negeri dengan Faktur Pajak Dipungut Sendiri</td><td className="text-right">DPP Rp {rupiah(sum.dppDipungutSendiri)} | PPN Rp {rupiah(sum.ppnDipungutSendiri)}</td></tr>
                <tr><td>B. Penyerahan kepada Pemungut PPN (02/03)</td><td className="text-right">DPP Rp {rupiah(sum.dppPemungut)} | PPN Rp {rupiah(sum.ppnPemungut)}</td></tr>
                <tr><td>C. Retur Penyerahan (Mengurangi PK)</td><td className="text-right">DPP Rp {rupiah(sum.returKeluaran.dpp)} | PPN Rp {rupiah(sum.returKeluaran.ppn)}</td></tr>
                <tr><td>D. Perolehan BKP/JKP Dalam Negeri (Pajak Masukan Dikreditkan)</td><td className="text-right">DPP Rp {rupiah(sum.dppMasukanKredit)} | PPN Rp {rupiah(sum.ppnMasukanKreditNetto)}</td></tr>
              </tbody>
            </table>
          </div>
        )}

        {tab === 'A1' && (
          <div className="mt-4 space-y-3">
            <h2 className="font-semibold text-[13px]">Lampiran A1 — Daftar Ekspor BKP/JKP</h2>
            <div className="max-w-sm">
              <label className="field-label">Nilai DPP Ekspor (Rp)</label>
              <input
                type="number"
                className="field-input text-right"
                disabled={!editable}
                value={manual.penyerahanEkspor}
                onChange={(e) => patchPpn({ penyerahanEkspor: +e.target.value })}
              />
            </div>
          </div>
        )}

        {tab === 'A2' && (
          <div className="mt-4 space-y-3">
            <h2 className="font-semibold text-[13px]">Lampiran A2 — Daftar Pajak Keluaran ({sum.keluaranInvoices.length} Faktur)</h2>
            <table className="data-table">
              <thead>
                <tr><th>NPWP Pembeli</th><th>Nama Pembeli</th><th>No. Seri Faktur</th><th className="text-right">DPP</th><th className="text-right">PPN</th></tr>
              </thead>
              <tbody>
                {sum.keluaranInvoices.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-ink-muted">Tidak ada Faktur Keluaran Approved pada masa ini.</td></tr>}
                {sum.keluaranInvoices.map((f) => (
                  <tr key={f.id}>
                    <td className="font-mono text-xxs">{f.counterpartTin}</td>
                    <td>{f.counterpartName}</td>
                    <td className="font-mono text-xxs">{f.nomorFaktur}</td>
                    <td className="text-right">{rupiah(f.totalDpp)}</td>
                    <td className="text-right">{rupiah(f.totalPpn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'B1' && (
          <div className="mt-4 space-y-3 text-[13px]">
            <h2 className="font-semibold">Lampiran B1 — Daftar Pajak Masukan Impor BKP/JKP</h2>
            <p className="text-ink-muted">Data PIB/Impor yang dapat dikreditkan direkam melalui menu Pajak Masukan e-Faktur.</p>
          </div>
        )}

        {tab === 'B2' && (
          <div className="mt-4 space-y-3">
            <h2 className="font-semibold text-[13px]">Lampiran B2 — Pajak Masukan Dapat Dikreditkan ({sum.masukanCredited.length} Faktur)</h2>
            <table className="data-table">
              <thead>
                <tr><th>NPWP Penjual</th><th>Nama Penjual</th><th>No. Faktur Pajak</th><th className="text-right">DPP</th><th className="text-right">PPN</th></tr>
              </thead>
              <tbody>
                {sum.masukanCredited.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-ink-muted">Belum ada Pajak Masukan berstatus Credited pada masa ini.</td></tr>}
                {sum.masukanCredited.map((f) => (
                  <tr key={f.id}>
                    <td className="font-mono text-xxs">{f.counterpartTin}</td>
                    <td>{f.counterpartName}</td>
                    <td className="font-mono text-xxs">{f.nomorFaktur}</td>
                    <td className="text-right">{rupiah(f.totalDpp)}</td>
                    <td className="text-right">{rupiah(f.totalPpn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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

'use client';

import { useMemo, useState } from 'react';
import type { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import type { Database } from '@/lib/storage/db';
import { addAuditEvent, getSigningCredential } from '@/lib/storage/db';
import { SignDialog } from '@/components/ui/SignDialog';
import { buildOp1770Summary, PTKP_ANNUAL } from '@/lib/domain/op1770';
import { downloadBillingPdf } from '@/lib/domain/billingPdf';
import { downloadUnderOverPaymentPdf } from '@/lib/domain/taxPdf';
import { emptyOp1770Data, type CertificateProvider, type SptDoc, type SptOp1770Data } from '@/lib/domain/types';

type OpTab = 'UTAMA' | 'L-1' | 'L-2' | 'L-3' | 'L-4' | 'L-5';
const OP_TABS: { key: OpTab; label: string }[] = [
  { key: 'UTAMA', label: 'Induk (1770)' },
  { key: 'L-1', label: 'L-1 (Harta, Utang, Bukti Potong)' },
  { key: 'L-2', label: 'L-2 (Final & Non-Objek)' },
  { key: 'L-3', label: 'L-3 (Usaha, Norma & Kredit)' },
  { key: 'L-4', label: 'L-4 (Omzet UMKM 12 Bulan)' },
  { key: 'L-5', label: 'L-5 (Kompensasi & PPh 25)' },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const rupiah = (n: number) => n.toLocaleString('id-ID');

export function Op1770SptView({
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
  const [tab, setTab] = useState<OpTab>('UTAMA');
  const [signing, setSigning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const entity = db.entities.find((e) => e.tin === spt.entityTin);
  const wpName = entity?.name ?? db.session?.personName ?? 'Wajib Pajak Orang Pribadi';
  const wpAddress = entity?.address ?? db.mainAccountProfile?.alamat ?? '-';

  const sum = useMemo(() => buildOp1770Summary(spt, db.bupots), [spt, db.bupots]);
  const d1770 = sum.data;
  const isKonsep = spt.status === 'KONSEP';
  const editable = isKonsep && canDraftSptRole;
  const declarationEditable = isKonsep && canSignSptRole;

  function patchOp(patch: Partial<SptOp1770Data>) {
    mutate((d) => {
      const s = d.spts.find((x) => x.id === spt.id);
      if (!s) return;
      s.op1770 = { ...(s.op1770 ?? emptyOp1770Data()), ...patch };
    });
  }

  function addHarta() {
    patchOp({
      harta: [
        ...d1770.harta,
        { id: crypto.randomUUID(), kodeHarta: '012', namaHarta: 'Tabungan / Rekening Bank', tahunPerolehan: spt.taxPeriodYear, hargaPerolehan: 0, keterangan: '' },
      ],
    });
  }

  function addUtang() {
    patchOp({
      utang: [
        ...d1770.utang,
        { id: crypto.randomUUID(), kodeUtang: '101', pemberiPinjaman: 'Bank', alamatPemberi: 'Indonesia', tahunPeminjaman: spt.taxPeriodYear, saldoAkhir: 0 },
      ],
    });
  }

  function addKeluarga() {
    patchOp({
      keluarga: [
        ...d1770.keluarga,
        { id: crypto.randomUUID(), nama: '', nik: '', hubungan: 'Anak', pekerjaan: 'Pelajar' },
      ],
    });
  }

  function addBuktiPotong() {
    patchOp({
      buktiPotongOp: [
        ...d1770.buktiPotongOp,
        { id: crypto.randomUUID(), pemotongTin: '', pemotongName: '', nomorBukti: '', tanggal: `${spt.taxPeriodYear}-12-31`, jenisPajak: 'PPh 21', jumlahDipotong: 0 },
      ],
    });
  }

  function downloadStatusPdf() {
    downloadUnderOverPaymentPdf({
      sptId: spt.id,
      jenisSpt: 'SPT Tahunan Wajib Pajak Orang Pribadi (1770)',
      masaPajak: `Tahun Pajak ${spt.taxPeriodYear}`,
      model: spt.model === 'NORMAL' ? 'Normal' : `Pembetulan ke-${spt.pembetulanKe}`,
      taxpayerTin: spt.entityTin,
      taxpayerName: wpName,
      taxpayerAddress: wpAddress,
      balance: sum.kurangLebihBayar,
      rincian: [
        { uraian: 'Penghasilan Neto Usaha / Pekerjaan Bebas', nilai: `Rp ${rupiah(sum.nettoUsaha)}` },
        { uraian: 'Penghasilan Neto Sehubungan dengan Pekerjaan', nilai: `Rp ${rupiah(d1770.nettoPekerjaan)}` },
        { uraian: 'Penghasilan Neto Dalam Negeri Lainnya', nilai: `Rp ${rupiah(d1770.nettoLainnya)}` },
        { uraian: `PTKP (${d1770.ptkp})`, nilai: `Rp ${rupiah(sum.ptkpNominal)}` },
        { uraian: 'Penghasilan Kena Pajak (PKP)', nilai: `Rp ${rupiah(sum.pkp)}` },
        { uraian: 'PPh Terutang (Tarif Progresif Pasal 17 UU HPP)', nilai: `Rp ${rupiah(sum.pphTerutang)}` },
        { uraian: 'Total Kredit Pajak (Bukti Potong & PPh 25)', nilai: `Rp ${rupiah(sum.totalKreditPajak)}` },
      ],
      tindakLanjut:
        sum.kurangLebihBayar > 0
          ? 'PPh Pasal 29 Kurang Bayar — Lunasi via Kode Billing KAP 411125-200'
          : sum.kurangLebihBayar < 0
            ? `PPh Pasal 28A Lebih Bayar — ${d1770.lebihBayarAction}`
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
          kapKjs: '411125-200',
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
          kapKjs: '411125-200',
          kapKjsLabel: '411125-200 — PPh Orang Pribadi Tahunan (Pasal 29)',
          masaPajak,
          nominal: due,
          uraian: `Kurang Bayar SPT Tahunan WPOP 1770 Tahun ${s.taxPeriodYear}`,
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
      addAuditEvent(d, 'Laporkan SPT Tahunan 1770 WPOP', `Tahun ${s.taxPeriodYear} (${sum.statusHasil})`);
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
        uraian: `Pembayaran SPT Tahunan OP 1770 Tahun ${spt.taxPeriodYear}`,
      });
    }
    setNotice(
      due > 0
        ? 'SPT Tahunan 1770 WPOP ditandatangani. Kode billing PPh Pasal 29 terbit — lunasi di kartu di bawah atau menu Pembayaran.'
        : 'SPT Tahunan 1770 WPOP berhasil dilaporkan (Dilaporkan).',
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
    setNotice('Pembayaran PPh Pasal 29 tercatat. SPT Tahunan 1770 berstatus DILAPORKAN.');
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
        <h1 className="text-lg font-semibold">SPT TAHUNAN WAJIB PAJAK ORANG PRIBADI (1770)</h1>
        <p className="text-xs text-ink-muted">
          Tahun Pajak {spt.taxPeriodYear} — {wpName} ({spt.entityTin})
        </p>

        <nav className="mt-3 flex flex-wrap gap-3 border-b border-line text-[13px]">
          {OP_TABS.map((t) => (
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
              <p className="mb-2 text-[13px] font-semibold text-brand-800">A. Penghasilan Neto & Penghasilan Kena Pajak</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="field-label">Status PTKP</label>
                  <select
                    className="field-input"
                    disabled={!editable}
                    value={d1770.ptkp}
                    onChange={(e) => patchOp({ ptkp: e.target.value })}
                  >
                    {Object.entries(PTKP_ANNUAL).map(([k, v]) => (
                      <option key={k} value={k}>{k} (Rp {rupiah(v)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Penghasilan Neto Pekerjaan (Rp)</label>
                  <input type="number" className="field-input text-right" disabled={!editable} value={d1770.nettoPekerjaan} onChange={(e) => patchOp({ nettoPekerjaan: +e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Penghasilan Neto Lainnya (Rp)</label>
                  <input type="number" className="field-input text-right" disabled={!editable} value={d1770.nettoLainnya} onChange={(e) => patchOp({ nettoLainnya: +e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Zakat / Sumbangan Keagamaan Wajib (Rp)</label>
                  <input type="number" className="field-input text-right" disabled={!editable} value={d1770.zakatSumbangan} onChange={(e) => patchOp({ zakatSumbangan: +e.target.value })} />
                </div>
              </div>

              <table className="data-table mt-3">
                <tbody>
                  <tr><td>1. Penghasilan Neto dari Usaha/Pekerjaan Bebas (L-3)</td><td className="text-right font-mono">Rp {rupiah(sum.nettoUsaha)}</td></tr>
                  <tr><td>2. Penghasilan Neto dari Pekerjaan & Lainnya</td><td className="text-right font-mono">Rp {rupiah(d1770.nettoPekerjaan + d1770.nettoLainnya)}</td></tr>
                  <tr><td>3. Jumlah Penghasilan Neto setelah Zakat & Kompensasi Kerugian</td><td className="text-right font-mono">Rp {rupiah(sum.penghasilanNetoSetelahZakat)}</td></tr>
                  <tr><td>4. Penghasilan Tidak Kena Pajak (PTKP {d1770.ptkp})</td><td className="text-right font-mono">Rp {rupiah(sum.ptkpNominal)}</td></tr>
                  <tr className="font-semibold"><td>5. Penghasilan Kena Pajak (PKP)</td><td className="text-right font-mono">Rp {rupiah(sum.pkp)}</td></tr>
                  <tr className="font-semibold"><td>6. PPh Terutang (Tarif Progresif Pasal 17 UU HPP)</td><td className="text-right font-mono">Rp {rupiah(sum.pphTerutang)}</td></tr>
                  <tr><td>7. Kredit Pajak (Bukti Potong Bupot + L-1 + PPh 22/23/24/25)</td><td className="text-right font-mono">Rp {rupiah(sum.totalKreditPajak)}</td></tr>
                  <tr className={`font-bold ${sum.kurangLebihBayar > 0 ? 'bg-[#FFF3F0] text-bad' : sum.kurangLebihBayar < 0 ? 'bg-[#EAF7EE] text-good' : 'bg-canvas'}`}>
                    <td>
                      8. {sum.kurangLebihBayar > 0 ? 'PPh Kurang Bayar (Pasal 29)' : sum.kurangLebihBayar < 0 ? 'PPh Lebih Bayar (Pasal 28A)' : 'Status Nihil'}
                    </td>
                    <td className="text-right font-mono">Rp {rupiah(Math.abs(sum.kurangLebihBayar))}</td>
                  </tr>
                </tbody>
              </table>

              {sum.kurangLebihBayar < 0 && (
                <div className="mt-3 rounded border border-good/30 bg-[#EAF7EE] p-3 text-[13px]">
                  <span className="font-semibold text-good">Permohonan PPh Pasal 28A Lebih Bayar: </span>
                  <label className="ml-3 inline-flex items-center gap-1">
                    <input type="radio" disabled={!editable} checked={d1770.lebihBayarAction === 'RESTITUSI'} onChange={() => patchOp({ lebihBayarAction: 'RESTITUSI' })} />
                    Restitusi
                  </label>
                  <label className="ml-3 inline-flex items-center gap-1">
                    <input type="radio" disabled={!editable} checked={d1770.lebihBayarAction === 'KOMPENSASI'} onChange={() => patchOp({ lebihBayarAction: 'KOMPENSASI' })} />
                    Kompensasi
                  </label>
                </div>
              )}
            </div>

            {spt.status === 'MENUNGGU_PEMBAYARAN' && spt.billing && (
              <div className="rounded-md border border-accent bg-[#FFF8E6] p-4">
                <p className="text-[13px] font-semibold">Kode Billing PPh Pasal 29: <span className="font-mono">{spt.billing.kodeBilling}</span></p>
                <p className="mt-1 text-xs text-ink-muted">Nominal: Rp {rupiah(spt.billing.nominal)} (KAP 411125-200)</p>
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
                    Saya menyatakan bahwa seluruh data pada SPT Tahunan 1770 beserta lampiran L-1 s.d. L-5 adalah benar, lengkap, dan jelas.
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

        {tab === 'L-1' && (
          <div className="mt-4 space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">L-1 Bagian A — Daftar Harta pada Akhir Tahun (Total: Rp {rupiah(sum.totalHarta)})</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={addHarta}>+ Tambah Harta</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Kode</th><th>Nama Harta</th><th>Tahun</th><th className="text-right">Harga Perolehan (Rp)</th><th /></tr></thead>
                <tbody>
                  {d1770.harta.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-ink-muted">Belum ada harta dicatat.</td></tr>}
                  {d1770.harta.map((h) => (
                    <tr key={h.id}>
                      <td><input className="field-input w-20 font-mono" disabled={!editable} value={h.kodeHarta} onChange={(e) => patchOp({ harta: d1770.harta.map((x) => x.id === h.id ? { ...x, kodeHarta: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={h.namaHarta} onChange={(e) => patchOp({ harta: d1770.harta.map((x) => x.id === h.id ? { ...x, namaHarta: e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input w-24" disabled={!editable} value={h.tahunPerolehan} onChange={(e) => patchOp({ harta: d1770.harta.map((x) => x.id === h.id ? { ...x, tahunPerolehan: +e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={h.hargaPerolehan} onChange={(e) => patchOp({ harta: d1770.harta.map((x) => x.id === h.id ? { ...x, hargaPerolehan: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchOp({ harta: d1770.harta.filter((x) => x.id !== h.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">L-1 Bagian B — Daftar Utang pada Akhir Tahun (Total: Rp {rupiah(sum.totalUtang)})</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={addUtang}>+ Tambah Utang</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Kode</th><th>Pemberi Pinjaman</th><th>Tahun</th><th className="text-right">Saldo Akhir (Rp)</th><th /></tr></thead>
                <tbody>
                  {d1770.utang.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-ink-muted">Belum ada utang dicatat.</td></tr>}
                  {d1770.utang.map((u) => (
                    <tr key={u.id}>
                      <td><input className="field-input w-20 font-mono" disabled={!editable} value={u.kodeUtang} onChange={(e) => patchOp({ utang: d1770.utang.map((x) => x.id === u.id ? { ...x, kodeUtang: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={u.pemberiPinjaman} onChange={(e) => patchOp({ utang: d1770.utang.map((x) => x.id === u.id ? { ...x, pemberiPinjaman: e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input w-24" disabled={!editable} value={u.tahunPeminjaman} onChange={(e) => patchOp({ utang: d1770.utang.map((x) => x.id === u.id ? { ...x, tahunPeminjaman: +e.target.value } : x) })} /></td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={u.saldoAkhir} onChange={(e) => patchOp({ utang: d1770.utang.map((x) => x.id === u.id ? { ...x, saldoAkhir: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchOp({ utang: d1770.utang.filter((x) => x.id !== u.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">L-1 Bagian C — Daftar Susunan Anggota Keluarga</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={addKeluarga}>+ Tambah Anggota</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>Nama</th><th>NIK</th><th>Hubungan</th><th>Pekerjaan</th><th /></tr></thead>
                <tbody>
                  {d1770.keluarga.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-ink-muted">Belum ada data keluarga.</td></tr>}
                  {d1770.keluarga.map((k) => (
                    <tr key={k.id}>
                      <td><input className="field-input" disabled={!editable} value={k.nama} onChange={(e) => patchOp({ keluarga: d1770.keluarga.map((x) => x.id === k.id ? { ...x, nama: e.target.value } : x) })} /></td>
                      <td><input className="field-input font-mono" disabled={!editable} value={k.nik} onChange={(e) => patchOp({ keluarga: d1770.keluarga.map((x) => x.id === k.id ? { ...x, nik: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={k.hubungan} onChange={(e) => patchOp({ keluarga: d1770.keluarga.map((x) => x.id === k.id ? { ...x, hubungan: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={k.pekerjaan} onChange={(e) => patchOp({ keluarga: d1770.keluarga.map((x) => x.id === k.id ? { ...x, pekerjaan: e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchOp({ keluarga: d1770.keluarga.filter((x) => x.id !== k.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold">L-1 Bagian D — Daftar Bukti Pemotongan oleh Pihak Lain (Kredit Otomatis Bupot: Rp {rupiah(sum.kreditDariBupot)})</h2>
                {editable && <button className="btn-secondary text-xxs" onClick={addBuktiPotong}>+ Tambah Bukti Potong</button>}
              </div>
              <table className="data-table mt-2">
                <thead><tr><th>NPWP Pemotong</th><th>Nama Pemotong</th><th>No. Bukti</th><th>Jenis</th><th className="text-right">PPh Dipotong</th><th /></tr></thead>
                <tbody>
                  {d1770.buktiPotongOp.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-ink-muted">Belum ada bukti potong tambahan.</td></tr>}
                  {d1770.buktiPotongOp.map((b) => (
                    <tr key={b.id}>
                      <td><input className="field-input font-mono" disabled={!editable} value={b.pemotongTin} onChange={(e) => patchOp({ buktiPotongOp: d1770.buktiPotongOp.map((x) => x.id === b.id ? { ...x, pemotongTin: e.target.value } : x) })} /></td>
                      <td><input className="field-input" disabled={!editable} value={b.pemotongName} onChange={(e) => patchOp({ buktiPotongOp: d1770.buktiPotongOp.map((x) => x.id === b.id ? { ...x, pemotongName: e.target.value } : x) })} /></td>
                      <td><input className="field-input font-mono" disabled={!editable} value={b.nomorBukti} onChange={(e) => patchOp({ buktiPotongOp: d1770.buktiPotongOp.map((x) => x.id === b.id ? { ...x, nomorBukti: e.target.value } : x) })} /></td>
                      <td>
                        <select className="field-input" disabled={!editable} value={b.jenisPajak} onChange={(e) => patchOp({ buktiPotongOp: d1770.buktiPotongOp.map((x) => x.id === b.id ? { ...x, jenisPajak: e.target.value as 'PPh 21' } : x) })}>
                          <option value="PPh 21">PPh 21</option><option value="PPh 22">PPh 22</option><option value="PPh 23">PPh 23</option><option value="PPh 24">PPh 24</option>
                        </select>
                      </td>
                      <td><input type="number" className="field-input text-right" disabled={!editable} value={b.jumlahDipotong} onChange={(e) => patchOp({ buktiPotongOp: d1770.buktiPotongOp.map((x) => x.id === b.id ? { ...x, jumlahDipotong: +e.target.value } : x) })} /></td>
                      <td>{editable && <button className="text-bad" onClick={() => patchOp({ buktiPotongOp: d1770.buktiPotongOp.filter((x) => x.id !== b.id) })}>Hapus</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'L-2' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Penghasilan Kena PPh Final Lainnya (Bunga Deposito/Sewa/dll) (Rp)</label>
              <input type="number" className="field-input text-right" disabled={!editable} value={d1770.penghasilanFinalLain} onChange={(e) => patchOp({ penghasilanFinalLain: +e.target.value })} />
            </div>
            <div>
              <label className="field-label">PPh Final Terutang Lainnya (Rp)</label>
              <input type="number" className="field-input text-right" disabled={!editable} value={d1770.pphFinalLain} onChange={(e) => patchOp({ pphFinalLain: +e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label">Penghasilan yang Tidak Termasuk Objek Pajak (Warisan/Hibah/Bantuan) (Rp)</label>
              <input type="number" className="field-input text-right" disabled={!editable} value={d1770.penghasilanBukanObjek} onChange={(e) => patchOp({ penghasilanBukanObjek: +e.target.value })} />
            </div>
          </div>
        )}

        {tab === 'L-3' && (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Metode Pencatatan Usaha / Pekerjaan Bebas</label>
                <select className="field-input" disabled={!editable} value={d1770.metodePencatatan} onChange={(e) => patchOp({ metodePencatatan: e.target.value as 'NORMA' | 'PEMBUKUAN' })}>
                  <option value="NORMA">Pencatatan (Norma Penghitungan Penghasilan Neto / NPPN)</option>
                  <option value="PEMBUKUAN">Pembukuan (Peredaran Bruto - Biaya Fiskal)</option>
                </select>
              </div>
              <div>
                <label className="field-label">Peredaran Bruto Usaha/Pekerjaan Bebas Setahun (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1770.peredaranBrutoUsaha} onChange={(e) => patchOp({ peredaranBrutoUsaha: +e.target.value })} />
              </div>
              {d1770.metodePencatatan === 'NORMA' ? (
                <div>
                  <label className="field-label">Persentase Norma NPPN (%)</label>
                  <input type="number" className="field-input text-right" disabled={!editable} value={d1770.normaPersen} onChange={(e) => patchOp({ normaPersen: +e.target.value })} />
                </div>
              ) : (
                <div>
                  <label className="field-label">HPP dan Biaya Usaha Fiskal (Rp)</label>
                  <input type="number" className="field-input text-right" disabled={!editable} value={d1770.hppDanBiayaUsaha} onChange={(e) => patchOp({ hppDanBiayaUsaha: +e.target.value })} />
                </div>
              )}
              <div>
                <label className="field-label">Hasil Penghasilan Neto Usaha (Rp)</label>
                <output className="field-input block bg-canvas text-right font-mono font-semibold">Rp {rupiah(sum.nettoUsaha)}</output>
              </div>
            </div>

            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-4">
              <div>
                <label className="field-label">Kredit PPh 21 Manual (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1770.kreditPph21Manual} onChange={(e) => patchOp({ kreditPph21Manual: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Kredit PPh 22 & 23 (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1770.kreditPph22_23} onChange={(e) => patchOp({ kreditPph22_23: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Kredit PPh 24 LN (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1770.kreditPph24} onChange={(e) => patchOp({ kreditPph24: +e.target.value })} />
              </div>
              <div>
                <label className="field-label">Angsuran PPh Pasal 25 (Rp)</label>
                <input type="number" className="field-input text-right" disabled={!editable} value={d1770.angsuranPph25} onChange={(e) => patchOp({ angsuranPph25: +e.target.value })} />
              </div>
            </div>
          </div>
        )}

        {tab === 'L-4' && (
          <div className="mt-4 space-y-3">
            <h2 className="text-[13px] font-semibold">L-4 — Rekapitulasi Peredaran Bruto UMKM (PPh Final 0,5% PP 55/2022)</h2>
            <p className="text-xs text-ink-muted">
              Untuk WP Orang Pribadi, bagian peredaran bruto kumulatif sampai dengan <strong>Rp 500.000.000</strong> dalam 1 tahun pajak tidak dikenai PPh Final 0,5%.
            </p>
            <div className="grid gap-2 sm:grid-cols-4">
              {MONTHS_SHORT.map((m, idx) => (
                <div key={m}>
                  <label className="field-label">{m} {spt.taxPeriodYear}</label>
                  <input
                    type="number"
                    className="field-input text-right"
                    disabled={!editable}
                    value={d1770.omzetUmkmBulanan[idx] ?? 0}
                    onChange={(e) => {
                      const next = [...d1770.omzetUmkmBulanan];
                      next[idx] = +e.target.value;
                      patchOp({ omzetUmkmBulanan: next });
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="grid gap-3 rounded border border-line bg-canvas p-3 text-[13px] sm:grid-cols-4">
              <div>Total Omzet: <strong>Rp {rupiah(sum.umkm.totalOmzet)}</strong></div>
              <div>Omzet Kena PPh (&gt;500jt): <strong>Rp {rupiah(sum.umkm.omzetKenaPajak)}</strong></div>
              <div>PPh Final 0,5% Terutang: <strong>Rp {rupiah(sum.umkm.pphTerutang)}</strong></div>
              <div>
                Sudah Disetor:
                <input
                  type="number"
                  className="field-input mt-1 text-right"
                  disabled={!editable}
                  value={d1770.omzetUmkmSudahSetor}
                  onChange={(e) => patchOp({ omzetUmkmSudahSetor: +e.target.value })}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'L-5' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Kompensasi Kerugian Fiskal (Rp)</label>
              <input type="number" className="field-input text-right" disabled={!editable} value={d1770.kompensasiKerugian} onChange={(e) => patchOp({ kompensasiKerugian: +e.target.value })} />
            </div>
            <div>
              <label className="field-label">Rencana Angsuran PPh Pasal 25 Tahun Berikutnya / Bulan (Rp)</label>
              <input type="number" className="field-input text-right" disabled={!editable} value={d1770.angsuranPph25Berikutnya} onChange={(e) => patchOp({ angsuranPph25Berikutnya: +e.target.value })} />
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

'use client';

import { useMemo, useState, type ChangeEvent } from 'react';
import { ArrowRightLeft, CheckCircle2, CreditCard, Download, FileText, Receipt, Wallet } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { addAuditEvent } from '@/lib/storage/db';
import { KAP_KJS_OPTIONS } from '@/lib/domain/efaktur';
import { downloadBillingPdf } from '@/lib/domain/billingPdf';
import { downloadUnderOverPaymentPdf } from '@/lib/domain/taxPdf';
import { buildArticleSummary, buildUnifikasiSummary, totalNetPayable } from '@/lib/domain/sptCalc';
import { buildPpn1111Summary } from '@/lib/domain/ppn1111';
import { buildOp1770Summary } from '@/lib/domain/op1770';
import { buildBadan1771Summary } from '@/lib/domain/badan1771';
import type { BillingRecord, PbkRequest, SptDoc } from '@/lib/domain/types';

type PaymentTab = 'MANDIRI' | 'TAGIHAN' | 'AKTIF' | 'RIWAYAT' | 'PBK';

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const rupiah = (n: number) => n.toLocaleString('id-ID');

function randomBillingCode15(): string {
  return String(Math.floor(100_000_000_000_000 + Math.random() * 900_000_000_000_000));
}

function randomNtpn(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
  return Array.from({ length: 16 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function sptPayableAmount(spt: SptDoc, db: ReturnType<typeof useDb>['db']): number {
  if (spt.billing?.nominal) return spt.billing.nominal;
  if (spt.kind === 'PPH_21_26') return totalNetPayable(spt, db.bupots);
  if (spt.kind === 'PPH_UNIFIKASI') return buildUnifikasiSummary(spt, db.bupots).grandTotal;
  if (spt.kind === 'PPN_1111') return Math.max(0, buildPpn1111Summary(spt, db.taxInvoices, db.taxInvoiceReturns).kurangLebihBayar);
  if (spt.kind === 'BADAN_1771') return Math.max(0, buildBadan1771Summary(spt).kurangLebihBayar);
  return Math.max(0, buildOp1770Summary(spt, db.bupots).kurangLebihBayar);
}

function sptDefaultKapKjs(kind: SptDoc['kind']): string {
  if (kind === 'PPH_21_26') return '411121-100';
  if (kind === 'PPN_1111') return '411211-100';
  if (kind === 'OP_1770') return '411125-200';
  if (kind === 'BADAN_1771') return '411126-200';
  return '411124-100';
}

export default function PembayaranPage() {
  const { db, mutate } = useDb();
  const [tab, setTab] = useState<PaymentTab>('MANDIRI');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kapKjs, setKapKjs] = useState('411128-420');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [nominal, setNominal] = useState(0);
  const [uraian, setUraian] = useState('');

  const [pbkSourceId, setPbkSourceId] = useState('');
  const [pbkToKap, setPbkToKap] = useState('411211-100');
  const [pbkToMasa, setPbkToMasa] = useState(`${String(new Date().getMonth() + 1).padStart(2, '0')}-${new Date().getFullYear()}`);
  const [pbkNominal, setPbkNominal] = useState(0);
  const [pbkReason, setPbkReason] = useState('Kesalahan pengisian KAP/KJS atau masa pajak');
  const [pbkFile, setPbkFile] = useState('');

  const session = db.session!;
  const activeEntity = db.entities.find((e) => e.tin === session.impersonatingTin);
  const activeTin = activeEntity?.tin ?? session.personNik;
  const activeName = activeEntity?.name ?? session.personName;
  const activeAddress = activeEntity?.address ?? db.mainAccountProfile?.alamat ?? '-';

  const activeBillings = useMemo(
    () => db.billings.filter((b) => b.entityTin === activeTin && b.status === 'AKTIF').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.billings, activeTin],
  );
  const paidBillings = useMemo(
    () => db.billings.filter((b) => b.entityTin === activeTin && b.status === 'LUNAS').sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt)),
    [db.billings, activeTin],
  );
  const unpaidSpts = useMemo(
    () => db.spts.filter((s) => s.entityTin === activeTin && s.status === 'MENUNGGU_PEMBAYARAN'),
    [db.spts, activeTin],
  );
  const pbks = useMemo(
    () => db.pbks.filter((p) => p.entityTin === activeTin).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.pbks, activeTin],
  );

  function createMandiriBilling() {
    if (nominal <= 0) {
      setError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    setError(null);
    const kapOpt = KAP_KJS_OPTIONS.find((k) => k.code === kapKjs);
    const kodeBilling = randomBillingCode15();
    const masaPajak = `${String(month).padStart(2, '0')}-${year}`;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const desc = uraian.trim() || `${kapOpt?.label ?? kapKjs} Masa ${masaPajak}`;

    const rec: BillingRecord = {
      id: crypto.randomUUID(),
      entityTin: activeTin,
      kodeBilling,
      kapKjs,
      kapKjsLabel: kapOpt?.label ?? kapKjs,
      masaPajak,
      nominal,
      uraian: desc,
      sourceType: 'MANDIRI',
      status: 'AKTIF',
      ntpn: null,
      paidAt: null,
      paidVia: null,
      createdAt,
      expiresAt,
    };

    mutate((d) => {
      d.billings.push(rec);
      addAuditEvent(d, 'Buat Kode Billing Mandiri', `${kodeBilling} (${kapKjs}) Rp ${rupiah(nominal)}`);
    });

    downloadBillingPdf({
      kodeBilling,
      kapKjs,
      masaPajak: masaPajak.replace('-', ''),
      nominal,
      createdAt,
      expiresAt,
      taxpayerTin: activeTin,
      taxpayerName: activeName,
      taxpayerAddress: activeAddress,
      uraian: desc,
    });

    setNotice(`Kode Billing ${kodeBilling} berhasil diterbitkan & PDF diunduh. Masuk ke Daftar Kode Billing Aktif.`);
    setNominal(0);
    setUraian('');
    setTab('AKTIF');
  }

  function payBilling(billingId: string, via: 'BANK_POS' | 'DEPOSIT') {
    const target = db.billings.find((b) => b.id === billingId);
    if (!target) return;
    if (via === 'DEPOSIT' && db.depositBalance < target.nominal) {
      setError(`Saldo Deposit Pajak tidak mencukupi (Saldo: Rp ${rupiah(db.depositBalance)}, Tagihan: Rp ${rupiah(target.nominal)}).`);
      return;
    }
    setError(null);
    const ntpn = randomNtpn();
    const nowIso = new Date().toISOString();
    mutate((d) => {
      const b = d.billings.find((x) => x.id === billingId);
      if (!b) return;
      b.status = 'LUNAS';
      b.ntpn = ntpn;
      b.paidAt = nowIso;
      b.paidVia = via;
      if (via === 'DEPOSIT') {
        d.depositBalance = Math.max(0, d.depositBalance - b.nominal);
      } else if (b.kapKjs === '411111-100') {
        d.depositBalance += b.nominal;
      }
      if (b.sourceId) {
        const spt = d.spts.find((s) => s.id === b.sourceId);
        if (spt && spt.status === 'MENUNGGU_PEMBAYARAN') {
          spt.status = 'DILAPORKAN';
          spt.submittedAt = nowIso;
        }
      }
      addAuditEvent(d, 'Pembayaran Kode Billing', `${b.kodeBilling} LUNAS (NTPN ${ntpn}) via ${via}`);
    });
    setNotice(`Pembayaran berhasil dicatat (NTPN: ${ntpn}). Status billing kini LUNAS dan SPT terkait otomatis Dilaporkan.`);
  }

  function handleSptBillingOrDeposit(spt: SptDoc, mode: 'BILLING' | 'DEPOSIT') {
    const nominalDue = sptPayableAmount(spt, db);
    if (nominalDue <= 0) return;

    if (mode === 'DEPOSIT') {
      if (db.depositBalance < nominalDue) {
        setError(`Saldo Deposit Pajak tidak mencukupi (Saldo: Rp ${rupiah(db.depositBalance)}). Silakan buat Kode Billing.`);
        return;
      }
      const nowIso = new Date().toISOString();
      const ntpn = randomNtpn();
      const kodeBilling = spt.billing?.kodeBilling ?? randomBillingCode15();
      const kap = spt.billing?.kapKjs ?? sptDefaultKapKjs(spt.kind);
      const masa = `${String(spt.taxPeriodMonth).padStart(2, '0')}-${spt.taxPeriodYear}`;
      mutate((d) => {
        d.depositBalance -= nominalDue;
        const s = d.spts.find((x) => x.id === spt.id);
        if (s) {
          s.status = 'DILAPORKAN';
          s.submittedAt = nowIso;
        }
        const existingBill = d.billings.find((b) => b.sourceId === spt.id && b.status === 'AKTIF');
        if (existingBill) {
          existingBill.status = 'LUNAS';
          existingBill.ntpn = ntpn;
          existingBill.paidAt = nowIso;
          existingBill.paidVia = 'DEPOSIT';
        } else {
          d.billings.push({
            id: crypto.randomUUID(),
            entityTin: activeTin,
            kodeBilling,
            kapKjs: kap,
            kapKjsLabel: kap,
            masaPajak: masa,
            nominal: nominalDue,
            uraian: `Pemindahbukuan Deposit Pajak untuk SPT ${spt.kind} ${masa}`,
            sourceType: 'SPT',
            sourceId: spt.id,
            status: 'LUNAS',
            ntpn,
            paidAt: nowIso,
            paidVia: 'DEPOSIT',
            createdAt: nowIso,
            expiresAt: nowIso,
          });
        }
        addAuditEvent(d, 'Bayar SPT via Deposit Pajak', `SPT ${spt.kind} (${masa}) Rp ${rupiah(nominalDue)}`);
      });
      setError(null);
      setNotice(`SPT berhasil dibayar dengan Pemindahbukuan Deposit Pajak (NTPN: ${ntpn}) dan berstatus DILAPORKAN.`);
      return;
    }

    const kodeBilling = spt.billing?.kodeBilling ?? randomBillingCode15();
    const kap = spt.billing?.kapKjs ?? sptDefaultKapKjs(spt.kind);
    const masa = `${String(spt.taxPeriodMonth).padStart(2, '0')}-${spt.taxPeriodYear}`;
    const createdAt = spt.billing?.createdAt ?? new Date().toISOString();
    const expiresAt = spt.billing?.expiresAt ?? new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const uraianSpt = `Pembayaran Tagihan SPT ${spt.kind} Masa ${masa}`;

    mutate((d) => {
      if (!d.billings.some((b) => b.kodeBilling === kodeBilling)) {
        d.billings.push({
          id: crypto.randomUUID(),
          entityTin: activeTin,
          kodeBilling,
          kapKjs: kap,
          kapKjsLabel: kap,
          masaPajak: masa,
          nominal: nominalDue,
          uraian: uraianSpt,
          sourceType: 'TAGIHAN',
          sourceId: spt.id,
          status: 'AKTIF',
          createdAt,
          expiresAt,
        });
      }
    });

    downloadBillingPdf({
      kodeBilling,
      kapKjs: kap,
      masaPajak: masa.replace('-', ''),
      nominal: nominalDue,
      createdAt,
      expiresAt,
      taxpayerTin: activeTin,
      taxpayerName: activeName,
      taxpayerAddress: activeAddress,
      uraian: uraianSpt,
    });
    setTab('AKTIF');
    setNotice(`Kode Billing ${kodeBilling} untuk tagihan SPT telah dibuat & PDF diunduh.`);
  }

  function downloadSptStatusPdf(spt: SptDoc) {
    const masa = `${MONTHS[spt.taxPeriodMonth - 1]} ${spt.taxPeriodYear}`;
    const model = spt.model === 'NORMAL' ? 'Normal' : `Pembetulan ke-${spt.pembetulanKe}`;
    if (spt.kind === 'PPN_1111') {
      const sum = buildPpn1111Summary(spt, db.taxInvoices, db.taxInvoiceReturns);
      downloadUnderOverPaymentPdf({
        sptId: spt.id,
        jenisSpt: 'SPT Masa PPN (Formulir 1111)',
        masaPajak: masa,
        model,
        taxpayerTin: activeTin,
        taxpayerName: activeName,
        taxpayerAddress: activeAddress,
        balance: sum.kurangLebihBayar,
        rincian: [
          { uraian: 'PPN Keluaran Dipungut Sendiri (Netto Retur)', nilai: `Rp ${rupiah(sum.ppnKeluaranNetto)}` },
          { uraian: 'PPN Masukan Dapat Dikreditkan (Netto Retur)', nilai: `Rp ${rupiah(sum.ppnMasukanKreditNetto)}` },
          { uraian: 'Kompensasi Kelebihan PPN Masa Sebelumnya', nilai: `Rp ${rupiah(sum.kompensasiMasaLalu)}` },
        ],
        tindakLanjut: sum.kurangLebihBayar > 0 ? 'Setor via Kode Billing KAP 411211-100' : sum.kurangLebihBayar < 0 ? 'Kompensasi ke Masa Pajak Berikutnya / Restitusi' : 'Nihil',
        kodeBilling: spt.billing?.kodeBilling,
        statusSpt: spt.status,
      });
      return;
    }
    if (spt.kind === 'OP_1770') {
      const sum = buildOp1770Summary(spt, db.bupots);
      downloadUnderOverPaymentPdf({
        sptId: spt.id,
        jenisSpt: 'SPT Tahunan Orang Pribadi (1770)',
        masaPajak: `Tahun Pajak ${spt.taxPeriodYear}`,
        model,
        taxpayerTin: activeTin,
        taxpayerName: activeName,
        taxpayerAddress: activeAddress,
        balance: sum.kurangLebihBayar,
        rincian: [
          { uraian: 'Jumlah Penghasilan Neto', nilai: `Rp ${rupiah(sum.jumlahPenghasilanNeto)}` },
          { uraian: `PTKP (${sum.data.ptkp})`, nilai: `Rp ${rupiah(sum.ptkpNominal)}` },
          { uraian: 'PPh Terutang (Pasal 17 UU HPP)', nilai: `Rp ${rupiah(sum.pphTerutang)}` },
          { uraian: 'Total Kredit Pajak (PPh 21/22/23/25)', nilai: `Rp ${rupiah(sum.totalKreditPajak)}` },
        ],
        tindakLanjut: sum.kurangLebihBayar > 0 ? 'Kurang Bayar PPh Pasal 29 (KAP 411125-200)' : sum.kurangLebihBayar < 0 ? 'Lebih Bayar PPh Pasal 28A (Restitusi/Kompensasi)' : 'Nihil',
        kodeBilling: spt.billing?.kodeBilling,
        statusSpt: spt.status,
      });
      return;
    }
    const a21 = buildArticleSummary(spt, db.bupots, '21');
    const net = spt.kind === 'PPH_UNIFIKASI' ? buildUnifikasiSummary(spt, db.bupots).grandTotal : a21.balance;
    downloadUnderOverPaymentPdf({
      sptId: spt.id,
      jenisSpt: spt.kind === 'PPH_UNIFIKASI' ? 'SPT Masa PPh Unifikasi' : 'SPT Masa PPh Pasal 21/26 (1721)',
      masaPajak: masa,
      model,
      taxpayerTin: activeTin,
      taxpayerName: activeName,
      taxpayerAddress: activeAddress,
      balance: net,
      rincian: [{ uraian: 'Pajak Terutang / Dipotong pada Masa Pajak', nilai: `Rp ${rupiah(Math.max(0, net))}` }],
      tindakLanjut: net > 0 ? 'Lunasi via Kode Billing' : net < 0 ? 'Dikompensasikan ke Masa Pajak Berikutnya' : 'Nihil',
      kodeBilling: spt.billing?.kodeBilling,
      statusSpt: spt.status,
    });
  }

  function submitPbk() {
    const src = paidBillings.find((b) => b.id === pbkSourceId);
    if (!src) {
      setError('Pilih data pembayaran lunas yang akan dipindahbukukan.');
      return;
    }
    if (pbkNominal <= 0 || pbkNominal > src.nominal) {
      setError(`Nominal Pbk harus antara Rp 1 s.d. Rp ${rupiah(src.nominal)}.`);
      return;
    }
    setError(null);
    const nomorPbk = `PBK-${new Date().getFullYear()}-${String(db.pbks.length + 1).padStart(5, '0')}`;
    const req: PbkRequest = {
      id: crypto.randomUUID(),
      entityTin: activeTin,
      sourceBillingId: src.id,
      sourceKodeBilling: src.kodeBilling,
      fromKapKjs: src.kapKjs,
      toKapKjs: pbkToKap,
      toMasaPajak: pbkToMasa,
      nominal: pbkNominal,
      reason: pbkReason.trim() || 'Pemindahbukuan',
      attachmentName: pbkFile || 'surat-permohonan-pbk.pdf',
      status: 'DISETUJUI',
      nomorPbk,
      createdAt: new Date().toISOString(),
    };
    mutate((d) => {
      d.pbks.push(req);
      addAuditEvent(d, 'Permohonan Pemindahbukuan (Pbk)', `${nomorPbk} (${src.kapKjs} -> ${pbkToKap}) Rp ${rupiah(pbkNominal)}`);
    });
    setNotice(`Permohonan Pemindahbukuan ${nomorPbk} berhasil dikirim dan disetujui dalam simulasi.`);
    setPbkNominal(0);
  }

  function onPbkFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) setPbkFile(f.name);
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(230px,22%)_minmax(0,1fr)]">
      <aside className="space-y-1 rounded-card bg-white p-3 shadow-card">
        <p className="px-2 pb-1 text-[13px] font-semibold text-brand-800">Pembayaran</p>
        <div className="mb-2 rounded-md border border-brand-200 bg-brand-50 px-2.5 py-2">
          <p className="text-xxs text-brand-700">Saldo Deposit Pajak</p>
          <p className="font-mono text-sm font-bold text-brand-900">Rp {rupiah(db.depositBalance)}</p>
        </div>
        {[
          { key: 'MANDIRI' as const, label: 'Layanan Mandiri Kode Billing', icon: CreditCard },
          { key: 'TAGIHAN' as const, label: `Tagihan Pajak / SPT (${unpaidSpts.length})`, icon: Receipt },
          { key: 'AKTIF' as const, label: `Daftar Kode Billing Aktif (${activeBillings.length})`, icon: FileText },
          { key: 'RIWAYAT' as const, label: `Riwayat Pembayaran (${paidBillings.length})`, icon: CheckCircle2 },
          { key: 'PBK' as const, label: 'Permohonan Pemindahbukuan', icon: ArrowRightLeft },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[13px] ${
                tab === item.key ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-canvas'
              }`}
            >
              <Icon size={15} className="shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </aside>

      <section className="min-w-0 space-y-4 rounded-card bg-white p-4 shadow-card sm:p-5">
        {notice && (
          <p className="rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-[13px] text-brand-800">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-md bg-bad/10 px-3 py-2 text-[13px] text-bad">
            {error}
          </p>
        )}

        {tab === 'MANDIRI' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-base font-semibold">Layanan Mandiri Kode Billing</h1>
              <p className="text-xs text-ink-muted">
                Buat Kode Billing 15 digit untuk setoran pajak mandiri (termasuk PPh Final UMKM 0,5% atau Deposit Pajak).
              </p>
            </div>

            <div className="rounded-md border border-line bg-canvas p-3">
              <p className="text-xxs font-semibold uppercase text-ink-muted">Verifikasi Identitas Wajib Pajak</p>
              <div className="mt-1 grid gap-2 text-[13px] sm:grid-cols-3">
                <div><span className="text-ink-muted">NPWP/NIK:</span> <span className="font-mono font-semibold">{activeTin}</span></div>
                <div><span className="text-ink-muted">Nama:</span> <span className="font-semibold">{activeName}</span></div>
                <div><span className="text-ink-muted">Alamat:</span> {activeAddress}</div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="field-label">Kode Akun Pajak (KAP) & Kode Jenis Setoran (KJS) *</label>
                <select className="field-input" value={kapKjs} onChange={(e) => setKapKjs(e.target.value)}>
                  {KAP_KJS_OPTIONS.map((k) => (
                    <option key={k.code} value={k.code}>{k.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Masa Pajak *</label>
                <select className="field-input" value={month} onChange={(e) => setMonth(+e.target.value)}>
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>{String(idx + 1).padStart(2, '0')} — {m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Tahun Pajak *</label>
                <input type="number" className="field-input" value={year} onChange={(e) => setYear(+e.target.value)} />
              </div>
              <div>
                <label className="field-label">Mata Uang & Nilai Pembayaran (IDR) *</label>
                <input
                  type="number"
                  className="field-input text-right"
                  placeholder="0"
                  value={nominal || ''}
                  onChange={(e) => setNominal(+e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Keterangan / Uraian</label>
                <input
                  className="field-input"
                  placeholder="Contoh: Setoran PPh Final UMKM Masa Berjalan"
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button className="btn-primary flex items-center gap-1.5" onClick={createMandiriBilling}>
                <Download size={15} /> Buat & Unduh Kode Billing (PDF)
              </button>
            </div>
          </div>
        )}

        {tab === 'TAGIHAN' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base font-semibold">Pembuatan Kode Billing atas Tagihan Pajak</h1>
                <p className="text-xs text-ink-muted">
                  SPT berstatus Menunggu Pembayaran dapat dilunasi memakai <strong>Pemindahbukuan Deposit Pajak</strong> atau dibuatkan <strong>Kode Billing</strong>.
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-md border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs">
                <Wallet size={14} className="text-brand-700" />
                Saldo Deposit: <strong>Rp {rupiah(db.depositBalance)}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Jenis SPT</th>
                    <th>Masa/Tahun</th>
                    <th className="text-right">Tagihan Kurang Bayar</th>
                    <th>Kode Billing</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidSpts.length === 0 && (
                    <tr><td colSpan={5} className="py-8 text-center text-ink-muted">Tidak ada tagihan SPT menunggu pembayaran.</td></tr>
                  )}
                  {unpaidSpts.map((s) => (
                    <tr key={s.id}>
                      <td>{s.kind}</td>
                      <td>{String(s.taxPeriodMonth).padStart(2, '0')}-{s.taxPeriodYear}</td>
                      <td className="text-right font-semibold">Rp {rupiah(sptPayableAmount(s, db))}</td>
                      <td className="font-mono text-xxs">{s.billing?.kodeBilling ?? 'Belum dibuat'}</td>
                      <td className="flex flex-wrap gap-1.5">
                        <button className="btn-primary px-2.5 py-1 text-xxs" onClick={() => handleSptBillingOrDeposit(s, 'DEPOSIT')}>
                          Bayar via Deposit
                        </button>
                        <button className="btn-secondary px-2.5 py-1 text-xxs" onClick={() => handleSptBillingOrDeposit(s, 'BILLING')}>
                          Buat / Unduh Kode Billing
                        </button>
                        <button className="btn-secondary px-2.5 py-1 text-xxs" onClick={() => downloadSptStatusPdf(s)}>
                          PDF Kurang Bayar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'AKTIF' && (
          <div className="space-y-4">
            <h1 className="text-base font-semibold">Daftar Kode Billing Belum Dibayar (Aktif)</h1>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kode Billing</th>
                    <th>KAP-KJS</th>
                    <th>Masa</th>
                    <th>Uraian</th>
                    <th className="text-right">Nominal (Rp)</th>
                    <th>Kedaluwarsa</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {activeBillings.length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-ink-muted">Tidak ada kode billing aktif.</td></tr>
                  )}
                  {activeBillings.map((b) => (
                    <tr key={b.id}>
                      <td className="font-mono text-xxs font-semibold">{b.kodeBilling}</td>
                      <td className="font-mono text-xxs">{b.kapKjs}</td>
                      <td>{b.masaPajak}</td>
                      <td className="max-w-[200px] truncate">{b.uraian}</td>
                      <td className="text-right font-semibold">{rupiah(b.nominal)}</td>
                      <td className="text-xxs">{new Date(b.expiresAt).toLocaleString('id-ID')}</td>
                      <td className="flex flex-wrap gap-1.5">
                        <button className="btn-primary px-2.5 py-1 text-xxs" onClick={() => payBilling(b.id, 'BANK_POS')}>
                          Simulasikan Bayar
                        </button>
                        <button
                          className="btn-secondary px-2.5 py-1 text-xxs"
                          onClick={() =>
                            downloadBillingPdf({
                              kodeBilling: b.kodeBilling,
                              kapKjs: b.kapKjs,
                              masaPajak: b.masaPajak.replace('-', ''),
                              nominal: b.nominal,
                              createdAt: b.createdAt,
                              expiresAt: b.expiresAt,
                              taxpayerTin: activeTin,
                              taxpayerName: activeName,
                              taxpayerAddress: activeAddress,
                              uraian: b.uraian,
                            })
                          }
                        >
                          Unduh PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'RIWAYAT' && (
          <div className="space-y-4">
            <h1 className="text-base font-semibold">Riwayat Pembayaran Pajak (Lunas)</h1>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kode Billing</th>
                    <th>NTPN</th>
                    <th>KAP-KJS</th>
                    <th>Masa</th>
                    <th>Metode</th>
                    <th className="text-right">Nominal (Rp)</th>
                    <th>Tanggal Bayar</th>
                    <th>Bukti</th>
                  </tr>
                </thead>
                <tbody>
                  {paidBillings.length === 0 && (
                    <tr><td colSpan={8} className="py-8 text-center text-ink-muted">Belum ada riwayat pembayaran lunas.</td></tr>
                  )}
                  {paidBillings.map((b) => (
                    <tr key={b.id}>
                      <td className="font-mono text-xxs">{b.kodeBilling}</td>
                      <td className="font-mono text-xxs font-semibold text-good">{b.ntpn ?? '-'}</td>
                      <td className="font-mono text-xxs">{b.kapKjs}</td>
                      <td>{b.masaPajak}</td>
                      <td>{b.paidVia === 'DEPOSIT' ? 'Deposit (Pbk)' : 'Bank/Pos'}</td>
                      <td className="text-right">{rupiah(b.nominal)}</td>
                      <td className="text-xxs">{b.paidAt ? new Date(b.paidAt).toLocaleString('id-ID') : '-'}</td>
                      <td>
                        <button
                          className="text-brand-600 hover:text-brand-800"
                          title="Unduh PDF Bukti Pembayaran"
                          onClick={() =>
                            downloadBillingPdf({
                              kodeBilling: b.kodeBilling,
                              kapKjs: b.kapKjs,
                              masaPajak: b.masaPajak.replace('-', ''),
                              nominal: b.nominal,
                              createdAt: b.createdAt,
                              expiresAt: b.expiresAt,
                              taxpayerTin: activeTin,
                              taxpayerName: activeName,
                              taxpayerAddress: activeAddress,
                              uraian: `[LUNAS NTPN: ${b.ntpn ?? '-'}] ${b.uraian}`,
                              ntpn: b.ntpn,
                              statusPembayaran: 'LUNAS',
                            })
                          }
                        >
                          <Download size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'PBK' && (
          <div className="space-y-4">
            <h1 className="text-base font-semibold">Permohonan Pemindahbukuan (Pbk)</h1>
            <p className="text-xs text-ink-muted">
              Ajukan pemindahbukuan atas setoran pajak yang telah lunas ke KAP-KJS atau Masa Pajak lain (Panduan Coretax hal. 23–24).
            </p>
            <div className="grid gap-3 rounded-md border border-line bg-canvas p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="field-label">Data Pembayaran Asal (NTPN / Kode Billing) *</label>
                <select
                  className="field-input"
                  value={pbkSourceId}
                  onChange={(e) => {
                    setPbkSourceId(e.target.value);
                    const b = paidBillings.find((x) => x.id === e.target.value);
                    if (b) setPbkNominal(b.nominal);
                  }}
                >
                  <option value="">-- Pilih Pembayaran Lunas --</option>
                  {paidBillings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.kodeBilling} (NTPN: {b.ntpn}) — {b.kapKjs} Rp {rupiah(b.nominal)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">KAP-KJS Tujuan *</label>
                <select className="field-input" value={pbkToKap} onChange={(e) => setPbkToKap(e.target.value)}>
                  {KAP_KJS_OPTIONS.map((k) => (
                    <option key={k.code} value={k.code}>{k.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Masa Pajak Tujuan (MM-YYYY) *</label>
                <input className="field-input font-mono" value={pbkToMasa} onChange={(e) => setPbkToMasa(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Jumlah Dipindahbukukan (Rp) *</label>
                <input type="number" className="field-input text-right" value={pbkNominal || ''} onChange={(e) => setPbkNominal(+e.target.value)} />
              </div>
              <div>
                <label className="field-label">Alasan Pemindahbukuan *</label>
                <input className="field-input" value={pbkReason} onChange={(e) => setPbkReason(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="field-label">Dokumen Pendukung Pbk (PDF)</label>
                <input type="file" accept=".pdf,image/*" className="text-xs" onChange={onPbkFile} />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button className="btn-primary" onClick={submitPbk}>Kirim Permohonan Pbk</button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>No. Pbk</th>
                    <th>Billing Asal</th>
                    <th>Dari → Ke KAP-KJS</th>
                    <th>Masa Tujuan</th>
                    <th className="text-right">Nominal (Rp)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pbks.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-ink-muted">Belum ada permohonan pemindahbukuan.</td></tr>
                  )}
                  {pbks.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono text-xxs">{p.nomorPbk}</td>
                      <td className="font-mono text-xxs">{p.sourceKodeBilling}</td>
                      <td className="font-mono text-xxs">{p.fromKapKjs} → {p.toKapKjs}</td>
                      <td>{p.toMasaPajak}</td>
                      <td className="text-right">{rupiah(p.nominal)}</td>
                      <td><span className="rounded bg-good/10 px-2 py-0.5 text-xxs font-semibold text-good">{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

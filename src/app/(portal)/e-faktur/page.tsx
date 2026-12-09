'use client';

import { useMemo, useState } from 'react';
import { CheckSquare, Download, FilePlus2, Hash, Pencil, RefreshCw, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { useDb } from '@/lib/storage/useDb';
import { addAuditEvent, getSigningCredential, nextReturnNumber, nextTaxInvoiceNumber } from '@/lib/storage/db';
import { canDraftInvoice, canSignInvoice, explainDenied } from '@/lib/auth/access';
import { computeInvoiceItem, EFAKTUR_TRANSACTION_CODES, summarizeInvoiceItems } from '@/lib/domain/efaktur';
import { downloadTaxInvoicePdf } from '@/lib/domain/taxPdf';
import { SignDialog } from '@/components/ui/SignDialog';
import { PracticumGuide } from '@/components/ui/PracticumGuide';
import type {
  CertificateProvider,
  TaxInvoiceDoc,
  TaxInvoiceItem,
  TaxInvoiceReturn,
  TaxInvoiceReturnDirection,
} from '@/lib/domain/types';

type EfakturSidebar = 'KELUARAN' | 'MASUKAN' | 'RETUR' | 'NSFP';
type DocFilterTab = 'BELUM_TERBIT' | 'TELAH_TERBIT' | 'TIDAK_VALID';

const rupiah = (n: number) => n.toLocaleString('id-ID');

function invoiceTabOf(status: TaxInvoiceDoc['status']): DocFilterTab {
  if (status === 'APPROVED') return 'TELAH_TERBIT';
  if (status === 'CANCELLED' || status === 'REPLACED') return 'TIDAK_VALID';
  return 'BELUM_TERBIT';
}

export default function EFakturPage() {
  const { db, mutate } = useDb();
  const [section, setSection] = useState<EfakturSidebar>('KELUARAN');
  const [docTab, setDocTab] = useState<DocFilterTab>('BELUM_TERBIT');
  const [returDir, setReturDir] = useState<TaxInvoiceReturnDirection>('RETUR_KELUARAN');
  const [notice, setNotice] = useState<string | null>(null);

  // Form Faktur Keluaran / Masukan
  const [formOpen, setFormOpen] = useState(false);
  const [formDirection, setFormDirection] = useState<'KELUARAN' | 'MASUKAN'>('KELUARAN');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kodeTransaksi, setKodeTransaksi] = useState('04');
  const [tanggalFaktur, setTanggalFaktur] = useState(() => new Date().toISOString().slice(0, 10));
  const [counterpartTin, setCounterpartTin] = useState('');
  const [counterpartName, setCounterpartName] = useState('');
  const [counterpartAddress, setCounterpartAddress] = useState('');
  const [referensi, setReferensi] = useState('');
  const [manualNomorMasukan, setManualNomorMasukan] = useState('');
  const [isLuxuryGood, setIsLuxuryGood] = useState(false);
  const [items, setItems] = useState<TaxInvoiceItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Item draft row
  const [itemJenis, setItemJenis] = useState<'BKP' | 'JKP'>('BKP');
  const [itemKode, setItemKode] = useState('000000');
  const [itemNama, setItemNama] = useState('');
  const [itemSatuan, setItemSatuan] = useState('Unit');
  const [itemHarga, setItemHarga] = useState(0);
  const [itemQty, setItemQty] = useState(1);
  const [itemPotongan, setItemPotongan] = useState(0);

  // Signing & Credit selection
  const [signingInvoiceId, setSigningInvoiceId] = useState<string | null>(null);
  const [selectedMasukan, setSelectedMasukan] = useState<string[]>([]);

  // Form Retur
  const [returOpen, setReturOpen] = useState(false);
  const [returInvoiceId, setReturInvoiceId] = useState('');
  const [returTanggal, setReturTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [returDpp, setReturDpp] = useState(0);
  const [returAlasan, setReturAlasan] = useState('');
  const [returError, setReturError] = useState<string | null>(null);

  const entityTin = db.session?.impersonatingTin ?? null;
  const entity = db.entities.find((e) => e.tin === entityTin);

  const keluaranRows = useMemo(
    () =>
      db.taxInvoices
        .filter((f) => f.entityTin === entityTin && f.direction === 'KELUARAN' && invoiceTabOf(f.status) === docTab)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.taxInvoices, entityTin, docTab],
  );

  const masukanRows = useMemo(
    () =>
      db.taxInvoices
        .filter((f) => f.entityTin === entityTin && f.direction === 'MASUKAN' && f.status === 'APPROVED')
        .sort((a, b) => b.tanggalFaktur.localeCompare(a.tanggalFaktur)),
    [db.taxInvoices, entityTin],
  );

  const returnRows = useMemo(
    () =>
      db.taxInvoiceReturns
        .filter((r) => r.entityTin === entityTin && r.direction === returDir)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.taxInvoiceReturns, entityTin, returDir],
  );

  const eligibleForReturn = useMemo(() => {
    const dir = returDir === 'RETUR_KELUARAN' ? 'KELUARAN' : 'MASUKAN';
    return db.taxInvoices.filter(
      (f) => f.entityTin === entityTin && f.direction === dir && f.status === 'APPROVED' && (dir === 'KELUARAN' || f.credited),
    );
  }, [db.taxInvoices, entityTin, returDir]);

  if (!entityTin || !entity) {
    return (
      <p className="rounded-card bg-white p-5 text-sm shadow-card">
        Pilih Wajib Pajak Badan yang Anda wakili melalui dropdown identitas di kanan atas sebelum membuka menu e-Faktur.
      </p>
    );
  }

  const canDraft = canDraftInvoice(db.roleAssignments, db.session!, db.relatedParties);
  const canSign = canSignInvoice(db.roleAssignments, db.session!, db.relatedParties);
  if (!canDraft && !canSign) {
    return (
      <p className="rounded-card bg-white p-5 text-sm shadow-card">
        {explainDenied('draft', 'TAX_INVOICE')}
      </p>
    );
  }

  function resetInvoiceForm(dir: 'KELUARAN' | 'MASUKAN') {
    setFormDirection(dir);
    setEditingId(null);
    setKodeTransaksi('04');
    setTanggalFaktur(new Date().toISOString().slice(0, 10));
    setCounterpartTin('');
    setCounterpartName('');
    setCounterpartAddress('');
    setReferensi('');
    setManualNomorMasukan('');
    setIsLuxuryGood(false);
    setItems([]);
    setFormError(null);
    setItemNama('');
    setItemHarga(0);
    setItemQty(1);
    setItemPotongan(0);
    setFormOpen(true);
  }

  function openEditInvoice(inv: TaxInvoiceDoc) {
    setFormDirection(inv.direction);
    setEditingId(inv.id);
    setKodeTransaksi(inv.kodeTransaksi);
    setTanggalFaktur(inv.tanggalFaktur);
    setCounterpartTin(inv.counterpartTin);
    setCounterpartName(inv.counterpartName);
    setCounterpartAddress(inv.counterpartAddress);
    setReferensi(inv.referensi);
    setManualNomorMasukan(inv.nomorFaktur ?? '');
    setIsLuxuryGood(inv.isLuxuryGood);
    setItems(inv.items);
    setFormError(null);
    setFormOpen(true);
  }

  function addItemRow() {
    if (!itemNama.trim() || itemHarga <= 0 || itemQty <= 0) {
      setFormError('Nama Barang/Jasa, Harga Satuan, dan Kuantitas wajib diisi lebih dari 0.');
      return;
    }
    const row = computeInvoiceItem({
      id: crypto.randomUUID(),
      jenis: itemJenis,
      kodeBarangJasa: itemKode.trim() || '000000',
      namaBarangJasa: itemNama.trim(),
      satuan: itemSatuan.trim() || 'Unit',
      hargaSatuan: itemHarga,
      jumlah: itemQty,
      potonganHarga: itemPotongan,
      kodeTransaksi,
      isLuxuryGood,
    });
    setItems((prev) => [...prev, row]);
    setItemNama('');
    setItemHarga(0);
    setItemQty(1);
    setItemPotongan(0);
    setFormError(null);
  }

  function recomputeAllItems(nextKode: string, nextLuxury: boolean) {
    setKodeTransaksi(nextKode);
    setIsLuxuryGood(nextLuxury);
    setItems((prev) =>
      prev.map((it) =>
        computeInvoiceItem({
          id: it.id,
          jenis: it.jenis,
          kodeBarangJasa: it.kodeBarangJasa,
          namaBarangJasa: it.namaBarangJasa,
          satuan: it.satuan,
          hargaSatuan: it.hargaSatuan,
          jumlah: it.jumlah,
          potonganHarga: it.potonganHarga,
          kodeTransaksi: nextKode,
          isLuxuryGood: nextLuxury,
        }),
      ),
    );
  }

  function saveInvoice(mode: 'DRAFT' | 'UPLOAD') {
    const cleanTin = counterpartTin.replace(/\D/g, '');
    if (cleanTin.length !== 16) {
      setFormError('NPWP/NIK lawan transaksi harus 16 digit.');
      return;
    }
    if (!counterpartName.trim()) {
      setFormError('Nama lawan transaksi wajib diisi.');
      return;
    }
    if (items.length === 0) {
      setFormError('Tambahkan minimal 1 transaksi barang/jasa (Add Transaction).');
      return;
    }
    if (formDirection === 'MASUKAN' && !manualNomorMasukan.trim()) {
      setFormError('Nomor Seri Faktur Pajak Masukan wajib diisi.');
      return;
    }

    const dt = new Date(tanggalFaktur);
    const month = dt.getMonth() + 1;
    const year = dt.getFullYear();
    const totals = summarizeInvoiceItems(items);
    const id = editingId ?? crypto.randomUUID();

    mutate((d) => {
      const existing = d.taxInvoices.find((x) => x.id === id);
      const base: TaxInvoiceDoc = {
        id,
        entityTin: entity!.tin,
        direction: formDirection,
        status: formDirection === 'MASUKAN' ? 'APPROVED' : mode === 'UPLOAD' ? 'SUBMITTED' : 'DRAFT',
        kodeTransaksi,
        statusKode: existing?.statusKode ?? '0',
        nomorFaktur: formDirection === 'MASUKAN' ? manualNomorMasukan.trim() : existing?.nomorFaktur ?? null,
        tanggalFaktur,
        taxPeriodMonth: month,
        taxPeriodYear: year,
        counterpartTin: cleanTin,
        counterpartName: counterpartName.trim(),
        counterpartAddress: counterpartAddress.trim() || '-',
        referensi: referensi.trim(),
        isLuxuryGood,
        items,
        ...totals,
        credited: existing?.credited ?? false,
        creditedAt: existing?.creditedAt ?? null,
        creditedPeriodMonth: existing?.creditedPeriodMonth ?? null,
        creditedPeriodYear: existing?.creditedPeriodYear ?? null,
        replacedInvoiceId: existing?.replacedInvoiceId ?? null,
        createdByNik: d.session!.personNik,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        approvedAt: formDirection === 'MASUKAN' ? new Date().toISOString() : existing?.approvedAt ?? null,
        cancelledAt: null,
        signature: existing?.signature ?? null,
      };
      if (existing) {
        Object.assign(existing, base);
      } else {
        d.taxInvoices.push(base);
      }
      addAuditEvent(
        d,
        formDirection === 'MASUKAN' ? 'Rekam Faktur Masukan' : mode === 'UPLOAD' ? 'Upload Draft Faktur Keluaran' : 'Simpan Draft Faktur Keluaran',
        `${counterpartName.trim()} (PPN Rp ${rupiah(totals.totalPpn)})`,
      );
    });

    setFormOpen(false);
    if (formDirection === 'KELUARAN' && mode === 'UPLOAD') {
      setDocTab('BELUM_TERBIT');
      setSigningInvoiceId(id);
    } else {
      setNotice(
        formDirection === 'MASUKAN'
          ? 'Faktur Pajak Masukan berhasil direkam ke daftar Pajak Masukan.'
          : 'Konsep Faktur Pajak Keluaran tersimpan di tab Belum Terbit.',
      );
    }
  }

  function signAndApproveInvoice(password: string, provider: CertificateProvider) {
    if (!signingInvoiceId || !password) return;
    let approvedNumber = '';
    mutate((d) => {
      const inv = d.taxInvoices.find((x) => x.id === signingInvoiceId);
      if (!inv) return;
      if (!inv.nomorFaktur) {
        inv.nomorFaktur = nextTaxInvoiceNumber(d, inv.entityTin, inv.kodeTransaksi, inv.statusKode, inv.taxPeriodYear);
      }
      approvedNumber = inv.nomorFaktur;
      inv.status = 'APPROVED';
      inv.approvedAt = new Date().toISOString();
      inv.signature = { provider, signerNik: d.session!.personNik, signedAt: new Date().toISOString() };
      if (inv.replacedInvoiceId) {
        const old = d.taxInvoices.find((x) => x.id === inv.replacedInvoiceId);
        if (old) old.status = 'REPLACED';
      }
      addAuditEvent(d, 'Terbitkan e-Faktur Keluaran', `${inv.nomorFaktur} — ${inv.counterpartName}`);
    });
    setSigningInvoiceId(null);
    setDocTab('TELAH_TERBIT');
    setNotice(`Faktur Pajak Keluaran disetujui (APPROVED) dengan Nomor Seri ${approvedNumber}.`);
  }

  function createReplacementInvoice(orig: TaxInvoiceDoc) {
    const newId = crypto.randomUUID();
    const baseSerial = orig.nomorFaktur
      ? `${orig.kodeTransaksi}1${orig.nomorFaktur.slice(3)}`
      : null;
    mutate((d) => {
      d.taxInvoices.push({
        ...structuredClone(orig),
        id: newId,
        status: 'DRAFT',
        statusKode: '1',
        nomorFaktur: baseSerial,
        replacedInvoiceId: orig.id,
        createdAt: new Date().toISOString(),
        approvedAt: null,
        signature: null,
      });
      addAuditEvent(d, 'Buat Faktur Pengganti', `Pengganti untuk ${orig.nomorFaktur}`);
    });
    setDocTab('BELUM_TERBIT');
    setNotice(`Draft Faktur Pengganti untuk ${orig.nomorFaktur} dibuat di tab Belum Terbit. Silakan edit dan Upload/Tanda Tangani.`);
  }

  function cancelInvoice(inv: TaxInvoiceDoc) {
    mutate((d) => {
      const target = d.taxInvoices.find((x) => x.id === inv.id);
      if (!target) return;
      target.status = 'CANCELLED';
      target.cancelledAt = new Date().toISOString();
      addAuditEvent(d, 'Batalkan e-Faktur', `${inv.nomorFaktur ?? inv.id}`);
    });
    setNotice(`Faktur ${inv.nomorFaktur ?? inv.id} dibatalkan dan dipindah ke Tidak Valid.`);
  }

  function deleteDraftInvoice(id: string) {
    mutate((d) => {
      d.taxInvoices = d.taxInvoices.filter((x) => x.id !== id);
    });
    setNotice('Konsep Faktur Pajak dihapus.');
  }

  function creditSelectedMasukan(ids: string[], credit: boolean) {
    if (ids.length === 0) return;
    mutate((d) => {
      const nowIso = new Date().toISOString();
      for (const inv of d.taxInvoices) {
        if (ids.includes(inv.id) && inv.direction === 'MASUKAN') {
          inv.credited = credit;
          inv.creditedAt = credit ? nowIso : null;
          inv.creditedPeriodMonth = credit ? inv.taxPeriodMonth : null;
          inv.creditedPeriodYear = credit ? inv.taxPeriodYear : null;
        }
      }
      addAuditEvent(d, credit ? 'Credit Invoices (Pajak Masukan)' : 'Batalkan Kredit Pajak Masukan', `${ids.length} faktur`);
    });
    setSelectedMasukan([]);
    setNotice(
      credit
        ? `${ids.length} Faktur Pajak Masukan berhasil dikreditkan (status: Credited) dan otomatis masuk ke SPT Masa PPN 1111.`
        : `${ids.length} Faktur Pajak Masukan dibatalkan pengkreditannya.`,
    );
  }

  function openReturnModal() {
    const first = eligibleForReturn[0];
    setReturInvoiceId(first?.id ?? '');
    setReturDpp(first?.totalDpp ?? 0);
    setReturTanggal(new Date().toISOString().slice(0, 10));
    setReturAlasan('Barang dikembalikan karena tidak sesuai pesanan');
    setReturError(null);
    setReturOpen(true);
  }

  function submitReturn() {
    const inv = eligibleForReturn.find((f) => f.id === returInvoiceId);
    if (!inv) {
      setReturError('Pilih Faktur Pajak asal yang valid.');
      return;
    }
    if (returDpp <= 0 || returDpp > inv.totalDpp) {
      setReturError(`DPP Retur harus antara Rp 1 sampai Rp ${rupiah(inv.totalDpp)}.`);
      return;
    }
    if (!returAlasan.trim()) {
      setReturError('Alasan retur wajib diisi.');
      return;
    }
    const ratio = returDpp / Math.max(1, inv.totalDpp);
    const ppnRetur = Math.round(inv.totalPpn * ratio);
    const ppnbmRetur = Math.round(inv.totalPpnbm * ratio);
    const dt = new Date(returTanggal);

    mutate((d) => {
      const nomorRetur = nextReturnNumber(d, entity!.tin, dt.getFullYear());
      const ret: TaxInvoiceReturn = {
        id: crypto.randomUUID(),
        entityTin: entity!.tin,
        direction: returDir,
        invoiceId: inv.id,
        nomorFakturAsal: inv.nomorFaktur ?? '-',
        nomorRetur,
        tanggalRetur: returTanggal,
        taxPeriodMonth: dt.getMonth() + 1,
        taxPeriodYear: dt.getFullYear(),
        counterpartTin: inv.counterpartTin,
        counterpartName: inv.counterpartName,
        alasanRetur: returAlasan.trim(),
        dppRetur: returDpp,
        ppnRetur,
        ppnbmRetur,
        status: 'APPROVED',
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
      };
      d.taxInvoiceReturns.push(ret);
      addAuditEvent(d, `Terbitkan ${returDir === 'RETUR_KELUARAN' ? 'Retur Keluaran' : 'Retur Masukan'}`, `${nomorRetur} (PPN Rp ${rupiah(ppnRetur)})`);
    });
    setReturOpen(false);
    setNotice('Nota Retur berhasil diterbitkan dan otomatis memperhitungkan pengurangan PPN di SPT Masa PPN 1111.');
  }

  function downloadInvPdf(inv: TaxInvoiceDoc) {
    const isOut = inv.direction === 'KELUARAN';
    downloadTaxInvoicePdf({
      kind: 'FAKTUR',
      directionLabel: isOut ? 'Faktur Pajak Keluaran' : `Faktur Pajak Masukan (${inv.credited ? 'Credited' : 'Belum Dikreditkan'})`,
      nomorDokumen: inv.nomorFaktur ?? 'DRAFT',
      tanggal: inv.tanggalFaktur,
      kodeTransaksi: inv.kodeTransaksi,
      sellerTin: isOut ? entity!.tin : inv.counterpartTin,
      sellerName: isOut ? entity!.name : inv.counterpartName,
      sellerAddress: isOut ? entity!.address : inv.counterpartAddress,
      buyerTin: isOut ? inv.counterpartTin : entity!.tin,
      buyerName: isOut ? inv.counterpartName : entity!.name,
      buyerAddress: isOut ? inv.counterpartAddress : entity!.address,
      items: inv.items.map((it) => ({ nama: it.namaBarangJasa, dpp: it.dpp, ppn: it.ppn, ppnbm: it.ppnbm })),
      totalDpp: inv.totalDpp,
      totalPpn: inv.totalPpn,
      totalPpnbm: inv.totalPpnbm,
      status: inv.status,
    });
  }

  function downloadRetPdf(ret: TaxInvoiceReturn) {
    const isOut = ret.direction === 'RETUR_KELUARAN';
    downloadTaxInvoicePdf({
      kind: 'RETUR',
      directionLabel: isOut ? 'Retur Faktur Pajak Keluaran' : 'Retur Faktur Pajak Masukan',
      nomorDokumen: ret.nomorRetur,
      tanggal: ret.tanggalRetur,
      sellerTin: isOut ? entity!.tin : ret.counterpartTin,
      sellerName: isOut ? entity!.name : ret.counterpartName,
      sellerAddress: isOut ? entity!.address : '-',
      buyerTin: isOut ? ret.counterpartTin : entity!.tin,
      buyerName: isOut ? ret.counterpartName : entity!.name,
      buyerAddress: isOut ? '-' : entity!.address,
      items: [{ nama: `Retur atas Faktur ${ret.nomorFakturAsal}`, dpp: ret.dppRetur, ppn: ret.ppnRetur, ppnbm: ret.ppnbmRetur }],
      totalDpp: ret.dppRetur,
      totalPpn: ret.ppnRetur,
      totalPpnbm: ret.ppnbmRetur,
      alasanRetur: ret.alasanRetur,
      nomorFakturAsal: ret.nomorFakturAsal,
      status: ret.status,
    });
  }

  const formSummary = summarizeInvoiceItems(items);
  const yearNow = new Date().getFullYear();
  const nextSerialPreview = `0400${String(yearNow).slice(-2)}${String((db.counters[`efaktur:${entity.tin}:${yearNow}`] ?? 0) + 1).padStart(11, '0')}`;

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(220px,20%)_minmax(0,1fr)]">
      <aside className="rounded-card bg-white p-3 shadow-card">
        <p className="px-2 pb-2 text-[13px] font-semibold text-brand-800">e-Faktur</p>
        {[
          { key: 'KELUARAN' as const, label: 'Pajak Keluaran' },
          { key: 'MASUKAN' as const, label: 'Pajak Masukan' },
          { key: 'RETUR' as const, label: 'Retur Faktur Pajak' },
          { key: 'NSFP' as const, label: 'Nomor Seri Faktur (NSFP)' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setSection(item.key)}
            className={`block w-full rounded px-2 py-2 text-left text-[13px] ${
              section === item.key ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-canvas'
            }`}
          >
            {item.label}
          </button>
        ))}
      </aside>

      <section className="min-w-0 space-y-4 rounded-card bg-white p-4 shadow-card">
        <PracticumGuide moduleId="modul-5" />
        {notice && (
          <p className="rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-[13px] text-brand-800">
            {notice}
          </p>
        )}

        {section === 'KELUARAN' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h1 className="font-semibold">Faktur Pajak Keluaran</h1>
                <p className="text-xs text-ink-muted">
                  Buat Faktur Keluaran (kode 01–10), Upload & Tanda Tangan Digital, Penggantian, dan Pembatalan.
                </p>
              </div>
              {canDraft && (
                <button className="btn-primary ml-auto flex items-center gap-1.5" onClick={() => resetInvoiceForm('KELUARAN')}>
                  <FilePlus2 size={15} /> Buat Pajak Keluaran
                </button>
              )}
            </div>

            <div className="flex gap-1 border-b border-line text-[13px]">
              {(
                [
                  ['BELUM_TERBIT', 'Belum Terbit (Draft/Upload)'],
                  ['TELAH_TERBIT', 'Telah Terbit (Approved)'],
                  ['TIDAK_VALID', 'Tidak Valid (Batal/Diganti)'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setDocTab(k)}
                  className={`-mb-px border-b-2 px-3 py-2 ${
                    docTab === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-ink-muted'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>NPWP Pembeli</th>
                    <th>Nama Pembeli</th>
                    <th>Kode</th>
                    <th>Nomor Seri Faktur</th>
                    <th>Tanggal</th>
                    <th className="text-right">DPP (Rp)</th>
                    <th className="text-right">PPN (Rp)</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {keluaranRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-ink-muted">Tidak ada data Faktur Pajak Keluaran.</td>
                    </tr>
                  )}
                  {keluaranRows.map((inv) => (
                    <tr key={inv.id}>
                      <td className="font-mono text-xxs">{inv.counterpartTin}</td>
                      <td>{inv.counterpartName}</td>
                      <td className="font-mono">{inv.kodeTransaksi}</td>
                      <td className="font-mono text-xxs">{inv.nomorFaktur ?? '(Menunggu Approval)'}</td>
                      <td>{inv.tanggalFaktur}</td>
                      <td className="text-right">{rupiah(inv.totalDpp)}</td>
                      <td className="text-right">{rupiah(inv.totalPpn)}</td>
                      <td>
                        <span className={`rounded px-1.5 py-0.5 text-xxs font-medium ${
                          inv.status === 'APPROVED' ? 'bg-good/10 text-good' : inv.status === 'CANCELLED' || inv.status === 'REPLACED' ? 'bg-bad/10 text-bad' : 'bg-brand-50 text-brand-700'
                        }`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="flex flex-wrap gap-1.5">
                        {docTab === 'BELUM_TERBIT' && canDraft && (
                          <>
                            <button title="Ubah" className="text-brand-600 hover:text-brand-800" onClick={() => openEditInvoice(inv)}>
                              <Pencil size={15} />
                            </button>
                            {canSign && (
                              <button
                                className="rounded bg-brand-600 px-2 py-0.5 text-xxs text-white hover:bg-brand-700"
                                onClick={() => setSigningInvoiceId(inv.id)}
                              >
                                Upload & TTD
                              </button>
                            )}
                            <button title="Hapus" className="text-bad hover:text-red-800" onClick={() => deleteDraftInvoice(inv.id)}>
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                        {docTab === 'TELAH_TERBIT' && (
                          <>
                            <button title="Unduh PDF Faktur" className="text-brand-600 hover:text-brand-800" onClick={() => downloadInvPdf(inv)}>
                              <Download size={15} />
                            </button>
                            {canDraft && (
                              <button title="Buat Faktur Pengganti" className="text-warn hover:opacity-80" onClick={() => createReplacementInvoice(inv)}>
                                <RefreshCw size={15} />
                              </button>
                            )}
                            {canSign && (
                              <button title="Batalkan Faktur" className="text-bad hover:text-red-800" onClick={() => cancelInvoice(inv)}>
                                <XCircle size={15} />
                              </button>
                            )}
                          </>
                        )}
                        {docTab === 'TIDAK_VALID' && (
                          <button title="Unduh PDF" className="text-brand-600 hover:text-brand-800" onClick={() => downloadInvPdf(inv)}>
                            <Download size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {section === 'MASUKAN' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h1 className="font-semibold">Faktur Pajak Masukan</h1>
                <p className="text-xs text-ink-muted">
                  Daftar Pajak Masukan terprepopulasi dari lawan transaksi PKP. Centang faktur lalu klik <strong>Credit Invoices</strong> untuk mengkreditkan ke SPT Masa PPN.
                </p>
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                {canSign && selectedMasukan.length > 0 && (
                  <>
                    <button className="btn-primary flex items-center gap-1.5" onClick={() => creditSelectedMasukan(selectedMasukan, true)}>
                      <CheckSquare size={15} /> Credit Invoices ({selectedMasukan.length})
                    </button>
                    <button className="btn-secondary" onClick={() => creditSelectedMasukan(selectedMasukan, false)}>
                      Batal Kredit
                    </button>
                  </>
                )}
                {canDraft && (
                  <button className="btn-secondary flex items-center gap-1.5" onClick={() => resetInvoiceForm('MASUKAN')}>
                    <FilePlus2 size={15} /> Rekam Pajak Masukan
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-8">
                      <input
                        type="checkbox"
                        checked={masukanRows.length > 0 && selectedMasukan.length === masukanRows.length}
                        onChange={(e) => setSelectedMasukan(e.target.checked ? masukanRows.map((m) => m.id) : [])}
                      />
                    </th>
                    <th>NPWP Penjual</th>
                    <th>Nama Penjual</th>
                    <th>Nomor Faktur Pajak</th>
                    <th>Tanggal</th>
                    <th className="text-right">DPP (Rp)</th>
                    <th className="text-right">PPN (Rp)</th>
                    <th>Status Pengkreditan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {masukanRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-ink-muted">Belum ada Pajak Masukan.</td>
                    </tr>
                  )}
                  {masukanRows.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedMasukan.includes(inv.id)}
                          onChange={(e) =>
                            setSelectedMasukan((prev) =>
                              e.target.checked ? [...prev, inv.id] : prev.filter((x) => x !== inv.id),
                            )
                          }
                        />
                      </td>
                      <td className="font-mono text-xxs">{inv.counterpartTin}</td>
                      <td>{inv.counterpartName}</td>
                      <td className="font-mono text-xxs">{inv.nomorFaktur}</td>
                      <td>{inv.tanggalFaktur}</td>
                      <td className="text-right">{rupiah(inv.totalDpp)}</td>
                      <td className="text-right">{rupiah(inv.totalPpn)}</td>
                      <td>
                        <span className={`rounded px-2 py-0.5 text-xxs font-semibold ${
                          inv.credited ? 'bg-good/10 text-good' : 'bg-canvas text-ink-muted'
                        }`}>
                          {inv.credited ? 'Credited (Dikreditkan)' : 'Belum Dikreditkan'}
                        </span>
                      </td>
                      <td className="flex gap-2">
                        <button
                          className="text-xs text-brand-600 hover:underline"
                          onClick={() => creditSelectedMasukan([inv.id], !inv.credited)}
                        >
                          {inv.credited ? 'Batal Kredit' : 'Credit Invoice'}
                        </button>
                        <button title="Unduh PDF" className="text-brand-600 hover:text-brand-800" onClick={() => downloadInvPdf(inv)}>
                          <Download size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {section === 'RETUR' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h1 className="font-semibold">Retur Faktur Pajak</h1>
                <p className="text-xs text-ink-muted">
                  Nota Retur mengurangi Pajak Keluaran (Retur Keluaran) atau Pajak Masukan yang dikreditkan (Retur Masukan) pada masa terjadinya retur.
                </p>
              </div>
              {canDraft && (
                <button className="btn-primary ml-auto flex items-center gap-1.5" onClick={openReturnModal}>
                  <RotateCcw size={15} /> Buat Nota Retur
                </button>
              )}
            </div>

            <div className="flex gap-1 border-b border-line text-[13px]">
              {(
                [
                  ['RETUR_KELUARAN', 'Retur Pajak Keluaran'],
                  ['RETUR_MASUKAN', 'Retur Pajak Masukan'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setReturDir(k)}
                  className={`-mb-px border-b-2 px-3 py-2 ${
                    returDir === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-ink-muted'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nomor Retur</th>
                    <th>Nomor Faktur Asal</th>
                    <th>Lawan Transaksi</th>
                    <th>Tanggal Retur</th>
                    <th>Alasan</th>
                    <th className="text-right">DPP Retur (Rp)</th>
                    <th className="text-right">PPN Retur (Rp)</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {returnRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-ink-muted">Belum ada Nota Retur pada tab ini.</td>
                    </tr>
                  )}
                  {returnRows.map((r) => (
                    <tr key={r.id}>
                      <td className="font-mono text-xxs">{r.nomorRetur}</td>
                      <td className="font-mono text-xxs">{r.nomorFakturAsal}</td>
                      <td>{r.counterpartName}</td>
                      <td>{r.tanggalRetur}</td>
                      <td>{r.alasanRetur}</td>
                      <td className="text-right">{rupiah(r.dppRetur)}</td>
                      <td className="text-right">{rupiah(r.ppnRetur)}</td>
                      <td>
                        <button title="Unduh PDF Nota Retur" className="text-brand-600 hover:text-brand-800" onClick={() => downloadRetPdf(r)}>
                          <Download size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {section === 'NSFP' && (
          <>
            <div className="flex items-center gap-2">
              <Hash size={18} className="text-brand-600" />
              <h1 className="font-semibold">Pengelolaan Nomor Seri Faktur Pajak (Coretax)</h1>
            </div>
            <p className="text-[13px] text-ink-muted">
              Di Coretax DJP, penomoran seri faktur (17 digit) diterbitkan otomatis secara berurutan oleh sistem saat Faktur Keluaran disetujui (<em>Approved</em>), menggantikan permintaan NSFP manual di e-Nofa lama.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="text-xxs text-ink-muted">Faktur Keluaran Terbit</p>
                <p className="mt-1 text-xl font-bold text-ink">
                  {db.taxInvoices.filter((f) => f.entityTin === entity.tin && f.direction === 'KELUARAN' && f.nomorFaktur).length}
                </p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3 sm:col-span-2">
                <p className="text-xxs text-ink-muted">Pratinjau Nomor Seri Berikutnya (Kode 04 Normal)</p>
                <p className="mt-1 font-mono text-lg font-semibold text-brand-700">{nextSerialPreview}</p>
              </div>
            </div>
          </>
        )}
      </section>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-900/40 p-4">
          <div className="w-full max-w-4xl rounded-card bg-white p-5 shadow-card">
            <h2 className="text-base font-semibold">
              {formDirection === 'KELUARAN' ? 'Buat Faktur Pajak Keluaran' : 'Rekam Faktur Pajak Masukan'}
            </h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Kode Transaksi *</label>
                <select
                  className="field-input"
                  value={kodeTransaksi}
                  onChange={(e) => recomputeAllItems(e.target.value, isLuxuryGood)}
                >
                  {EFAKTUR_TRANSACTION_CODES.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Tanggal Faktur Pajak *</label>
                <input type="date" className="field-input" value={tanggalFaktur} onChange={(e) => setTanggalFaktur(e.target.value)} />
              </div>

              {formDirection === 'MASUKAN' && (
                <div className="sm:col-span-2">
                  <label className="field-label">Nomor Seri Faktur Pajak (17 digit) *</label>
                  <input
                    className="field-input font-mono"
                    placeholder="Contoh: 04002600000001025"
                    value={manualNomorMasukan}
                    onChange={(e) => setManualNomorMasukan(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="field-label">NPWP/NIK Lawan Transaksi (16 digit) *</label>
                <input
                  className="field-input font-mono"
                  maxLength={16}
                  placeholder="0123456789012000"
                  value={counterpartTin}
                  onChange={(e) => setCounterpartTin(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Nama Lawan Transaksi *</label>
                <input
                  className="field-input"
                  placeholder="PT MITRA SEJAHTERA"
                  value={counterpartName}
                  onChange={(e) => setCounterpartName(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Alamat Lawan Transaksi</label>
                <input className="field-input" value={counterpartAddress} onChange={(e) => setCounterpartAddress(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Referensi / No. Invoice Komersial</label>
                <input className="field-input" placeholder="INV-2026-001" value={referensi} onChange={(e) => setReferensi(e.target.value)} />
              </div>
            </div>

            <label className="mt-3 flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={isLuxuryGood}
                onChange={(e) => recomputeAllItems(kodeTransaksi, e.target.checked)}
              />
              Penyerahan Barang Kena Pajak Mewah (tarif 12% penuh tanpa DPP Nilai Lain 11/12)
            </label>

            <div className="mt-4 rounded-md border border-line bg-canvas p-3">
              <p className="text-[13px] font-semibold">Tambah Transaksi (Add Transaction)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-6">
                <select className="field-input" value={itemJenis} onChange={(e) => setItemJenis(e.target.value as 'BKP' | 'JKP')}>
                  <option value="BKP">BKP</option>
                  <option value="JKP">JKP</option>
                </select>
                <input className="field-input font-mono" placeholder="Kode HS/Jasa" value={itemKode} onChange={(e) => setItemKode(e.target.value)} />
                <input className="field-input sm:col-span-2" placeholder="Nama Barang / Jasa *" value={itemNama} onChange={(e) => setItemNama(e.target.value)} />
                <input className="field-input" placeholder="Satuan" value={itemSatuan} onChange={(e) => setItemSatuan(e.target.value)} />
                <input type="number" className="field-input text-right" placeholder="Qty" value={itemQty} onChange={(e) => setItemQty(+e.target.value)} />
                <input type="number" className="field-input text-right sm:col-span-2" placeholder="Harga Satuan (Rp)" value={itemHarga || ''} onChange={(e) => setItemHarga(+e.target.value)} />
                <input type="number" className="field-input text-right sm:col-span-2" placeholder="Potongan Harga (Rp)" value={itemPotongan || ''} onChange={(e) => setItemPotongan(+e.target.value)} />
                <button type="button" className="btn-secondary sm:col-span-2" onClick={addItemRow}>
                  + Tambah Barang/Jasa
                </button>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="data-table bg-white">
                  <thead>
                    <tr>
                      <th>Barang/Jasa</th>
                      <th className="text-right">Qty × Harga</th>
                      <th className="text-right">DPP (Rp)</th>
                      <th className="text-right">DPP Nilai Lain (Rp)</th>
                      <th className="text-right">PPN (Rp)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 && (
                      <tr><td colSpan={6} className="py-4 text-center text-ink-muted">Belum ada item transaksi.</td></tr>
                    )}
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td>[{it.jenis}] {it.namaBarangJasa}</td>
                        <td className="text-right">{it.jumlah} × {rupiah(it.hargaSatuan)}</td>
                        <td className="text-right">{rupiah(it.dpp)}</td>
                        <td className="text-right">{rupiah(it.dppNilaiLain)}</td>
                        <td className="text-right">{rupiah(it.ppn)}</td>
                        <td>
                          <button className="text-bad hover:underline" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}>
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-2 flex flex-wrap justify-end gap-4 text-[13px] font-semibold">
                <span>Total DPP: Rp {rupiah(formSummary.totalDpp)}</span>
                <span>DPP Nilai Lain: Rp {rupiah(formSummary.totalDppNilaiLain)}</span>
                <span className="text-brand-700">Total PPN: Rp {rupiah(formSummary.totalPpn)}</span>
              </div>
            </div>

            {formError && <p role="alert" className="mt-3 text-sm text-bad">{formError}</p>}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button className="btn-secondary" onClick={() => setFormOpen(false)}>Batal</button>
              {formDirection === 'KELUARAN' ? (
                <>
                  <button className="btn-secondary" onClick={() => saveInvoice('DRAFT')}>Simpan Konsep</button>
                  <button className="btn-primary" onClick={() => saveInvoice('UPLOAD')}>Upload Faktur</button>
                </>
              ) : (
                <button className="btn-primary" onClick={() => saveInvoice('UPLOAD')}>Simpan Pajak Masukan</button>
              )}
            </div>
          </div>
        </div>
      )}

      {returOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/40 p-4">
          <div className="w-full max-w-lg rounded-card bg-white p-5 shadow-card">
            <h2 className="font-semibold">
              {returDir === 'RETUR_KELUARAN' ? 'Buat Nota Retur Pajak Keluaran' : 'Buat Nota Retur Pajak Masukan'}
            </h2>
            <div className="mt-3 space-y-3">
              <div>
                <label className="field-label">Faktur Pajak Asal *</label>
                <select
                  className="field-input"
                  value={returInvoiceId}
                  onChange={(e) => {
                    setReturInvoiceId(e.target.value);
                    const inv = eligibleForReturn.find((f) => f.id === e.target.value);
                    if (inv) setReturDpp(inv.totalDpp);
                  }}
                >
                  {eligibleForReturn.length === 0 && <option value="">Tidak ada faktur valid untuk diretur</option>}
                  {eligibleForReturn.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nomorFaktur} — {f.counterpartName} (DPP Rp {rupiah(f.totalDpp)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Tanggal Retur *</label>
                <input type="date" className="field-input" value={returTanggal} onChange={(e) => setReturTanggal(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Nilai DPP yang Diretur (Rp) *</label>
                <input type="number" className="field-input text-right" value={returDpp} onChange={(e) => setReturDpp(+e.target.value)} />
              </div>
              <div>
                <label className="field-label">Alasan Retur *</label>
                <input className="field-input" value={returAlasan} onChange={(e) => setReturAlasan(e.target.value)} />
              </div>
              {returError && <p className="text-sm text-bad">{returError}</p>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setReturOpen(false)}>Batal</button>
              <button className="btn-primary" onClick={submitReturn} disabled={eligibleForReturn.length === 0}>
                Terbitkan Nota Retur
              </button>
            </div>
          </div>
        </div>
      )}

      {signingInvoiceId && (
        <SignDialog
          signerNik={db.session!.personNik}
          credential={getSigningCredential(db, db.session?.personNik)}
          requireSave={true}
          onCancel={() => setSigningInvoiceId(null)}
          onConfirm={signAndApproveInvoice}
        />
      )}
    </div>
  );
}

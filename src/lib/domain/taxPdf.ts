import QRCode from 'qrcode';
import { base64ToUint8Array, buildPdf, formatDate, terbilang, UNY_LOGO_BASE64 } from './billingPdf';

function pdfText(f: string, size: number, x: number, y: number, str: string): string {
  const safe = String(str)
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/[\\()]/g, '\\$&');
  return `BT /${f} ${size} Tf ${x} ${y} Td (${safe}) Tj ET\n`;
}

function pdfRect(x: number, y: number, w: number, h: number, op = 'S'): string {
  return `${x} ${y} ${w} ${h} re ${op}\n`;
}

function pdfLine(x1: number, y1: number, x2: number, y2: number): string {
  return `${x1} ${y1} m ${x2} ${y2} l S\n`;
}

function drawQr(content: string, qrX: number, qrY: number, qrSize: number): string {
  let s = '';
  try {
    const qr = QRCode.create(content, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const mod = qrSize / n;
    s += '1 1 1 rg\n' + pdfRect(qrX, qrY, qrSize, qrSize, 'f');
    s += '0 0 0 RG\n0.5 w\n' + pdfRect(qrX, qrY, qrSize, qrSize, 'S');
    s += '0 0 0 rg\n';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c)) {
          s += pdfRect(qrX + c * mod, qrY + (n - 1 - r) * mod, mod + 0.1, mod + 0.1, 'f');
        }
      }
    }
  } catch {
    s += '0 0 0 RG\n1 w\n' + pdfRect(qrX, qrY, qrSize, qrSize, 'S');
  }
  return s;
}

function finalizeSinglePagePdf(streamText: string): Uint8Array {
  const enc = new TextEncoder();
  const streamBuf = enc.encode(streamText);
  const jpgBytes = base64ToUint8Array(UNY_LOGO_BASE64);

  const imgHeader = enc.encode(
    `<< /Type /XObject /Subtype /Image /Width 100 /Height 100 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`,
  );
  const imgFooter = enc.encode('\nendstream');
  const imgObj = new Uint8Array(imgHeader.length + jpgBytes.length + imgFooter.length);
  imgObj.set(imgHeader, 0);
  imgObj.set(jpgBytes, imgHeader.length);
  imgObj.set(imgFooter, imgHeader.length + jpgBytes.length);

  const streamHeader = enc.encode(`<< /Length ${streamBuf.length} >>\nstream\n`);
  const streamEnd = enc.encode('\nendstream');
  const contentObj = new Uint8Array(streamHeader.length + streamBuf.length + streamEnd.length);
  contentObj.set(streamHeader, 0);
  contentObj.set(streamBuf, streamHeader.length);
  contentObj.set(streamEnd, streamHeader.length + streamBuf.length);

  return buildPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> /XObject << /Im1 8 0 R >> >> >>',
    contentObj,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>',
    imgObj,
  ]);
}

function triggerPdfDownload(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function drawUnyHeader(title: string, subtitle: string, badgeTitle: string, badgeValue: string): string {
  let s = '';
  s += 'q\n38 0 0 38 50 712 cm\n/Im1 Do\nQ\n';
  s += '0 0 0 rg\n';
  s += pdfText('F2', 12, 96, 742, title);
  s += pdfText('F2', 9, 96, 728, 'UNIVERSITAS NEGERI YOGYAKARTA - EDUTAX CORETAX');
  s += pdfText('F1', 8, 96, 716, subtitle);

  s += '0 0 0 RG\n0.75 w\n' + pdfRect(390, 714, 172, 38, 'S');
  s += pdfText('F3', 8, 400, 738, badgeTitle);
  s += pdfText('F2', 10, 400, 722, badgeValue);

  s += '0.5 w\n0.8 0.8 0.8 RG\n' + pdfLine(50, 700, 562, 700);
  return s;
}

export interface UnderOverPaymentPdfParams {
  sptId: string;
  jenisSpt: string;
  masaPajak: string;
  model: string;
  taxpayerTin: string;
  taxpayerName: string;
  taxpayerAddress: string;
  /** Positif = Kurang Bayar, Negatif = Lebih Bayar, 0 = Nihil. */
  balance: number;
  rincian: { uraian: string; nilai: string }[];
  tindakLanjut: string;
  kodeBilling?: string | null;
  statusSpt: string;
}

export function generateUnderOverPaymentPdf(params: UnderOverPaymentPdfParams): Uint8Array {
  const statusLabel =
    params.balance > 0 ? 'KURANG BAYAR' : params.balance < 0 ? 'LEBIH BAYAR' : 'NIHIL';
  const absNominal = Math.abs(Math.round(params.balance));
  const nominalText = `Rp ${absNominal.toLocaleString('id-ID')},00`;
  const terbilangStr = `${terbilang(absNominal)} Rupiah`;

  let s = drawUnyHeader(
    'RINGKASAN KURANG / LEBIH BAYAR PAJAK',
    'Dokumen Ringkasan Status Pajak SPT (Simulasi EduTax UNY)',
    'STATUS AKHIR SPT',
    statusLabel,
  );

  let y = 678;
  s += '0 0 0 rg\n';
  const infoRows: [string, string][] = [
    ['NPWP / NIK', params.taxpayerTin],
    ['NAMA WAJIB PAJAK', params.taxpayerName],
    ['ALAMAT', params.taxpayerAddress.slice(0, 62)],
    ['JENIS SPT', params.jenisSpt],
    ['MASA / TAHUN PAJAK', params.masaPajak],
    ['MODEL / STATUS SPT', `${params.model} (${params.statusSpt})`],
  ];
  for (const [k, v] of infoRows) {
    s += pdfText('F2', 8.5, 50, y, k);
    s += pdfText('F1', 8.5, 165, y, ': ' + v);
    y -= 14;
  }

  y -= 10;
  s += '0.957 0.729 0.141 rg\n' + pdfRect(50, y - 18, 512, 18, 'f');
  s += '0 0 0 rg\n';
  s += pdfText('F2', 8.5, 58, y - 13, 'NO');
  s += pdfText('F2', 8.5, 90, y - 13, 'KOMPONEN PERHITUNGAN');
  s += pdfText('F2', 8.5, 435, y - 13, 'NILAI');

  y -= 18;
  const startTableY = y + 18;
  params.rincian.slice(0, 12).forEach((row, idx) => {
    y -= 18;
    s += '0 0 0 rg\n';
    s += pdfText('F1', 8.5, 58, y + 5, String(idx + 1));
    s += pdfText('F1', 8.5, 90, y + 5, row.uraian.slice(0, 62));
    s += pdfText('F1', 8.5, 435, y + 5, row.nilai);
    s += '0.85 0.85 0.85 RG\n0.4 w\n' + pdfLine(50, y, 562, y);
  });

  // Highlight bar for Kurang / Lebih Bayar
  y -= 24;
  if (params.balance > 0) s += '0.99 0.91 0.90 rg\n';
  else if (params.balance < 0) s += '0.90 0.97 0.92 rg\n';
  else s += '0.94 0.95 0.97 rg\n';
  s += pdfRect(50, y, 512, 24, 'f');
  s += '0 0 0 RG\n0.6 w\n' + pdfRect(50, startTableY - (startTableY - y), 512, startTableY - y, 'S');
  s += '0 0 0 rg\n';
  s += pdfText('F2', 9.5, 58, y + 8, `HASIL AKHIR: ${statusLabel}`);
  s += pdfText('F2', 9.5, 435, y + 8, nominalText);

  y -= 18;
  s += pdfText('F3', 8.5, 50, y, `Terbilang: ${terbilangStr}`);

  y -= 22;
  s += pdfText('F2', 8.5, 50, y, 'TINDAK LANJUT:');
  s += pdfText('F1', 8.5, 130, y, params.tindakLanjut.slice(0, 75));
  if (params.kodeBilling) {
    y -= 14;
    s += pdfText('F2', 8.5, 50, y, 'KODE BILLING:');
    s += pdfText('F2', 9.5, 130, y, params.kodeBilling);
  }

  s += drawQr(`${params.sptId}|${statusLabel}|${absNominal}`, 470, 95, 75);

  s += '0.35 0.35 0.35 rg\n';
  s += pdfText('F1', 7, 50, 72, `Dicetak pada ${formatDate(new Date().toISOString())} melalui EduTax UNY 2026.`);
  s += pdfText('F1', 7, 50, 62, 'Dokumen ini adalah bukti ringkasan status Kurang/Lebih Bayar untuk keperluan praktikum perpajakan.');

  return finalizeSinglePagePdf(s);
}

export function downloadUnderOverPaymentPdf(params: UnderOverPaymentPdfParams) {
  const bytes = generateUnderOverPaymentPdf(params);
  triggerPdfDownload(bytes, `status-kb-lb-${params.masaPajak.replace(/\s+/g, '-')}.pdf`);
}

export interface TaxInvoicePdfParams {
  kind: 'FAKTUR' | 'RETUR';
  directionLabel: string;
  nomorDokumen: string;
  tanggal: string;
  kodeTransaksi?: string;
  sellerTin: string;
  sellerName: string;
  sellerAddress: string;
  buyerTin: string;
  buyerName: string;
  buyerAddress: string;
  items: { nama: string; dpp: number; ppn: number; ppnbm: number }[];
  totalDpp: number;
  totalPpn: number;
  totalPpnbm: number;
  alasanRetur?: string;
  nomorFakturAsal?: string;
  status: string;
}

export function downloadTaxInvoicePdf(params: TaxInvoicePdfParams) {
  let s = drawUnyHeader(
    params.kind === 'RETUR' ? 'NOTA RETUR FAKTUR PAJAK' : 'FAKTUR PAJAK ELEKTRONIK (e-FAKTUR)',
    `${params.directionLabel} | Status: ${params.status}`,
    params.kind === 'RETUR' ? 'NOMOR RETUR' : 'NOMOR SERI FAKTUR',
    params.nomorDokumen || 'DRAFT-BELUM-TERBIT',
  );

  let y = 678;
  s += '0 0 0 rg\n';
  s += pdfText('F2', 8.5, 50, y, 'PKP PENJUAL / PENERBIT:');
  s += pdfText('F1', 8.5, 175, y, `${params.sellerName} (NPWP: ${params.sellerTin})`);
  y -= 13;
  s += pdfText('F1', 8.5, 175, y, params.sellerAddress.slice(0, 65));
  y -= 18;
  s += pdfText('F2', 8.5, 50, y, 'LAWAN TRANSAKSI / PEMBELI:');
  s += pdfText('F1', 8.5, 175, y, `${params.buyerName} (NPWP/NIK: ${params.buyerTin})`);
  y -= 13;
  s += pdfText('F1', 8.5, 175, y, params.buyerAddress.slice(0, 65));
  y -= 18;
  s += pdfText('F2', 8.5, 50, y, 'TANGGAL DOKUMEN:');
  s += pdfText('F1', 8.5, 175, y, params.tanggal + (params.kodeTransaksi ? `  |  Kode Transaksi: ${params.kodeTransaksi}` : ''));

  if (params.kind === 'RETUR') {
    y -= 14;
    s += pdfText('F2', 8.5, 50, y, 'FAKTUR ASAL / ALASAN:');
    s += pdfText('F1', 8.5, 175, y, `${params.nomorFakturAsal ?? '-'} | ${(params.alasanRetur ?? '-').slice(0, 45)}`);
  }

  y -= 20;
  s += '0.957 0.729 0.141 rg\n' + pdfRect(50, y - 18, 512, 18, 'f');
  s += '0 0 0 rg\n';
  s += pdfText('F2', 8.5, 56, y - 13, 'NO');
  s += pdfText('F2', 8.5, 85, y - 13, 'NAMA BARANG KENA PAJAK / JASA KENA PAJAK');
  s += pdfText('F2', 8.5, 360, y - 13, 'DPP (Rp)');
  s += pdfText('F2', 8.5, 455, y - 13, 'PPN (Rp)');

  y -= 18;
  params.items.slice(0, 10).forEach((it, idx) => {
    y -= 18;
    s += '0 0 0 rg\n';
    s += pdfText('F1', 8.5, 56, y + 5, String(idx + 1));
    s += pdfText('F1', 8.5, 85, y + 5, it.nama.slice(0, 45));
    s += pdfText('F1', 8.5, 360, y + 5, it.dpp.toLocaleString('id-ID'));
    s += pdfText('F1', 8.5, 455, y + 5, it.ppn.toLocaleString('id-ID'));
    s += '0.85 0.85 0.85 RG\n0.4 w\n' + pdfLine(50, y, 562, y);
  });

  y -= 26;
  s += '0.94 0.95 0.97 rg\n' + pdfRect(50, y, 512, 22, 'f');
  s += '0 0 0 rg\n';
  s += pdfText('F2', 9, 56, y + 7, 'TOTAL DPP / PPN / PPnBM');
  s += pdfText('F2', 9, 360, y + 7, params.totalDpp.toLocaleString('id-ID'));
  s += pdfText('F2', 9, 455, y + 7, params.totalPpn.toLocaleString('id-ID'));

  y -= 18;
  s += pdfText('F3', 8.5, 50, y, `Terbilang PPN: ${terbilang(params.totalPpn)} Rupiah`);

  s += drawQr(`${params.kind}|${params.nomorDokumen}|${params.totalPpn}`, 470, 95, 75);
  s += '0.35 0.35 0.35 rg\n';
  s += pdfText('F1', 7, 50, 70, `Dokumen simulasi EduTax UNY 2026 | Dicetak: ${formatDate(new Date().toISOString())}`);

  const bytes = finalizeSinglePagePdf(s);
  triggerPdfDownload(bytes, `${params.kind.toLowerCase()}-${params.nomorDokumen || 'draft'}.pdf`);
}

export interface InstructorReportPdfParams {
  instructorName: string;
  studentNik: string;
  studentName: string;
  entityTin: string;
  entityName: string;
  modules: { modul: string; detail: string; status: string }[];
  totalScore: number;
  auditCount: number;
}

export function downloadInstructorReportPdf(params: InstructorReportPdfParams) {
  let s = drawUnyHeader(
    'LAPORAN PENILAIAN PRAKTIKUM EDUTAX',
    'Rekapitulasi Capaian Simulasi Administrasi Perpajakan',
    'SKOR KELENGKAPAN',
    `${params.totalScore}% (${params.auditCount} Aktivitas)`,
  );

  let y = 678;
  s += '0 0 0 rg\n';
  const meta: [string, string][] = [
    ['INSTRUKTUR / DOSEN', params.instructorName],
    ['NAMA MAHASISWA', params.studentName],
    ['NIM / NIK AKUN', params.studentNik],
    ['WAJIB PAJAK BADAN', `${params.entityName} (${params.entityTin})`],
    ['TANGGAL EKSPOR', formatDate(new Date().toISOString())],
  ];
  for (const [k, v] of meta) {
    s += pdfText('F2', 8.5, 50, y, k);
    s += pdfText('F1', 8.5, 175, y, ': ' + v);
    y -= 14;
  }

  y -= 10;
  s += '0.957 0.729 0.141 rg\n' + pdfRect(50, y - 18, 512, 18, 'f');
  s += '0 0 0 rg\n';
  s += pdfText('F2', 8.5, 56, y - 13, 'NO');
  s += pdfText('F2', 8.5, 85, y - 13, 'MODUL PRAKTIKUM');
  s += pdfText('F2', 8.5, 260, y - 13, 'RINGKASAN CAPAIAN');
  s += pdfText('F2', 8.5, 485, y - 13, 'STATUS');

  y -= 18;
  params.modules.forEach((m, idx) => {
    y -= 20;
    s += '0 0 0 rg\n';
    s += pdfText('F1', 8.5, 56, y + 6, String(idx + 1));
    s += pdfText('F2', 8.5, 85, y + 6, m.modul.slice(0, 30));
    s += pdfText('F1', 8.0, 260, y + 6, m.detail.slice(0, 42));
    s += pdfText('F2', 8.0, 485, y + 6, m.status);
    s += '0.85 0.85 0.85 RG\n0.4 w\n' + pdfLine(50, y, 562, y);
  });

  s += drawQr(`EVAL|${params.studentNik}|${params.totalScore}%|${params.instructorName}`, 470, 95, 75);
  s += '0.35 0.35 0.35 rg\n';
  s += pdfText('F1', 7, 50, 70, `Diekspor oleh User Instruktur (${params.instructorName}) pada EduTax UNY 2026.`);

  const bytes = finalizeSinglePagePdf(s);
  triggerPdfDownload(bytes, `penilaian-${params.studentNik}-${params.studentName.replace(/\s+/g, '_')}.pdf`);
}

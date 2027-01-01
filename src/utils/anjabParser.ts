import * as XLSX from 'xlsx';
import { AbkPosition, AnjabTaskRow, Employee } from '../types';
import { ALL_ABK_UNIT_OPTIONS, findUnitOptionByName } from '../data/units';
import {
  buildAutoAbkId,
  computeUsulanFormasi,
  estimateKelasJabatan,
  getEmployeeCluster,
  isTubelActive,
  normalizeJabatan,
} from './calculations';

export type AnjabTimeUnit = 'MENIT' | 'JAM' | 'TEMPLATE_6KOLOM' | 'PETA_JABATAN';

export interface AnjabPreviewItem {
  previewId: string;
  sourceFileName: string;
  sourceFolder?: string;
  sheetName: string;
  mode: 'anjab' | 'template_6kolom' | 'peta_jabatan';
  namaJabatan: string;
  unitName: string;
  kelasJabatan: number;
  totalDesimal: number;
  rekapKebutuhan?: number | null;
  abkSource?: 'hitung_tugas' | 'rekap_baris' | 'template_6kolom' | 'peta_jabatan' | 'kosong';
  petaModel?: 'model_1' | 'model_2';
  pembulatanAbk: number;
  kuotaKemenkes: number;
  timeUnit: AnjabTimeUnit;
  taskCount: number;
  status: 'valid' | 'warning';
  warnings: string[];
  include: boolean;
  /** Label bagian/bidang/subag sumber yang terdeteksi dari header blok Peta Jabatan */
  detectedSection?: string;
  /** Baris tugas pokok asli hasil ekstraksi Excel untuk Lembar Kerja Digital 17 Butir */
  extractedTasks?: AnjabTaskRow[];
  extractedIkhtisar?: string;
  extractedKodeJabatan?: string;
}

export interface FailedAnjabFile {
  fileName: string;
  reason: string;
}

export interface ParseAnjabFilesResult {
  items: AnjabPreviewItem[];
  skippedSheets: number;
  failedFiles: FailedAnjabFile[];
}

export interface PreviewReconciliation {
  eksistingAktif: number;
  jumlahTubel: number;
  selisih: number;
  effectiveKuota: number;
  usulanRenbut: number;
  isUpdate: boolean;
  oldKelas?: number;
  oldAbk?: number;
  changeStatus: 'baru' | 'berubah' | 'sama';
}

interface MergeRange {
  s: { r: number; c: number };
  e: { r: number; c: number };
}

function cleanText(val: unknown): string {
  return String(val ?? '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(val: unknown): string {
  return cleanText(val)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSeparatorOrEmpty(val: string): boolean {
  if (!val) return true;
  return /^[-=_*.:|/\\\s]+$/.test(val);
}

/** Parses Indonesian or international formatted numbers cleanly */
export function parseSmartNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  let s = cleanText(raw);
  if (!s || isSeparatorOrEmpty(s)) return 0;

  s = s
    .replace(
      /\b(menit|mnt|jam|kali|dokumen|berkas|kegiatan|laporan|pasien|orang|org|pegawai|hari|bulan|tahun|thn)\b/gi,
      ''
    )
    .replace(/[^0-9,.-]/g, '')
    .trim();
  if (!s || s === '-' || s === '.' || s === ',') return 0;

  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      s = s.replace(',', '.');
    } else if (parts.length === 2 && parts[0].length <= 2) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes('.')) {
    const parts = s.split('.');
    // Handle decimals like 0.5104 or 1.2672 safely; only treat single dot + exactly 3 digits >= 1 as thousands separator
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && Number(parts[0]) >= 1)) {
      s = s.replace(/\./g, '');
    }
  }

  const parsed = Number(s);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/** Normalizes real Kabupaten Kupang Excel filenames when NAMA JABATAN label is absent */
export function cleanAnjabFilename(fileName: string): string {
  let base = cleanText(fileName.replace(/\.(xlsx|xls|csv)$/i, ''));
  // Strip leading numbering like "1.", "1.a", "2.19", "10.12.", "33  "
  base = base.replace(/^\d+(?:\.\d+|\.[a-zA-Z])*[.\s_-]*/, '');
  base = base.replace(/[_]+/g, ' ').replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();
  base = base.replace(/^[-.\s]+|[-.\s]+$/g, '').trim();

  // Fix common typos observed across real Dinkes & Puskesmas files
  const typoFixes: Array<[RegExp, string]> = [
    [/\boprerasional\b/gi, 'Operasional'],
    [/\boprasional\b/gi, 'Operasional'],
    [/\bpemyelia\b/gi, 'Penyelia'],
    [/\belektormedis\b/gi, 'Elektromedis'],
    [/\bnutisionis\b/gi, 'Nutrisionis'],
    [/\bprilaku\b/gi, 'Perilaku'],
  ];
  for (const [re, replacement] of typoFixes) {
    base = base.replace(re, replacement);
  }
  return base;
}

function getMergeAt(merges: MergeRange[], r: number, c: number): MergeRange | undefined {
  return merges.find((m) => r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c);
}

function extractInlineAfterColon(cellText: string, labelPattern: RegExp): string {
  const idx = cellText.search(/[:=]/);
  if (idx === -1) return '';
  const before = cellText.slice(0, idx);
  if (!labelPattern.test(normKey(before))) return '';
  const after = cleanText(cellText.slice(idx + 1));
  return isSeparatorOrEmpty(after) ? '' : after;
}

function findKeywordValue(
  matrix: unknown[][],
  merges: MergeRange[],
  labelMatcher: (norm: string, raw: string) => boolean,
  inlinePattern?: RegExp
): string {
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const raw = cleanText(row[c]);
      if (!raw || isSeparatorOrEmpty(raw)) continue;
      const norm = normKey(raw);
      if (!labelMatcher(norm, raw)) continue;

      if (inlinePattern) {
        const inline = extractInlineAfterColon(raw, inlinePattern);
        if (inline) return inline;
      }

      const merge = getMergeAt(merges, r, c);
      const startRightCol = merge ? merge.e.c + 1 : c + 1;

      for (let rc = startRightCol; rc < Math.min(row.length, startRightCol + 8); rc++) {
        const candidate = cleanText(row[rc]);
        if (!candidate || isSeparatorOrEmpty(candidate)) continue;
        return candidate;
      }

      const startBelowRow = merge ? merge.e.r + 1 : r + 1;
      for (let br = startBelowRow; br <= Math.min(matrix.length - 1, startBelowRow + 2); br++) {
        const belowRow = matrix[br] || [];
        const candidate = cleanText(belowRow[c]);
        if (candidate && !isSeparatorOrEmpty(candidate)) {
          return candidate;
        }
      }
    }
  }
  return '';
}

function parseKelasNumber(raw: string): number | null {
  if (!raw || isSeparatorOrEmpty(raw)) return null;
  const digits = raw.match(/\d{1,2}/);
  if (digits) {
    const n = Number(digits[0]);
    if (n >= 1 && n <= 20) return n;
  }
  return null;
}

interface TaskHeaderDetection {
  headerStartRow: number;
  headerEndRow: number;
  colUraian: number;
  colSatuanHasil: number;
  colHasil: number;
  colWaktu: number;
  colWaktuEfektif: number;
  colKebutuhan: number;
  timeUnit: 'MENIT' | 'JAM';
  explicitUnitFound: boolean;
}

function isUraianHeader(norm: string): boolean {
  return (
    norm.includes('URAIAN') ||
    norm.includes('TUGAS POKOK') ||
    norm.includes('BUTIR KEGIATAN') ||
    norm.includes('NAMA TUGAS') ||
    norm === 'PEKERJAAN'
  );
}

function isHasilOrVolumeHeader(norm: string): boolean {
  if (
    norm.includes('SATUAN HASIL') ||
    norm === 'SATUAN' ||
    norm.includes('JUMLAH PEGAWAI') ||
    norm.includes('JUMLAH KEBUTUHAN') ||
    norm.includes('JUMLAH WAKTU')
  ) {
    return false;
  }
  return (
    norm.includes('HASIL') ||
    norm.includes('VOLUME') ||
    norm.includes('BEBAN KERJA') ||
    norm.includes('JUMLAH BEBAN') ||
    norm.includes('JML HASIL') ||
    norm.includes('OUTPUT') ||
    norm.includes('TARGET') ||
    norm.includes('KUANTITAS') ||
    norm === 'JUMLAH'
  );
}

function isWaktuHeader(norm: string): boolean {
  if (!norm.includes('WAKTU') && !norm.includes('WKT')) return false;
  if (norm.includes('WAKTU EFEKTIF') || norm.includes('KERJA EFEKTIF') || norm.includes('EFEKTIF')) {
    return false;
  }
  return true;
}

function isWaktuEfektifHeader(norm: string): boolean {
  return norm.includes('WAKTU EFEKTIF') || norm.includes('KERJA EFEKTIF');
}

function isKebutuhanHeader(norm: string): boolean {
  return (
    norm.includes('KEBUTUHAN PEGAWAI') ||
    norm.includes('KEBUTUHAN ASN') ||
    norm.includes('JML PEGAWAI') ||
    norm.includes('JUMLAH PEGAWAI') ||
    norm.includes('KEB PEGAWAI') ||
    norm.includes('HASIL ABK') ||
    norm === 'ABK'
  );
}

function detectTaskTableHeader(
  matrix: unknown[][],
  merges: MergeRange[] = []
): TaskHeaderDetection | null {
  for (let r = 0; r < matrix.length; r++) {
    const rowA = matrix[r] || [];
    const rowB = matrix[r + 1] || [];
    const maxCols = Math.max(rowA.length, rowB.length);

    let colUraian = -1;
    let colSatuanHasil = -1;
    let colHasil = -1;
    let colWaktu = -1;
    let colWaktuEfektif = -1;
    let colKebutuhan = -1;
    let headerEndRow = r;
    let timeHeaderCombined = '';

    for (let c = 0; c < rowA.length; c++) {
      const norm = normKey(rowA[c]);
      if (!norm) continue;
      if (colUraian === -1 && isUraianHeader(norm)) colUraian = c;
      if (colSatuanHasil === -1 && (norm.includes('SATUAN HASIL') || norm === 'HASIL KERJA')) {
        colSatuanHasil = c;
      }
      if (isHasilOrVolumeHeader(norm)) {
        if (colHasil === -1 || norm.includes('JUMLAH') || norm.includes('VOLUME') || norm.includes('JML')) {
          colHasil = c;
        }
      }
      if (isWaktuEfektifHeader(norm)) colWaktuEfektif = c;
      else if (isWaktuHeader(norm)) {
        colWaktu = c;
        timeHeaderCombined = norm;
      }
      if (isKebutuhanHeader(norm)) colKebutuhan = c;
    }

    const hasAnyHeaderInRowA = colUraian !== -1 || colHasil !== -1 || colWaktu !== -1;

    if (colUraian === -1 || colHasil === -1 || colWaktu === -1) {
      if (!hasAnyHeaderInRowA) continue;
      let sUraian = -1;
      let sSatuanHasil = -1;
      let sHasil = -1;
      let sWaktu = -1;
      let sEfektif = -1;
      let sKeb = -1;
      let sTimeText = '';

      for (let c = 0; c < maxCols; c++) {
        const top = normKey(rowA[c]);
        const bot = normKey(rowB[c]);
        const combined = `${top} ${bot}`.trim();
        if (!combined) continue;
        if (sUraian === -1 && isUraianHeader(combined)) sUraian = c;
        if (sSatuanHasil === -1 && (combined.includes('SATUAN HASIL') || combined === 'HASIL KERJA')) {
          sSatuanHasil = c;
        }
        if (isHasilOrVolumeHeader(combined)) {
          if (
            sHasil === -1 ||
            combined.includes('JUMLAH') ||
            combined.includes('VOLUME') ||
            combined.includes('JML')
          ) {
            sHasil = c;
          }
        }
        if (isWaktuEfektifHeader(combined)) sEfektif = c;
        else if (isWaktuHeader(combined)) {
          sWaktu = c;
          sTimeText = combined;
        }
        if (isKebutuhanHeader(combined)) sKeb = c;
      }

      if (sUraian !== -1 && sHasil !== -1 && sWaktu !== -1) {
        colUraian = sUraian;
        colSatuanHasil = sSatuanHasil;
        colHasil = sHasil;
        colWaktu = sWaktu;
        colWaktuEfektif = sEfektif;
        colKebutuhan = sKeb;
        headerEndRow = r + 1;
        timeHeaderCombined = sTimeText;
      }
    } else if (r + 1 < matrix.length) {
      const waktuMerge = getMergeAt(merges, r, colWaktu);
      const colStart = waktuMerge ? waktuMerge.s.c : colWaktu;
      const colEnd = waktuMerge ? waktuMerge.e.c : colWaktu;
      const belowParts: string[] = [];
      for (let c = colStart; c <= colEnd; c++) {
        const sub = normKey(rowB[c]);
        if (sub) belowParts.push(sub);
      }
      const belowWaktu = belowParts.join(' ');
      if (/\b(MENIT|MNT|JAM)\b/.test(belowWaktu)) {
        timeHeaderCombined = `${timeHeaderCombined} ${belowWaktu}`;
        headerEndRow = r + 1;
      }
    }

    if (colUraian !== -1 && colHasil !== -1 && colWaktu !== -1) {
      // Also inspect cell right above colWaktu (e.g. merged title "NORMA WAKTU (JAM)")
      if (r > 0) {
        const above = normKey((matrix[r - 1] || [])[colWaktu]);
        if (/\b(MENIT|MNT|JAM)\b/.test(above)) {
          timeHeaderCombined = `${timeHeaderCombined} ${above}`;
        }
      }
      const hasJam = /\bJAM\b/.test(timeHeaderCombined);
      const hasMenit = /\bMENIT\b|\bMNT\b/.test(timeHeaderCombined);
      const timeUnit: 'MENIT' | 'JAM' = hasJam && !hasMenit ? 'JAM' : 'MENIT';
      return {
        headerStartRow: r,
        headerEndRow,
        colUraian,
        colSatuanHasil,
        colHasil,
        colWaktu,
        colWaktuEfektif,
        colKebutuhan,
        timeUnit,
        explicitUnitFound: hasJam || hasMenit,
      };
    }
  }
  return null;
}

function isSummaryRowText(norm: string): boolean {
  if (!norm) return false;
  return (
    /^(TOTAL|JUMLAH|SUB\s*TOTAL|REKAPITULASI|PEMBULATAN|KEBUTUHAN\s+PEGAWAI|KEBUTUHAN\s+ASN|JUMLAH\s+PEGAWAI|JUMLAH\s+KEBUTUHAN|JUMLAH\s+WAKTU|TOTAL\s+KEBUTUHAN|TOTAL\s+BEBAN)/.test(
      norm
    ) || norm === 'JUMLAH SELURUHNYA'
  );
}

function isRekapKebutuhanLabel(norm: string): boolean {
  return (
    norm.includes('JUMLAH PEGAWAI') ||
    norm.includes('KEBUTUHAN PEGAWAI') ||
    norm.includes('KEBUTUHAN ASN') ||
    norm.includes('TOTAL KEBUTUHAN') ||
    norm.includes('JUMLAH KEBUTUHAN') ||
    norm.includes('JUMLAH ABK')
  );
}

/**
 * Extracts explicit recap value from rows labeled JUMLAH PEGAWAI / KEBUTUHAN PEGAWAI
 * (common across Kabupaten Kupang Dinkes & Puskesmas .xls/.xlsx Anjab sheets).
 */
function findRekapKebutuhanValue(
  matrix: unknown[][],
  colKebutuhan: number,
  startRow = 0
): number | null {
  let found: number | null = null;
  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const labelCol = row.findIndex((cell) => isRekapKebutuhanLabel(normKey(cell)));
    if (labelCol === -1) continue;

    // 1. Prefer the detected KEBUTUHAN PEGAWAI column on this recap row
    if (colKebutuhan !== -1 && colKebutuhan < row.length) {
      const val = parseSmartNumber(row[colKebutuhan]);
      if (val > 0 && val <= 500) {
        found = val;
        continue;
      }
    }

    // 2. Otherwise inspect cells to the right on the same row (skipping bare text labels)
    for (let c = row.length - 1; c > labelCol; c--) {
      const raw = row[c];
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw <= 500) {
        found = raw;
        break;
      }
      const txt = cleanText(raw);
      if (txt && /^[0-9.,\s]+$/.test(txt)) {
        const val = parseSmartNumber(txt);
        if (val > 0 && val <= 500) {
          found = val;
          break;
        }
      }
    }
  }
  return found;
}

/**
 * Scans rows below header for numeric WAKTU EFEKTIF values (1250 -> JAM, 75000 -> MENIT).
 */
function inferTimeUnitFromWaktuEfektif(
  matrix: unknown[][],
  colWaktuEfektif: number,
  headerEndRow: number
): 'MENIT' | 'JAM' | null {
  if (colWaktuEfektif === -1) return null;
  for (let r = headerEndRow + 1; r < Math.min(matrix.length, headerEndRow + 25); r++) {
    const val = parseSmartNumber((matrix[r] || [])[colWaktuEfektif]);
    if (val >= 70000 && val <= 80000) return 'MENIT';
    if (val >= 1150 && val <= 1350) return 'JAM';
  }
  return null;
}

function inferFromNameFallback(sheetName: string, fileName: string): string {
  const cleanSheet = cleanText(sheetName);
  if (
    cleanSheet &&
    !/^(sheet\s*\d+|template.*|rekap.*|anjab.*|abk.*|data.*|peta.*)$/i.test(cleanSheet)
  ) {
    return cleanSheet;
  }
  return cleanAnjabFilename(fileName) || cleanSheet || fileName;
}

function findTemplate6ColHeaderRow(matrix: unknown[][]): number {
  const required = ['NO', 'UNITKERJA', 'NAMAJABATAN', 'KL', 'ABKK', 'REKOMKEMENKES'];
  const scanLimit = Math.min(matrix.length, 6);
  for (let r = 0; r < scanLimit; r++) {
    const cols = (matrix[r] || []).map((c) => normKey(c).replace(/\s+/g, ''));
    if (required.every((req) => cols.some((h) => h === req))) return r;
  }
  return -1;
}

function parseTemplate6ColSheet(
  matrix: unknown[][],
  headerRowIdx: number,
  fileName: string,
  sourceFolder: string,
  sheetName: string,
  assignedUnit?: string | null
): AnjabPreviewItem[] {
  const headers = (matrix[headerRowIdx] || []).map((c) => normKey(c).replace(/\s+/g, ''));
  const colIdx = (target: string) => headers.findIndex((h) => h === target);
  const cUnit = colIdx('UNITKERJA');
  const cJab = colIdx('NAMAJABATAN');
  const cKl = colIdx('KL');
  const cAbk = colIdx('ABKK');
  const cRekom = colIdx('REKOMKEMENKES');

  const items: AnjabPreviewItem[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const rawUnit = cleanText(row[cUnit]);
    const namaJabatan = cleanText(row[cJab]);
    if (!rawUnit || !namaJabatan) continue;

    const matchedUnit = findUnitOptionByName(rawUnit);
    const klRaw = parseKelasNumber(cleanText(row[cKl]));
    const abkRaw = parseSmartNumber(row[cAbk]);
    const rekomRaw = parseSmartNumber(row[cRekom]);
    const warnings: string[] = [];
    if (!matchedUnit && !assignedUnit) {
      warnings.push(`Unit "${rawUnit}" belum cocok dengan daftar unit kerja; periksa pilihan unit.`);
    }

    items.push({
      previewId: `prev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${r}`,
      sourceFileName: fileName,
      sourceFolder,
      sheetName,
      mode: 'template_6kolom',
      namaJabatan,
      unitName: assignedUnit || matchedUnit?.name || '',
      kelasJabatan: klRaw ?? estimateKelasJabatan(namaJabatan),
      totalDesimal: Math.round(abkRaw * 10000) / 10000,
      rekapKebutuhan: null,
      abkSource: 'template_6kolom',
      pembulatanAbk: Math.max(0, Math.min(1000, Math.round(abkRaw))),
      kuotaKemenkes: Math.max(0, Math.min(1000, Math.round(rekomRaw))),
      timeUnit: 'TEMPLATE_6KOLOM',
      taskCount: 1,
      status: warnings.length > 0 ? 'warning' : 'valid',
      warnings,
      include: true,
    });
  }

  return items;
}

// === Adaptive Peta Jabatan Lampiran II Parser (Non-Rigid / Multi-Layout) ===

const PETA_IGNORED_ROW_RE =
  /^(NO|NOMOR|NAMA\s+JABATAN|JABATAN|KELAS|KL|K|B|S|TOTAL|JUMLAH|REKAPITULASI|KEKUATAN\s+PEGAWAI|GOLONGAN|GOL|IV\s*\/?\s*[A-E]|III\s*\/?\s*[A-E]|II\s*\/?\s*[A-E]|I\s*\/?\s*[A-E]|PPPK|PNS|NON\s*ASN|JPT|ADMINISTRATOR|PENGAWAS|JFUNG|JPEL|CATATAN|KETERANGAN|SUMBER|LAMPIRAN|KEPUTUSAN\s+BUPATI|BUPATI\s+KUPANG|YOSEF\s+LEDE|NIP|TENTANG|TANGGAL|NOMOR\s*:|DINAS\s+KESEHATAN|PEMERINTAH\s+KABUPATEN|PETA\s+JABATAN|STRUKTUR|BAGAN|UNIT\s+KERJA|TAHUN\s+\d{4}|KELOMPOK\s+JABATAN\s+FUNGSIONAL|JABATAN\s+PELAKSANA|JABATAN\s+FUNGSIONAL)$/;

function isSectionBannerText(raw: string): boolean {
  const n = normKey(raw);
  if (!n || n.length < 4 || n.length > 100) return false;
  if (
    /^(BIDANG|SUB\s*BAGIAN|SUBAG|SEKRETARIAT|UPTD\s+LABKESDA|UPTD\s+LABORATORIUM|UPTD\s+PUSKESMAS|PUSKESMAS\s+[A-Z]|JF\s+DI\s+BAWAH|BAGIAN|SEKSI)/.test(
      n
    )
  ) {
    // Reject full job titles like "Kepala Bidang Kesehatan Masyarakat"
    if (/^(KEPALA\s+BIDANG|KEPALA\s+SUB|KEPALA\s+SEKSI|KEPALA\s+UPTD|KEPALA\s+PUSKESMAS)/.test(n)) {
      return false;
    }
    return true;
  }
  return false;
}

function isIgnorablePetaTitle(raw: string): boolean {
  const t = cleanText(raw);
  if (!t || t.length < 3 || t.length > 120) return true;
  if (/^[0-9.,\s:/+-]+$/.test(t)) return true;
  if (/^kelas\s*\d{1,2}$/i.test(t)) return true;
  if (/^(iv|iii|ii|i)\/[a-e]$/i.test(t)) return true;
  if (/^(xvii|xvi|xv|xiv|xiii|xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)$/i.test(t)) return true;
  if (/^(nip\.?\s*|bupati|wakil bupati|sekretaris daerah|lampiran|keputusan|pemerintah kabupaten|oelamasi)/i.test(t)) return true;
  const n = normKey(t);
  if (PETA_IGNORED_ROW_RE.test(n)) return true;
  if (/^(total|jumlah|rekapitulasi|kekuatan pegawai|peta jabatan)/.test(n)) return true;
  if (/^\d{4}\s*\//.test(t) || /^652\/kep/i.test(t)) return true;
  return false;
}

function detectDocumentRootUnit(
  matrix: unknown[][],
  fileName: string,
  sheetName: string,
  sourceFolder: string,
  assignedUnit?: string | null
): { unitName: string; isPetaDoc: boolean; isDinkesInduk: boolean } {
  const topLimit = Math.min(matrix.length, 14);
  let hasPetaKeyword = false;
  let detectedName = '';

  const checkText = (txt: string) => {
    const n = normKey(txt);
    if (!n) return;
    if (
      n.includes('PETA JABATAN') ||
      n.includes('LAMPIRAN II') ||
      n.includes('REKAPITULASI KELAS JABATAN') ||
      n.includes('KEKUATAN PEGAWAI')
    ) {
      hasPetaKeyword = true;
    }
    if (!detectedName) {
      const pkmMatch = txt.match(/(?:UPTD\s+)?PUSKESMAS\s+[A-Z][A-Za-z\s]{2,30}/i);
      if (pkmMatch) {
        const hit = findUnitOptionByName(pkmMatch[0]);
        if (hit) detectedName = hit.name;
      } else if (/LABKESDA|LABORATORIUM\s+KESEHATAN\s+DAERAH/i.test(txt)) {
        const hit = findUnitOptionByName('UPTD Labkesda');
        if (hit) detectedName = hit.name;
      }
    }
  };

  for (let r = 0; r < topLimit; r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      checkText(cleanText(row[c]));
    }
  }
  // Scan bottom rows too for REKAPITULASI KELAS JABATAN / KEKUATAN PEGAWAI signals
  if (!hasPetaKeyword) {
    for (let r = topLimit; r < matrix.length; r++) {
      const row = matrix[r] || [];
      for (let c = 0; c < row.length; c++) {
        const n = normKey(row[c]);
        if (n.includes('REKAPITULASI KELAS JABATAN') || n.includes('KEKUATAN PEGAWAI')) {
          hasPetaKeyword = true;
          break;
        }
      }
      if (hasPetaKeyword) break;
    }
  }
  checkText(sheetName);
  checkText(fileName);
  checkText(sourceFolder);

  if (!detectedName) {
    const fromSheet = findUnitOptionByName(sheetName);
    if (fromSheet) detectedName = fromSheet.name;
  }
  if (!detectedName) {
    const fromFile = findUnitOptionByName(fileName);
    if (fromFile) detectedName = fromFile.name;
  }
  if (!detectedName && sourceFolder) {
    const fromFolder = findUnitOptionByName(sourceFolder);
    if (fromFolder) detectedName = fromFolder.name;
  }

  const isDinkesInduk =
    !detectedName ||
    (!detectedName.toLowerCase().includes('puskesmas') &&
      !detectedName.toLowerCase().includes('labkesda'));

  return {
    unitName: assignedUnit || detectedName || '',
    isPetaDoc: hasPetaKeyword,
    isDinkesInduk,
  };
}

interface PetaTableBlock {
  headerRow: number;
  colJab: number;
  colKl: number;
  colB: number;
  colK: number;
  colS: number;
  hasSColumn: boolean;
  colEnd: number;
  sectionUnit: string;
  sectionLabel: string;
}

function isPetaJabHeader(norm: string): boolean {
  return (
    norm === 'NAMA JABATAN' ||
    norm === 'JABATAN' ||
    norm === 'JABATAN FUNGSIONAL' ||
    norm === 'JABATAN PELAKSANA' ||
    norm === 'JENIS JABATAN'
  );
}

function isPetaKlHeader(norm: string): boolean {
  return norm === 'KL' || norm === 'KLS' || norm === 'KELAS' || norm === 'KELAS JAB' || norm === 'KELAS JABATAN';
}

function isPetaAbkHeader(norm: string): boolean {
  return norm === 'K' || norm === 'ABK' || norm === 'KEB' || norm === 'KEBUTUHAN' || norm === 'ABK K';
}

function isGenericGroupLabel(raw: string): boolean {
  return /^(kelompok\s+jabatan\s+fungsional|jabatan\s+fungsional|jabatan\s+pelaksana|jft|pelaksana)$/i.test(
    raw.trim()
  );
}

function findNearestSectionAbove(
  matrix: unknown[][],
  headerRow: number,
  colStart: number,
  colEnd: number,
  fallbackUnit: string
): { unitName: string; label: string } {
  let subLabel = '';
  for (let r = headerRow - 1; r >= Math.max(0, headerRow - 40); r--) {
    const row = matrix[r] || [];
    for (let c = Math.max(0, colStart - 1); c <= Math.min(row.length - 1, colEnd + 1); c++) {
      const txt = cleanText(row[c]);
      if (!txt || txt.length < 4) continue;

      if (isGenericGroupLabel(txt)) {
        if (!subLabel) subLabel = txt;
        continue;
      }

      if (
        /^(kepala\s+(bidang|sub\s*bagian|kasubag|uptd|puskesmas|dinas)|sekretaris(\s+dinas)?|uptd\.?\s+labkesda)/i.test(
          txt
        )
      ) {
        const hit = findUnitOptionByName(txt);
        const label = subLabel ? `${txt} · ${subLabel}` : txt;
        return {
          unitName: hit?.name || fallbackUnit,
          label,
        };
      }

      if (isSectionBannerText(txt)) {
        const hit = findUnitOptionByName(txt);
        const label = subLabel ? `${txt} · ${subLabel}` : txt;
        return {
          unitName: hit?.name || fallbackUnit,
          label,
        };
      }
    }
  }
  return { unitName: fallbackUnit, label: subLabel };
}

function parseSmallInt(raw: unknown, min: number, max: number): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const r = Math.round(raw);
    if (r >= min && r <= max && Math.abs(raw - r) < 0.01) return r;
    return null;
  }
  const s = cleanText(raw);
  if (!s || isSeparatorOrEmpty(s)) return null;
  const m = s.match(/^(?:kl\.?\s*)?(\d{1,3})$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= min && n <= max ? n : null;
}

/**
 * Parser adaptif Peta Jabatan Lampiran II Bupati Kupang:
 * Mendukung format lebar banyak kolom (Dinkes Induk & UPTD Labkesda) maupun
 * format 2–3 kolom tabel fungsional/pelaksana (26 UPTD Puskesmas pola Fatumonas).
 */
export function parsePetaJabatanSheet(
  matrix: unknown[][],
  fileName: string,
  sheetName: string,
  assignedUnit?: string | null,
  sourceFolder = ''
): AnjabPreviewItem[] {
  if (!matrix || matrix.length === 0) return [];
  const docMeta = detectDocumentRootUnit(matrix, fileName, sheetName, sourceFolder, assignedUnit);

  // Detect all (Nama Jabatan | KL | ... | K) table header blocks anywhere across the sheet
  const blocks: PetaTableBlock[] = [];
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const n = normKey(row[c]);
      if (!isPetaJabHeader(n)) continue;

      let colKl = -1;
      let colB = -1;
      let colK = -1;
      let colS = -1;
      let colEnd = c;
      for (let off = 1; off <= 6 && c + off < row.length; off++) {
        const rightNorm = normKey(row[c + off]);
        if (!rightNorm) continue;
        // Stop scanning if another Jabatan table header begins horizontally
        if (off > 1 && isPetaJabHeader(rightNorm)) break;
        if (colKl === -1 && isPetaKlHeader(rightNorm)) {
          colKl = c + off;
          colEnd = c + off;
        } else if (colB === -1 && (rightNorm === 'B' || rightNorm === 'EKS' || rightNorm === 'EKSISTING')) {
          colB = c + off;
          colEnd = c + off;
        } else if (colK === -1 && isPetaAbkHeader(rightNorm)) {
          colK = c + off;
          colEnd = c + off;
        } else if (colS === -1 && (rightNorm === 'S' || rightNorm === 'SELISIH' || rightNorm === 'SLSH')) {
          colS = c + off;
          colEnd = c + off;
        }
      }

      if (colKl !== -1 && (colK !== -1 || docMeta.isPetaDoc)) {
        const sectionInfo = findNearestSectionAbove(matrix, r, c, colEnd, docMeta.unitName);
        blocks.push({
          headerRow: r,
          colJab: c,
          colKl,
          colB,
          colK,
          colS,
          hasSColumn: colS !== -1,
          colEnd,
          sectionUnit: assignedUnit || sectionInfo.unitName || docMeta.unitName,
          sectionLabel: sectionInfo.label,
        });
      }
    }
  }

  // Only treat sheet as Peta Jabatan if it has explicit table header blocks or Peta keyword
  if (blocks.length === 0 && !docMeta.isPetaDoc) {
    return [];
  }

  const results: AnjabPreviewItem[] = [];
  const entryMap = new Map<string, { item: AnjabPreviewItem; hasS: boolean }>();
  let seq = 0;

  const pushEntry = (
    rawJabatan: string,
    klVal: number | null,
    kVal: number | null,
    unitName: string,
    sectionLabel: string,
    hasSColumn = false
  ) => {
    const cleanJab = cleanText(rawJabatan).replace(/^\d+[.)]\s*/, '').trim();
    if (!cleanJab || isIgnorablePetaTitle(cleanJab)) return;
    const hitUnitFromJab = docMeta.isDinkesInduk ? findUnitOptionByName(cleanJab) : undefined;
    const effectiveUnit =
      assignedUnit ||
      unitName ||
      hitUnitFromJab?.name ||
      docMeta.unitName ||
      (docMeta.isDinkesInduk ? 'Dinas Kesehatan' : '');
    const kl = klVal ?? estimateKelasJabatan(cleanJab);
    const k = kVal !== null && kVal >= 0 ? kVal : 1;
    const dedupeKey = `${effectiveUnit.toLowerCase()}|${normalizeJabatan(cleanJab)}`;
    const prev = entryMap.get(dedupeKey);
    if (prev) {
      // Model 2 (with column S) always wins over Model 1 (without column S) on stacked duplicates!
      if (hasSColumn && !prev.hasS) {
        prev.item.petaModel = 'model_2';
        prev.hasS = true;
        if (klVal !== null) prev.item.kelasJabatan = klVal;
        if (kVal !== null) {
          prev.item.pembulatanAbk = kVal;
          prev.item.totalDesimal = kVal;
          prev.item.rekapKebutuhan = kVal;
        }
        if (sectionLabel) prev.item.detectedSection = sectionLabel;
        return;
      }
      if (!hasSColumn && prev.hasS) {
        // Ignore older Model 1 duplicate when Model 2 final version is already stored
        return;
      }
      // Same model tier: update if duplicate carries explicit data
      if (klVal !== null) prev.item.kelasJabatan = klVal;
      if (kVal !== null && kVal >= prev.item.pembulatanAbk) {
        prev.item.pembulatanAbk = kVal;
        prev.item.totalDesimal = kVal;
        prev.item.rekapKebutuhan = kVal;
      }
      return;
    }
    seq++;

    const warnings: string[] = [];
    if (!effectiveUnit) {
      warnings.push('Unit Kerja belum terdeteksi otomatis; silakan pilih dari dropdown.');
    }
    if (klVal === null) {
      warnings.push(`Kolom KL kosong; estimasi otomatis KL ${kl}.`);
    }
    if (kVal === null) {
      warnings.push('Kolom K (ABK) kosong; diisi default 1 — silakan verifikasi.');
    }

    const newItem: AnjabPreviewItem = {
      previewId: `peta-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
      sourceFileName: fileName,
      sourceFolder,
      sheetName,
      mode: 'peta_jabatan',
      namaJabatan: cleanJab,
      unitName: effectiveUnit,
      kelasJabatan: kl,
      totalDesimal: k,
      rekapKebutuhan: kVal,
      abkSource: 'peta_jabatan',
      petaModel: hasSColumn ? 'model_2' : 'model_1',
      pembulatanAbk: k,
      kuotaKemenkes: 0,
      timeUnit: 'PETA_JABATAN',
      taskCount: 0,
      status: warnings.length > 0 ? 'warning' : 'valid',
      warnings,
      include: true,
      ...(sectionLabel ? { detectedSection: sectionLabel } : {}),
    };
    entryMap.set(dedupeKey, { item: newItem, hasS: hasSColumn });
    results.push(newItem);
  };

  // 1. Extract rows from every detected multi-column / 2-3 column table block
  for (const blk of blocks) {
    let activeUnit = blk.sectionUnit;
    let activeSection = blk.sectionLabel;
    let emptyStreak = 0;

    for (let r = blk.headerRow + 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const rawJab = cleanText(row[blk.colJab]);
      const normJab = normKey(rawJab);

      // Stop this block if a recap/signature or another header starts in the same column
      if (
        normJab &&
        (/^(TOTAL|JUMLAH|REKAPITULASI|KEKUATAN PEGAWAI|BUPATI KUPANG|WAKIL BUPATI|SEKRETARIS DAERAH|CATATAN)/.test(normJab) ||
          isPetaJabHeader(normJab) ||
          isGenericGroupLabel(rawJab))
      ) {
        break;
      }

      if (!rawJab) {
        emptyStreak++;
        if (emptyStreak >= 4) break;
        continue;
      }
      emptyStreak = 0;

      // Update section dynamically if a sub-banner appears mid-column
      if (isSectionBannerText(rawJab)) {
        const hit = findUnitOptionByName(rawJab);
        if (!assignedUnit && hit) activeUnit = hit.name;
        activeSection = rawJab;
        continue;
      }

      const klVal = parseSmallInt(row[blk.colKl], 1, 20);
      const kVal = blk.colK !== -1 ? parseSmallInt(row[blk.colK], 0, 500) : null;

      // Require at least KL or K to accept the row (skips stray descriptive prose)
      if (klVal === null && kVal === null) continue;
      pushEntry(rawJab, klVal, kVal, activeUnit, activeSection, blk.hasSColumn);
    }
  }

  // 2. Also detect standalone structural head boxes (e.g. "KEPALA DINAS" | KL 14, "KEPALA BIDANG ..." | KL 11)
  // and fallback rows in sheets where Peta Jabatan has no explicit header row
  const inRecapZone = new Set<number>();
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const joined = normKey(row.map(cleanText).join(' '));
    const hasRecapBanner =
      joined.includes('REKAPITULASI KELAS JABATAN') ||
      joined.includes('KEKUATAN PEGAWAI') ||
      (joined.includes('KELAS JABATAN') && joined.includes('B') && joined.includes('K'));
    if (hasRecapBanner) {
      for (let rr = r; rr < Math.min(matrix.length, r + 16); rr++) {
        inRecapZone.add(rr);
      }
    }
  }

  for (let r = 0; r < matrix.length; r++) {
    if (inRecapZone.has(r)) continue;
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const txt = cleanText(row[c]);
      if (!txt || isIgnorablePetaTitle(txt)) continue;
      const isHeadBox =
        /^(kepala\s+(dinas|bidang|sub\s*bagian|uptd|puskesmas)|kasubag|sekretaris(\s+dinas)?)/i.test(
          txt
        );
      if (!isHeadBox && blocks.length > 0) continue;

      // Look horizontally up to 4 columns for KL (and optional K)
      let foundKl: number | null = null;
      let foundK: number | null = null;
      for (let off = 1; off <= 4 && c + off < row.length; off++) {
        const cell = row[c + off];
        const cellTxt = cleanText(cell);
        if (!cellTxt || isSeparatorOrEmpty(cellTxt)) continue;
        if (foundKl === null) {
          const maybeKl = parseSmallInt(cell, 1, 20);
          if (maybeKl !== null) {
            foundKl = maybeKl;
            continue;
          }
          // Check "KL : 14" inline
          const mInline = cellTxt.match(/^(?:kl|kelas)\s*[:=]?\s*(\d{1,2})$/i);
          if (mInline) {
            foundKl = Number(mInline[1]);
            continue;
          }
        } else if (foundK === null) {
          const maybeK = parseSmallInt(cell, 0, 500);
          if (maybeK !== null) {
            foundK = maybeK;
            break;
          }
        }
      }

      // Check vertical "KL 14" right below standalone org-chart box
      if (foundKl === null && isHeadBox && r + 1 < matrix.length) {
        const belowTxt = cleanText((matrix[r + 1] || [])[c]);
        const mBelow = belowTxt.match(/^(?:kl|kelas(?:\s+jabatan)?)\s*[:=]?\s*(\d{1,2})$/i);
        if (mBelow) {
          foundKl = Number(mBelow[1]);
          foundK = 1;
        }
      }

      if (foundKl !== null && (isHeadBox || foundK !== null)) {
        const hit = findUnitOptionByName(txt);
        pushEntry(
          txt,
          foundKl,
          foundK ?? (isHeadBox ? 1 : null),
          assignedUnit || hit?.name || docMeta.unitName,
          isHeadBox ? 'Struktur Pimpinan' : ''
        );
      }
    }
  }

  return results;
}

export function parseAnjabWorksheet(
  ws: XLSX.WorkSheet,
  fileName: string,
  sheetName: string,
  assignedUnit?: string | null,
  sourceFolder = ''
): AnjabPreviewItem[] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: true,
  });
  if (!matrix || matrix.length === 0) return [];

  const templateRow = findTemplate6ColHeaderRow(matrix);
  if (templateRow !== -1) {
    return parseTemplate6ColSheet(matrix, templateRow, fileName, sourceFolder, sheetName, assignedUnit);
  }

  // Try adaptive Peta Jabatan Lampiran II parser for multi-column & 2-3 column map sheets
  const petaItems = parsePetaJabatanSheet(matrix, fileName, sheetName, assignedUnit, sourceFolder);
  if (petaItems.length >= 1) {
    return petaItems;
  }

  const merges = ((ws['!merges'] as MergeRange[] | undefined) || []).map((m) => ({
    s: { r: m.s.r, c: m.s.c },
    e: { r: m.e.r, c: m.e.c },
  }));

  // 1. Adaptive keyword detection anywhere in sheet
  const rawJabatan = findKeywordValue(
    matrix,
    merges,
    (norm) =>
      norm.includes('NAMA JABATAN') ||
      (norm === 'JABATAN' && !norm.includes('KELAS JABATAN')),
    /^(NAMA JABATAN|JABATAN)$/
  );

  const rawKelas = findKeywordValue(
    matrix,
    merges,
    (norm) => norm.includes('KELAS JABATAN') || norm === 'KL' || norm === 'KELAS JAB',
    /^(KELAS JABATAN|KELAS JAB|KL)$/
  );

  const rawUnit = findKeywordValue(
    matrix,
    merges,
    (norm) =>
      norm.includes('UNIT KERJA') ||
      norm.includes('UNIT ORGANISASI') ||
      norm.includes('SATUAN KERJA') ||
      norm === 'PUSKESMAS' ||
      norm === 'INSTANSI',
    /^(UNIT KERJA|UNIT ORGANISASI|SATUAN KERJA|PUSKESMAS|INSTANSI)$/
  );

  const rawKodeJabatan = findKeywordValue(
    matrix,
    merges,
    (norm) => norm.includes('KODE JABATAN') || norm === 'KODE JAB',
    /^(KODE JABATAN|KODE JAB)$/
  );

  const rawIkhtisar = findKeywordValue(
    matrix,
    merges,
    (norm) => norm.includes('IKHTISAR JABATAN') || norm === 'IKHTISAR',
    /^(IKHTISAR JABATAN|IKHTISAR)$/
  );

  const taskHeader = detectTaskTableHeader(matrix, merges);
  const rekapValue = findRekapKebutuhanValue(
    matrix,
    taskHeader?.colKebutuhan ?? -1,
    taskHeader ? taskHeader.headerEndRow + 1 : 0
  );

  // Skip empty/cover/reference sheets that contain no metadata, task table, or recap row
  if (!rawJabatan && !rawKelas && !taskHeader && rekapValue === null) {
    return [];
  }

  const warnings: string[] = [];
  let namaJabatan = rawJabatan;
  if (!namaJabatan) {
    namaJabatan = inferFromNameFallback(sheetName, fileName);
    warnings.push('Label "NAMA JABATAN" tidak ditemukan; nama diambil dari judul sheet/file.');
  }

  const parsedKelas = parseKelasNumber(rawKelas);
  const kelasJabatan = parsedKelas ?? estimateKelasJabatan(namaJabatan);
  if (parsedKelas === null) {
    warnings.push(`Label "KELAS JABATAN" kosong/strip; estimasi otomatis KL ${kelasJabatan}.`);
  }

  // Unit priority: cell UNIT KERJA -> folder path -> sheet name -> filename -> Jabatan text
  let matchedUnit = rawUnit ? findUnitOptionByName(rawUnit) : undefined;
  if (!matchedUnit && sourceFolder) matchedUnit = findUnitOptionByName(sourceFolder);
  if (!matchedUnit) matchedUnit = findUnitOptionByName(sheetName);
  if (!matchedUnit) matchedUnit = findUnitOptionByName(fileName);
  if (!matchedUnit && namaJabatan) matchedUnit = findUnitOptionByName(namaJabatan);
  const resolvedUnitName = assignedUnit || matchedUnit?.name || '';
  if (!resolvedUnitName) {
    warnings.push('Unit Kerja belum terdeteksi otomatis; silakan pilih dari dropdown.');
  }

  // 2. Task rows workload summation + time unit inference
  let totalDesimal = 0;
  let totalFromKebutuhanCol = 0;
  let taskCount = 0;
  let timeUnit: AnjabTimeUnit = taskHeader?.timeUnit || 'MENIT';
  let abkSource: AnjabPreviewItem['abkSource'] = 'kosong';
  const extractedTasks: AnjabTaskRow[] = [];

  if (taskHeader) {
    let explicitUnit = taskHeader.explicitUnitFound;
    if (!explicitUnit) {
      const inferred = inferTimeUnitFromWaktuEfektif(
        matrix,
        taskHeader.colWaktuEfektif,
        taskHeader.headerEndRow
      );
      if (inferred) {
        timeUnit = inferred;
        explicitUnit = true;
      }
    }
    const divisor = timeUnit === 'JAM' ? 1250 : 75000;
    if (!explicitUnit) {
      warnings.push('Satuan waktu (MENIT/JAM) tidak eksplisit; memakai default MENIT (/ 75.000).');
    }

    for (let r = taskHeader.headerEndRow + 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const rowNonEmptyText = row.map(cleanText).filter((c) => !isSeparatorOrEmpty(c));
      if (rowNonEmptyText.length === 0) continue;

      const uraianText = cleanText(row[taskHeader.colUraian]);
      const normUraian = normKey(uraianText);
      const firstCellNorm = normKey(row[0]);
      const secondCellNorm = normKey(row[1]);

      if (
        isSummaryRowText(normUraian) ||
        isSummaryRowText(firstCellNorm) ||
        isSummaryRowText(secondCellNorm)
      ) {
        break;
      }

      if (isSeparatorOrEmpty(uraianText)) continue;

      const hasil = parseSmartNumber(row[taskHeader.colHasil]);
      const waktu = parseSmartNumber(row[taskHeader.colWaktu]);
      const kebCell =
        taskHeader.colKebutuhan !== -1 ? parseSmartNumber(row[taskHeader.colKebutuhan]) : 0;
      const satuanHasilText =
        taskHeader.colSatuanHasil !== -1 && taskHeader.colSatuanHasil !== taskHeader.colHasil
          ? cleanText(row[taskHeader.colSatuanHasil])
          : 'Dokumen/Layanan';

      if (hasil <= 0 && waktu <= 0 && kebCell <= 0) continue;

      if (hasil > 0 && waktu > 0) {
        totalDesimal += (hasil * waktu) / divisor;
      }
      if (kebCell > 0 && kebCell <= 100) {
        totalFromKebutuhanCol += kebCell;
      }
      taskCount++;
      extractedTasks.push({
        id: `imp-task-${taskCount}`,
        uraian: uraianText,
        hasilKerja: satuanHasilText || 'Dokumen/Layanan',
        jumlahHasil: hasil,
        waktuPenyelesaian: waktu,
      });
    }

    if (totalDesimal > 0) {
      abkSource = 'hitung_tugas';
    } else if (totalFromKebutuhanCol > 0) {
      totalDesimal = totalFromKebutuhanCol;
      abkSource = 'rekap_baris';
    } else if (rekapValue !== null && rekapValue > 0) {
      totalDesimal = rekapValue;
      abkSource = 'rekap_baris';
    } else if (taskCount === 0) {
      warnings.push('Header tabel tugas terbaca, tetapi belum ada baris tugas bernilai Hasil & Waktu.');
    }
  } else if (rekapValue !== null && rekapValue > 0) {
    totalDesimal = rekapValue;
    abkSource = 'rekap_baris';
  } else {
    warnings.push('Header tabel TUGAS POKOK/URAIAN maupun baris rekap KEBUTUHAN PEGAWAI tidak ditemukan.');
  }

  const roundedDesimal = Math.round(totalDesimal * 10000) / 10000;
  const pembulatanAbk = Math.max(0, Math.min(1000, Math.round(totalDesimal)));

  return [
    {
      previewId: `prev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sourceFileName: fileName,
      sourceFolder,
      sheetName,
      mode: 'anjab',
      namaJabatan,
      unitName: resolvedUnitName,
      kelasJabatan,
      totalDesimal: roundedDesimal,
      rekapKebutuhan: rekapValue,
      abkSource,
      pembulatanAbk,
      kuotaKemenkes: 0,
      timeUnit,
      taskCount,
      status: warnings.length > 0 ? 'warning' : 'valid',
      warnings,
      include: true,
      ...(extractedTasks.length > 0 ? { extractedTasks } : {}),
      ...(rawIkhtisar ? { extractedIkhtisar: rawIkhtisar } : {}),
      ...(rawKodeJabatan ? { extractedKodeJabatan: rawKodeJabatan } : {}),
    },
  ];
}

export async function parseAnjabWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  assignedUnit?: string | null,
  sourceFolder = ''
): Promise<ParseAnjabFilesResult> {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const items: AnjabPreviewItem[] = [];
  let skippedSheets = 0;

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) {
      skippedSheets++;
      continue;
    }
    const sheetItems = parseAnjabWorksheet(ws, fileName, sheetName, assignedUnit, sourceFolder);
    if (sheetItems.length === 0) {
      skippedSheets++;
    } else {
      items.push(...sheetItems);
    }
  }

  return { items, skippedSheets, failedFiles: [] };
}

export async function parseAnjabFiles(
  files: File[],
  assignedUnit?: string | null,
  onProgress?: (done: number, total: number, currentFile: string) => void
): Promise<ParseAnjabFilesResult> {
  const eligibleFiles = files.filter((f) => {
    const lower = f.name.toLowerCase();
    if (lower.startsWith('~$')) return false; // skip Excel temp lock files
    return lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv');
  });

  const items: AnjabPreviewItem[] = [];
  const failedFiles: FailedAnjabFile[] = [];
  let skippedSheets = 0;

  for (let i = 0; i < eligibleFiles.length; i++) {
    const file = eligibleFiles[i];
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const sourceFolder = relPath.includes('/')
      ? relPath.slice(0, relPath.lastIndexOf('/'))
      : '';

    onProgress?.(i + 1, eligibleFiles.length, file.name);
    try {
      const buffer = await file.arrayBuffer();
      const res = await parseAnjabWorkbookBuffer(buffer, file.name, assignedUnit, sourceFolder);
      items.push(...res.items);
      skippedSheets += res.skippedSheets;
    } catch (err) {
      failedFiles.push({
        fileName: relPath || file.name,
        reason:
          err instanceof Error && err.message
            ? err.message
            : 'Berkas rusak, terenkripsi, atau bukan format Excel/CSV yang valid.',
      });
    }

    // Yield periodically so large batches (211 files) stay smooth in UI
    if ((i + 1) % 8 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return { items, skippedSheets, failedFiles };
}

/**
 * Computes real-time gap vs Master Pegawai (excluding active Tubel) and Renbut proposal
 * for a preview row before saving.
 */
export function computePreviewReconciliation(
  item: AnjabPreviewItem,
  employees: Employee[],
  existingPositions: AbkPosition[],
  cutOffDate: string
): PreviewReconciliation {
  const cleanUnit = item.unitName.trim().toLowerCase();
  const cleanJab = normalizeJabatan(item.namaJabatan);

  let eksistingAktif = 0;
  let jumlahTubel = 0;
  if (cleanUnit && cleanJab) {
    for (const emp of employees) {
      if (emp.tempatBertugas.trim().toLowerCase() !== cleanUnit) continue;
      if (normalizeJabatan(emp.jabatan) !== cleanJab) continue;
      if (isTubelActive(emp, cutOffDate)) jumlahTubel++;
      else eksistingAktif++;
    }
  }

  const matched = cleanUnit && cleanJab
    ? existingPositions.find(
        (p) =>
          p.unitName.trim().toLowerCase() === cleanUnit &&
          normalizeJabatan(p.jabatan) === cleanJab
      )
    : undefined;

  const nextAbk = Math.max(0, Math.round(Number(item.pembulatanAbk) || 0));
  const nextKl = Math.max(1, Math.min(20, Math.round(Number(item.kelasJabatan) || 7)));
  const selisih = eksistingAktif - nextAbk;
  const effectiveKuota =
    item.mode === 'template_6kolom' || item.kuotaKemenkes > 0
      ? Math.max(0, Math.round(Number(item.kuotaKemenkes) || 0))
      : matched?.kuotaKemenkes || 0;
  const usulanRenbut = computeUsulanFormasi(selisih, effectiveKuota);

  const changeStatus: PreviewReconciliation['changeStatus'] = !matched
    ? 'baru'
    : matched.kelasJabatan !== nextKl || matched.standarAbk !== nextAbk
      ? 'berubah'
      : 'sama';

  return {
    eksistingAktif,
    jumlahTubel,
    selisih,
    effectiveKuota,
    usulanRenbut,
    isUpdate: Boolean(matched),
    oldKelas: matched?.kelasJabatan,
    oldAbk: matched?.standarAbk,
    changeStatus,
  };
}

/**
 * Merges verified preview items into existing AbkPosition[] by (unitName, normalizeJabatan),
 * updating existing matching rows and appending new ones without removing other units' rows.
 */
export function mergeAnjabItemsIntoAbk(
  existingPositions: AbkPosition[],
  items: AnjabPreviewItem[]
): { positions: AbkPosition[]; touchedPositions: AbkPosition[] } {
  const next = [...existingPositions];
  const touched: AbkPosition[] = [];

  for (const item of items) {
    if (!item.include) continue;
    const cleanUnit = item.unitName.trim();
    const cleanJab = item.namaJabatan.trim();
    if (!cleanUnit || !cleanJab) continue;

    const unitMeta = ALL_ABK_UNIT_OPTIONS.find(
      (u) => u.name.toLowerCase() === cleanUnit.toLowerCase()
    );
    const targetUnitName = unitMeta ? unitMeta.name : cleanUnit;
    const targetUnitId = unitMeta ? unitMeta.id : buildAutoAbkId(targetUnitName, 'unit');
    const targetCluster = unitMeta ? unitMeta.cluster : getEmployeeCluster(targetUnitName);
    const targetNormJab = normalizeJabatan(cleanJab);

    const existingIdx = next.findIndex(
      (p) =>
        p.unitName.trim().toLowerCase() === targetUnitName.toLowerCase() &&
        normalizeJabatan(p.jabatan) === targetNormJab
    );

    const kelas = Math.max(1, Math.min(20, Number(item.kelasJabatan) || 7));
    const standar = Math.max(0, Math.min(1000, Math.round(Number(item.pembulatanAbk) || 0)));
    const kuota = Math.max(0, Math.min(1000, Math.round(Number(item.kuotaKemenkes) || 0)));

    if (existingIdx !== -1) {
      const prev = next[existingIdx];
      const nextKuota =
        item.mode === 'template_6kolom' || kuota > 0 ? kuota : prev.kuotaKemenkes;
      const updated: AbkPosition = {
        ...prev,
        jabatan: cleanJab,
        kelasJabatan: kelas,
        standarAbk: standar,
        kuotaKemenkes: nextKuota,
        usulanFormasi: Math.min(1000, computeUsulanFormasi(0 - standar, nextKuota)),
      };
      next[existingIdx] = updated;
      touched.push(updated);
    } else {
      const created: AbkPosition = {
        id: buildAutoAbkId(targetUnitName, cleanJab),
        unitId: targetUnitId,
        unitName: targetUnitName,
        cluster: targetCluster,
        jabatan: cleanJab,
        kelasJabatan: kelas,
        standarAbk: standar,
        kuotaKemenkes: kuota,
        usulanFormasi: Math.max(0, standar - kuota),
      };
      next.push(created);
      touched.push(created);
    }
  }

  return { positions: next, touchedPositions: touched };
}

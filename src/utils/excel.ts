import * as XLSX from 'xlsx';
import { AbkPosition, Employee } from '../types';
import {
  calculateAgeYears,
  ComputedAbkRow,
  estimateBaseSalary,
  formatIndoDate,
  getBupDate,
  getEmployeeCluster,
  normalizeGolonganInput,
  PANGKAT_BY_GOLONGAN,
  parseUniversalDate,
  sortDuk,
} from './calculations';
import { findUnitByName, findUnitOptionByName } from '../data/units';
import { computeMkgYears } from '../data/salaryTables';

/**
 * Parses Rupiah / Excel salary strings accurately by stripping trailing
 * 1–2 digit decimals (e.g., ",00", ".00", ",-") before removing thousand separators.
 */
export function parseSalaryNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 0 ? Math.round(raw) : 0;
  }
  const s = String(raw ?? '').trim();
  if (!s || s === '-') return 0;
  let cleaned = s
    .replace(/^(?:rp|idr)\.?\s*/i, '')
    .replace(/[,./]\s*-\s*$/, '')
    .trim();
  cleaned = cleaned.replace(/[.,]\d{1,2}$/, '');
  const digitsOnly = cleaned.replace(/[^0-9]/g, '');
  if (!digitsOnly) return 0;
  const num = Number(digitsOnly);
  return Number.isFinite(num) ? num : 0;
}

/** Standard 22-column Master Pegawai headers (including NIK, NPWP, Umur, SK Gaji Berkala, split Tubel & split SPPT) */
export const STANDARD_MASTER_HEADERS = [
  'No',
  'Nama Pegawai',
  'Tanggal Lahir',
  'Umur (Th)',
  'Jenis Kelamin',
  'NIP',
  'NIK',
  'NPWP',
  'Pangkat',
  'Gol.Ruang',
  'Jabatan',
  'SK Gaji Berkala',
  'Pendidikan',
  'Jurusan',
  'TMT CPNS/PPPK',
  'Tugas Belajar (Tanggal Mulai)',
  'Tugas Belajar (Tanggal Selesai)',
  'SPPT (Tanggal SPPT)',
  'SPPT (Asal OPD/UPTD)',
  'Tempat Bertugas',
  'Keterangan',
  'Status Kepegawaian',
];

/** Legacy 16-column headers preserved for backward compatibility */
export const STANDARD_16_HEADERS = [
  'No',
  'Nama Pegawai',
  'Tanggal Lahir',
  'Jenis Kelamin',
  'NIP',
  'Pangkat',
  'Gol.Ruang',
  'Jabatan',
  'Pendidikan',
  'Jurusan',
  'TMT CPNS/PPPK',
  'Tugas Belajar (Mulai & Selesai)',
  'SPPT (Tanggal & Asal Puskesmas)',
  'Tempat Bertugas',
  'Keterangan',
  'Status Kepegawaian',
];

/** Exact 6 standard mandatory column headers for Peta Jabatan & Renbut */
export const STANDARD_ABK_6_HEADERS = [
  'NO',
  'UNIT KERJA',
  'NAMA JABATAN',
  'KL',
  'ABK (K)',
  'REKOM KEMENKES',
];

function splitTubelCell(raw: string): { mulai: string; selesai: string } {
  if (!raw || raw.trim() === '-') return { mulai: '', selesai: '' };
  const parts = raw.split(/\s*(?:s\.?d\.?|sampai|–|—|\||\/sd\/)\s*/i);
  if (parts.length >= 2) {
    return {
      mulai: parseUniversalDate(parts[0]),
      selesai: parseUniversalDate(parts[1]),
    };
  }
  const single = parseUniversalDate(raw);
  return { mulai: single, selesai: '' };
}

function splitSpptCell(raw: string): { tanggal: string; asal: string } {
  if (!raw || raw.trim() === '-') return { tanggal: '', asal: '' };
  const parts = raw.split(/\s*[|;•–]\s*|\s+dari\s+/i);
  if (parts.length >= 2) {
    const tgl = parseUniversalDate(parts[0]);
    if (tgl) return { tanggal: tgl, asal: parts.slice(1).join(' ').trim() };
    const tgl2 = parseUniversalDate(parts[1]);
    if (tgl2) return { tanggal: tgl2, asal: parts[0].trim() };
  }
  const onlyDate = parseUniversalDate(raw);
  if (onlyDate) return { tanggal: onlyDate, asal: '' };
  return { tanggal: '', asal: raw.trim() };
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function stripInstructionNotes(raw: string): string {
  return String(raw || '')
    .replace(/\(\s*\*[^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isInstructionNoteOnly(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  return /^\(\s*\*[^)]*\)?$/.test(trimmed) || trimmed.startsWith('(*');
}

function cleanIdText(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/^'+/, '')
    .replace(/\s+/g, '');
  if (!s || s === '-') return '';
  return s;
}

function normalizePendidikanInput(raw: string): string {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s || s === '-') return '';
  const compact = s.toUpperCase().replace(/[\s.-]+/g, '');
  if (compact === 'DIII' || compact === 'DIPLOMAIII' || compact === 'DIPLOMA3') return 'D3';
  if (compact === 'DIV' || compact === 'DIPLOMAIV' || compact === 'DIPLOMA4') return 'D4';
  if (compact === 'DII' || compact === 'DIPLOMAII' || compact === 'DIPLOMA2') return 'D2';
  if (compact === 'DI' || compact === 'DIPLOMAI' || compact === 'DIPLOMA1') return 'D1';
  if (compact === 'S1' || compact === 'STRATA1' || compact === 'SARJANA') return 'S1';
  if (compact === 'S2' || compact === 'STRATA2' || compact === 'MAGISTER') return 'S2';
  if (compact === 'S3' || compact === 'STRATA3' || compact === 'DOKTOR') return 'S3';
  if (compact === 'D3' || compact === 'D4' || compact === 'D2' || compact === 'D1') return compact;
  return s;
}

function findGolonganByPangkat(pangkatRaw: string): string {
  const norm = String(pangkatRaw || '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm || norm === '-') return '';
  for (const [gol, pang] of Object.entries(PANGKAT_BY_GOLONGAN)) {
    const pNorm = pang.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
    if (pNorm === norm) return gol;
  }
  return '';
}

function inferFromNip18(nipDigits: string): {
  tanggalLahir: string;
  tmtCpns: string;
  jenisKelamin: 'L' | 'P' | '';
} {
  if (!/^\d{18}$/.test(nipDigits)) {
    return { tanggalLahir: '', tmtCpns: '', jenisKelamin: '' };
  }
  const by = Number(nipDigits.slice(0, 4));
  const bm = Number(nipDigits.slice(4, 6));
  const bd = Number(nipDigits.slice(6, 8));
  let tanggalLahir = '';
  if (by >= 1945 && by <= 2012 && bm >= 1 && bm <= 12 && bd >= 1 && bd <= 31) {
    const candidate = `${String(by).padStart(4, '0')}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
    tanggalLahir = parseUniversalDate(candidate);
  }

  const ty = Number(nipDigits.slice(8, 12));
  const tm = Number(nipDigits.slice(12, 14));
  let tmtCpns = '';
  if (ty >= 1970 && ty <= 2035 && tm >= 1 && tm <= 12) {
    tmtCpns = `${String(ty).padStart(4, '0')}-${String(tm).padStart(2, '0')}-01`;
  }

  const sexCode = nipDigits[14];
  const jenisKelamin = sexCode === '2' ? 'P' : sexCode === '1' ? 'L' : '';
  return { tanggalLahir, tmtCpns, jenisKelamin };
}

function formatUnitDisplay(rawUnit: string): string {
  const cleaned = String(rawUnit || '').trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '-') return '';
  const optionHit = findUnitOptionByName(cleaned);
  if (optionHit) return optionHit.name;
  const directHit = findUnitByName(cleaned);
  if (directHit) return directHit.name;

  // Convert ALL CAPS unit strings like "PUSKESMAS BAUMATA" into clean Title Case while preserving acronyms
  if (cleaned === cleaned.toUpperCase()) {
    const acronyms = new Set(['UPTD', 'OPD', 'P2P', 'KB', 'KS', 'SDK', 'PEP', 'JF', 'RSUD', 'TU', 'P2KB']);
    return cleaned
      .split(' ')
      .map((w) => (acronyms.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
      .join(' ');
  }
  return cleaned;
}

type CanonicalEmployeeField =
  | 'no'
  | 'nama'
  | 'tanggalLahir'
  | 'umur'
  | 'jenisKelamin'
  | 'nip'
  | 'nik'
  | 'npwp'
  | 'pangkat'
  | 'golRuang'
  | 'jabatan'
  | 'tmtKgb'
  | 'pendidikan'
  | 'jurusan'
  | 'tmtCpns'
  | 'tubelCombined'
  | 'tubelMulai'
  | 'tubelSelesai'
  | 'spptCombined'
  | 'spptTanggal'
  | 'spptAsal'
  | 'tempatBertugas'
  | 'keterangan'
  | 'statusKepegawaian'
  | 'tmtPangkat'
  | 'strBerlakuSampai'
  | 'kontrakBerakhir'
  | 'gajiPokok'
  | 'telepon';

function classifyColumnHeader(topRaw: string, subRaw = ''): CanonicalEmployeeField | null {
  const topClean = stripInstructionNotes(topRaw);
  const subClean = isInstructionNoteOnly(subRaw) ? '' : stripInstructionNotes(subRaw);
  const combinedRaw = [topClean, subClean].filter(Boolean).join(' ').trim();
  if (!combinedRaw) return null;

  const topNorm = normalizeHeader(topClean);
  const subNorm = normalizeHeader(subClean);
  const norm = normalizeHeader(combinedRaw);
  if (!norm) return null;

  // Subheader-aware combined checks FIRST (prevents collision with generic parent/sub words)
  if (
    (topNorm.includes('tugasbelajar') || topNorm.includes('tubel')) &&
    (subNorm.includes('mulai') || norm.includes('mulai')) &&
    !norm.includes('selesai')
  ) {
    return 'tubelMulai';
  }
  if (
    (topNorm.includes('tugasbelajar') || topNorm.includes('tubel')) &&
    (subNorm.includes('selesai') || subNorm.includes('akhir') || norm.includes('selesai')) &&
    !norm.includes('mulai')
  ) {
    return 'tubelSelesai';
  }
  if (
    (topNorm.includes('tugasbelajar') || topNorm.includes('tubel')) &&
    norm.includes('mulai') &&
    norm.includes('selesai')
  ) {
    return 'tubelCombined';
  }
  if (
    topNorm.includes('sppt') &&
    (subNorm.includes('tanggal') || subNorm.includes('tgl') || norm === 'sppttanggalsppt' || norm === 'sppttanggal')
  ) {
    return 'spptTanggal';
  }
  if (
    topNorm.includes('sppt') &&
    (subNorm.includes('asal') || subNorm.includes('opd') || subNorm.includes('uptd') || subNorm.includes('puskesmas')) &&
    !subNorm.includes('tanggal')
  ) {
    return 'spptAsal';
  }
  if (topNorm.includes('sppt') && (norm.includes('asal') || norm.includes('tanggal')) && norm.includes('puskesmas')) {
    return 'spptCombined';
  }

  // Exact & specific single-row aliases
  if (norm === 'no' || norm === 'nomor' || norm === 'nourut') return 'no';
  if (norm === 'namapegawai' || norm === 'namalengkap' || norm === 'namaasn' || norm === 'nama') {
    return 'nama';
  }
  if (norm.includes('jabatan') || norm === 'posisi' || norm === 'profesi') return 'jabatan';
  if (norm.includes('tanggallahir') || norm.includes('tgllahir') || norm === 'ttl' || norm === 'dob') {
    return 'tanggalLahir';
  }
  if (norm === 'umur' || norm === 'umurth' || norm === 'usia' || norm === 'usiath' || norm.startsWith('umur')) {
    return 'umur';
  }
  if (norm.includes('jeniskelamin') || norm === 'jk' || norm === 'kelamin' || norm === 'gender') {
    return 'jenisKelamin';
  }
  if (
    norm === 'nik' ||
    norm === 'noktp' ||
    norm === 'ktp' ||
    norm.includes('nomorindukkependudukan') ||
    norm.includes('nikktp')
  ) {
    return 'nik';
  }
  if (norm === 'npwp' || norm === 'nonpwp' || norm === 'nomornpwp') {
    return 'npwp';
  }
  if (
    norm === 'nip' ||
    norm === 'nipppk' ||
    norm === 'nipkode' ||
    norm === 'nipnipppk' ||
    norm === 'nipnipppkkode' ||
    norm === 'nrp' ||
    norm === 'kodepegawai'
  ) {
    return 'nip';
  }
  if (
    norm.includes('gajiberkala') ||
    norm.includes('tmtkgb') ||
    norm === 'kgb' ||
    norm === 'skkgb' ||
    norm === 'kgbterakhir'
  ) {
    return 'tmtKgb';
  }
  if (norm.includes('tmtpangkat')) return 'tmtPangkat';
  if (norm === 'pangkat') return 'pangkat';
  if (norm === 'golruang' || norm === 'gol' || norm === 'golongan' || norm === 'golonganruang') {
    return 'golRuang';
  }
  if (norm === 'pendidikan' || norm.includes('jenjangpendidikan') || norm.includes('pendidikanterakhir')) {
    return 'pendidikan';
  }
  if (norm === 'jurusan' || norm.includes('programstudi') || norm === 'prodi') {
    return 'jurusan';
  }
  if (
    norm.includes('tmtcpns') ||
    norm.includes('tmtpppk') ||
    norm.includes('awalbertugas') ||
    norm === 'tmt' ||
    norm === 'tanggalmasuk'
  ) {
    return 'tmtCpns';
  }
  if (norm === 'tubelmulai' || norm === 'mulaitubel' || norm === 'tanggalmulaitugasbelajar') {
    return 'tubelMulai';
  }
  if (norm === 'tubelselesai' || norm === 'selesaitubel' || norm === 'tanggalselesaitugasbelajar') {
    return 'tubelSelesai';
  }
  if (norm.includes('tugasbelajar') || norm === 'tubel') return 'tubelCombined';
  if (norm === 'sppttanggal' || norm === 'tanggalsppt' || norm === 'tglsppt') return 'spptTanggal';
  if (norm === 'spptasal' || norm === 'asalopduptd' || norm === 'asalopd' || norm === 'asaluptd') {
    return 'spptAsal';
  }
  if (norm.includes('sppt')) return 'spptCombined';
  if (
    norm.includes('tempatbertugas') ||
    norm.includes('asalbidang') ||
    norm.includes('subbagianpusk') ||
    norm.includes('unitkerja') ||
    norm.includes('unitpenempatan') ||
    norm === 'puskesmas' ||
    norm === 'penempatan' ||
    norm === 'lokasi'
  ) {
    return 'tempatBertugas';
  }
  if (norm.includes('statuskepegawaian') || norm === 'statuspegawai' || norm === 'statusasn' || norm === 'status') {
    return 'statusKepegawaian';
  }
  if (norm === 'keterangan' || norm === 'ket' || norm === 'catatan') return 'keterangan';
  if (norm.includes('strberlaku') || norm.includes('masaberlakustr') || norm === 'str') return 'strBerlakuSampai';
  if (norm.includes('kontrakberakhir') || norm.includes('akhirkontrak')) return 'kontrakBerakhir';
  if (norm.includes('gajipokok') || norm === 'gapok' || norm === 'gaji') return 'gajiPokok';
  if (norm === 'telepon' || norm === 'telp' || norm === 'nohp' || norm === 'hp' || norm === 'nowa') {
    return 'telepon';
  }

  // Fallback substring matching
  if (norm.includes('namapegawai') || norm.includes('namalengkap')) return 'nama';
  if (norm.includes('nip')) return 'nip';
  if (norm.includes('pangkat') && !norm.includes('tmt')) return 'pangkat';
  if (norm.includes('golruang') || norm.includes('golongan')) return 'golRuang';
  return null;
}

function getMergedCellOriginText(
  ws: XLSX.WorkSheet,
  r: number,
  c: number
): { text: string; isMerged: boolean } {
  const direct = ws[XLSX.utils.encode_cell({ r, c })];
  const directText = direct && direct.v !== undefined && direct.v !== null ? String(direct.v).trim() : '';
  const merges = ws['!merges'] || [];
  for (const m of merges) {
    if (r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c) {
      const origin = ws[XLSX.utils.encode_cell({ r: m.s.r, c: m.s.c })];
      const originText = origin && origin.v !== undefined && origin.v !== null ? String(origin.v).trim() : '';
      return { text: originText || directText, isMerged: true };
    }
  }
  return { text: directText, isMerged: false };
}

function getSheetCellRawAndText(
  ws: XLSX.WorkSheet,
  r: number,
  c: number
): { raw: unknown; text: string } {
  const cell = ws[XLSX.utils.encode_cell({ r, c })];
  if (!cell || cell.v === undefined || cell.v === null) {
    return { raw: '', text: '' };
  }
  const formatted = typeof cell.w === 'string' ? cell.w.trim() : '';
  if (cell.t === 'n' && formatted && !/[eE][+-]?\d+/.test(formatted) && /^\d+$/.test(formatted.replace(/\s+/g, ''))) {
    return { raw: cell.v, text: formatted };
  }
  return {
    raw: cell.v,
    text: String(cell.v).trim(),
  };
}

interface DetectedSheetLayout {
  sheetName: string;
  ws: XLSX.WorkSheet;
  headerRowIdx: number;
  dataStartRowIdx: number;
  colMap: Partial<Record<CanonicalEmployeeField, number>>;
  maxCol: number;
  maxRow: number;
  score: number;
  formatLabel: string;
}

function detectSheetLayout(ws: XLSX.WorkSheet, sheetName: string): DetectedSheetLayout | null {
  const ref = ws['!ref'];
  if (!ref) return null;
  const range = XLSX.utils.decode_range(ref);
  const maxRow = Math.min(range.e.r, 5000);
  const maxCol = Math.min(range.e.c, 40);
  const scanLimit = Math.min(range.e.r, 25);

  let best: DetectedSheetLayout | null = null;

  for (let r = range.s.r; r <= scanLimit; r++) {
    const topTexts: string[] = [];
    const subTexts: string[] = [];
    let hasVerticalMergeFromRow = false;

    for (let c = 0; c <= maxCol; c++) {
      const topMerged = getMergedCellOriginText(ws, r, c);
      topTexts[c] = topMerged.text;
      const nextCell = r + 1 <= maxRow ? ws[XLSX.utils.encode_cell({ r: r + 1, c })] : undefined;
      subTexts[c] = nextCell && nextCell.v !== undefined && nextCell.v !== null ? String(nextCell.v).trim() : '';
    }

    for (const m of ws['!merges'] || []) {
      if (m.s.r === r && m.e.r > r) {
        hasVerticalMergeFromRow = true;
        break;
      }
    }

    // Inherit unmerged horizontal group header if next row clearly has split subheaders
    const resolvedTop = [...topTexts];
    for (let c = 1; c <= maxCol; c++) {
      if (!resolvedTop[c] && subTexts[c]) {
        const subLower = subTexts[c].toLowerCase();
        const prevTop = (resolvedTop[c - 1] || '').toLowerCase();
        if (
          (prevTop.includes('tugas belajar') || prevTop.includes('tubel')) &&
          (subLower.includes('selesai') || subLower.includes('mulai') || subLower.includes('akhir'))
        ) {
          resolvedTop[c] = resolvedTop[c - 1];
        } else if (
          prevTop.includes('sppt') &&
          (subLower.includes('asal') || subLower.includes('opd') || subLower.includes('uptd') || subLower.includes('tanggal'))
        ) {
          resolvedTop[c] = resolvedTop[c - 1];
        }
      }
    }

    // Detect if row r+1 is a subheader / instruction row
    const subNonEmpty = subTexts.filter(Boolean);
    const hasSubKeywords = subNonEmpty.some((txt) => {
      const low = txt.toLowerCase();
      return (
        isInstructionNoteOnly(txt) ||
        low.includes('tanggal mulai') ||
        low.includes('tanggal selesai') ||
        low.includes('tanggal sppt') ||
        low.includes('asal opd') ||
        low.includes('asal uptd') ||
        low.includes('sesuai sk') ||
        low.includes('tulis tanggal')
      );
    });
    const isTwoRowHeader = hasVerticalMergeFromRow || hasSubKeywords;

    const colMap: Partial<Record<CanonicalEmployeeField, number>> = {};
    for (let c = 0; c <= maxCol; c++) {
      const field = classifyColumnHeader(resolvedTop[c], isTwoRowHeader ? subTexts[c] : '');
      if (field && colMap[field] === undefined) {
        colMap[field] = c;
      }
    }

    const matchedFields = Object.keys(colMap) as CanonicalEmployeeField[];
    const hasNama = colMap.nama !== undefined;
    const score = matchedFields.length + (hasNama ? 5 : 0) + (colMap.nip !== undefined ? 2 : 0) + (colMap.jabatan !== undefined ? 2 : 0);

    if (hasNama && matchedFields.length >= 3) {
      const formatLabel =
        colMap.nik !== undefined || colMap.npwp !== undefined || isTwoRowHeader
          ? 'Format Resmi 21 Kolom / Adaptif Lengkap'
          : matchedFields.length >= 14
            ? 'Format Standar PANDAWA (16 Kolom)'
            : 'Format Adaptif Parsial';

      if (!best || score > best.score) {
        best = {
          sheetName,
          ws,
          headerRowIdx: r,
          dataStartRowIdx: isTwoRowHeader ? r + 2 : r + 1,
          colMap,
          maxCol,
          maxRow,
          score,
          formatLabel,
        };
      }
    }
  }

  return best;
}

export interface ImportResult {
  employees: Employee[];
  skipped: number;
  sheetName: string;
  detectedFormat: string;
  matchedFieldsCount: number;
}

/**
 * Pure workbook parser supporting ALL Master Pegawai Excel/CSV formats:
 * - Standard PANDAWA 16-column & 22-column templates
 * - Official 21-column 2-row merged-header Dinkes/Puskesmas sheets (with NIK, NPWP, UMUR, SK Gaji Berkala, split Tubel & split SPPT)
 * - Partial/custom BKD/SIMPEG/SISDMK spreadsheets with title rows and varied header names
 */
export function parseEmployeesFromWorkbook(
  wb: XLSX.WorkBook,
  startNo: number,
  refDateIso?: string
): ImportResult {
  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('Berkas Excel tidak memiliki sheet yang dapat dibaca.');
  }

  let bestLayout: DetectedSheetLayout | null = null;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const candidate = detectSheetLayout(ws, name);
    if (candidate && (!bestLayout || candidate.score > bestLayout.score)) {
      bestLayout = candidate;
    }
  }

  if (!bestLayout) {
    throw new Error(
      'Header kolom Master Pegawai tidak dikenali pada sheet mana pun. Pastikan minimal memuat kolom Nama Pegawai bersama kolom NIP / NIK / Jabatan / Unit Kerja.'
    );
  }

  const { ws, colMap, dataStartRowIdx, maxRow, sheetName, formatLabel } = bestLayout;

  const getCell = (r: number, field: CanonicalEmployeeField) => {
    const col = colMap[field];
    if (col === undefined) return { raw: '', text: '' };
    return getSheetCellRawAndText(ws, r, col);
  };

  const imported: Employee[] = [];
  let skipped = 0;

  for (let r = dataStartRowIdx; r <= maxRow; r++) {
    const namaCell = getCell(r, 'nama');
    const noCell = getCell(r, 'no');
    const nipCell = getCell(r, 'nip');

    const nama = namaCell.text.replace(/\s+/g, ' ').trim();
    const namaLower = nama.toLowerCase();

    // Skip blank, repeated headers, column-number strips (1 | 2 | 3 | ...), and summary rows
    if (
      !nama ||
      nama === '-' ||
      namaLower === 'nama pegawai' ||
      namaLower === 'nama lengkap' ||
      namaLower === 'nama' ||
      namaLower.startsWith('jumlah') ||
      namaLower.startsWith('total ') ||
      namaLower === 'total' ||
      (/^\d{1,2}$/.test(nama) && /^\d{1,2}$/.test(noCell.text) && /^\d{1,2}$/.test(nipCell.text))
    ) {
      if (nama || noCell.text || nipCell.text) skipped++;
      continue;
    }

    const nipCleaned = cleanIdText(nipCell.text);
    const nipInferred = inferFromNip18(nipCleaned);

    const nikCleaned = cleanIdText(getCell(r, 'nik').text);
    const npwpRaw = String(getCell(r, 'npwp').text || '').trim().replace(/^'+/, '');
    const npwp = npwpRaw === '-' ? '' : npwpRaw;

    const dobCell = getCell(r, 'tanggalLahir');
    let tanggalLahir = parseUniversalDate(dobCell.raw) || parseUniversalDate(dobCell.text) || nipInferred.tanggalLahir;
    if (!tanggalLahir) {
      const umurNum = Number(String(getCell(r, 'umur').text || '').replace(/[^0-9]/g, ''));
      if (Number.isFinite(umurNum) && umurNum >= 17 && umurNum <= 75) {
        const refY = (refDateIso && /^\d{4}/.test(refDateIso) ? Number(refDateIso.slice(0, 4)) : new Date().getUTCFullYear());
        tanggalLahir = `${refY - umurNum}-01-01`;
      } else {
        tanggalLahir = '1990-01-01';
      }
    }

    const rawJk = getCell(r, 'jenisKelamin').text.toUpperCase();
    let jenisKelamin: 'L' | 'P' = 'L';
    if (rawJk.startsWith('P') || rawJk.includes('PEREMPUAN') || rawJk.includes('WANITA')) {
      jenisKelamin = 'P';
    } else if (rawJk.startsWith('L') || rawJk.includes('LAKI') || rawJk.includes('PRIA')) {
      jenisKelamin = 'L';
    } else if (nipInferred.jenisKelamin) {
      jenisKelamin = nipInferred.jenisKelamin;
    }

    const rawGol = getCell(r, 'golRuang').text;
    let golRuang = normalizeGolonganInput(rawGol);
    const rawPangkat = getCell(r, 'pangkat').text;
    if (!golRuang && rawPangkat) {
      golRuang = findGolonganByPangkat(rawPangkat);
    }
    if (!golRuang) {
      golRuang = /^\d{18}$/.test(nipCleaned) ? 'III/a' : '-';
    }

    const pangkat =
      (rawPangkat && rawPangkat !== '-' ? rawPangkat : '') ||
      PANGKAT_BY_GOLONGAN[golRuang] ||
      'Tenaga Kontrak / Non-ASN';

    const jabatan =
      (getCell(r, 'jabatan').text !== '-' ? getCell(r, 'jabatan').text : '') || 'Pelaksana Kesehatan';

    const pendidikan =
      normalizePendidikanInput(getCell(r, 'pendidikan').text) || 'S1';

    const rawJurusan = getCell(r, 'jurusan').text;
    const jurusan = rawJurusan && rawJurusan !== '-' ? rawJurusan : 'Kesehatan Masyarakat';

    const tmtCell = getCell(r, 'tmtCpns');
    const tmtCpns =
      parseUniversalDate(tmtCell.raw) ||
      parseUniversalDate(tmtCell.text) ||
      nipInferred.tmtCpns ||
      '2020-03-01';

    const kgbCell = getCell(r, 'tmtKgb');
    const tmtKgbTerakhir =
      parseUniversalDate(kgbCell.raw) ||
      parseUniversalDate(kgbCell.text) ||
      tmtCpns;

    const pangkatTmtCell = getCell(r, 'tmtPangkat');
    const tmtPangkatTerakhir =
      parseUniversalDate(pangkatTmtCell.raw) ||
      parseUniversalDate(pangkatTmtCell.text) ||
      tmtCpns;

    const tubelCombined = getCell(r, 'tubelCombined').text;
    const tubelParsed = splitTubelCell(tubelCombined);
    const tubelMulaiCell = getCell(r, 'tubelMulai');
    const tubelSelesaiCell = getCell(r, 'tubelSelesai');
    const tubelMulai =
      parseUniversalDate(tubelMulaiCell.raw) ||
      parseUniversalDate(tubelMulaiCell.text) ||
      tubelParsed.mulai;
    const tubelSelesai =
      parseUniversalDate(tubelSelesaiCell.raw) ||
      parseUniversalDate(tubelSelesaiCell.text) ||
      tubelParsed.selesai;

    const spptCombined = getCell(r, 'spptCombined').text;
    const spptParsed = splitSpptCell(spptCombined);
    const spptTanggalCell = getCell(r, 'spptTanggal');
    const spptAsalRaw = getCell(r, 'spptAsal').text;
    const spptTanggal =
      parseUniversalDate(spptTanggalCell.raw) ||
      parseUniversalDate(spptTanggalCell.text) ||
      spptParsed.tanggal;
    const spptAsal =
      (spptAsalRaw && spptAsalRaw !== '-' ? formatUnitDisplay(spptAsalRaw) || spptAsalRaw : '') ||
      spptParsed.asal;

    const rawUnit = getCell(r, 'tempatBertugas').text;
    const tempatBertugas = formatUnitDisplay(rawUnit) || 'Sekretariat (Umum dan Kepegawaian)';

    const rawKet = getCell(r, 'keterangan').text;
    const keterangan = rawKet === '-' ? '' : rawKet;

    const statusRaw = getCell(r, 'statusKepegawaian').text.toUpperCase();
    const combinedRoleHint = `${statusRaw} ${pangkat} ${jabatan} ${keterangan}`.toUpperCase();
    let statusKepegawaian: Employee['statusKepegawaian'] = 'PNS';
    if (
      statusRaw.includes('PPPK') ||
      ['V', 'VII', 'IX', 'X'].includes(golRuang) ||
      combinedRoleHint.includes('PPPK')
    ) {
      statusKepegawaian = 'PPPK';
    } else if (statusRaw.includes('CPNS') || combinedRoleHint.includes('CPNS')) {
      statusKepegawaian = 'CPNS';
    } else if (
      statusRaw.includes('NON') ||
      statusRaw.includes('KONTRAK') ||
      statusRaw.includes('HONOR') ||
      combinedRoleHint.includes('TENAGA KONTRAK') ||
      combinedRoleHint.includes('HONORER') ||
      (!nipCleaned && (golRuang === '-' || !golRuang))
    ) {
      statusKepegawaian = 'Non-ASN';
    }

    const strCell = getCell(r, 'strBerlakuSampai');
    const strBerlakuSampai =
      parseUniversalDate(strCell.raw) || parseUniversalDate(strCell.text) || '';

    const kontrakCell = getCell(r, 'kontrakBerakhir');
    const kontrakBerakhir =
      parseUniversalDate(kontrakCell.raw) ||
      parseUniversalDate(kontrakCell.text) ||
      (statusKepegawaian === 'PPPK' ? '2027-06-30' : '');

    const gajiCell = getCell(r, 'gajiPokok');
    const rawGaji =
      typeof gajiCell.raw === 'number'
        ? parseSalaryNumber(gajiCell.raw)
        : parseSalaryNumber(gajiCell.text);
    const mkgRefDate = refDateIso || new Date().toISOString().slice(0, 10);
    const mkgYears = tmtCpns ? computeMkgYears(tmtCpns, mkgRefDate) ?? 0 : 0;
    const gajiPokok =
      Number.isFinite(rawGaji) && rawGaji >= 500000
        ? Math.min(100000000, rawGaji)
        : estimateBaseSalary(golRuang, statusKepegawaian, mkgYears);

    const teleponRaw = cleanIdText(getCell(r, 'telepon').text);
    const is60 = /dokter|kepala dinas|sekretaris|kepala bidang|madya|utama/i.test(jabatan);

    imported.push({
      id: `imp-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      no: startNo + imported.length,
      nama,
      tanggalLahir,
      jenisKelamin,
      nip: nipCleaned || '-',
      nik: nikCleaned,
      npwp,
      pangkat,
      golRuang,
      jabatan,
      pendidikan,
      jurusan,
      tmtCpns,
      tubelMulai,
      tubelSelesai,
      spptTanggal,
      spptAsal,
      tempatBertugas,
      keterangan,
      statusKepegawaian,
      bupAge: is60 ? 60 : 58,
      tmtKgbTerakhir,
      tmtPangkatTerakhir,
      strBerlakuSampai,
      kontrakBerakhir,
      gajiPokok,
      telepon: teleponRaw,
    });
  }

  return {
    employees: imported,
    skipped,
    sheetName,
    detectedFormat: formatLabel,
    matchedFieldsCount: Object.keys(colMap).length,
  };
}

/**
 * Adaptive Master Pegawai Excel/CSV Importer.
 * Accepts official 21-column 2-row merged Dinkes sheets, PANDAWA 16/22-column templates,
 * and partial BKD/SIMPEG spreadsheets while auto-filling derived operational fields.
 */
export async function importEmployeesFromExcel(
  file: File,
  startNo: number,
  refDateIso?: string
): Promise<ImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseEmployeesFromWorkbook(wb, startNo, refDateIso);
}

/** Exports Master Pegawai using complete 22-column template (including NIK, NPWP, Umur, SK Gaji Berkala, split Tubel & split SPPT) */
export function exportEmployeesRoundTrip(
  employees: Employee[],
  filename?: string,
  cutOffDate?: string
): void {
  const rows = employees.map((e, i) => ({
    No: i + 1,
    'Nama Pegawai': e.nama,
    'Tanggal Lahir': e.tanggalLahir,
    'Umur (Th)': calculateAgeYears(e.tanggalLahir, cutOffDate) ?? '-',
    'Jenis Kelamin': e.jenisKelamin,
    NIP: e.nip,
    NIK: e.nik || '-',
    NPWP: e.npwp || '-',
    Pangkat: e.pangkat,
    'Gol.Ruang': e.golRuang,
    Jabatan: e.jabatan,
    'SK Gaji Berkala': e.tmtKgbTerakhir || '-',
    Pendidikan: e.pendidikan,
    Jurusan: e.jurusan,
    'TMT CPNS/PPPK': e.tmtCpns,
    'Tugas Belajar (Tanggal Mulai)': e.tubelMulai || '-',
    'Tugas Belajar (Tanggal Selesai)': e.tubelSelesai || '-',
    'SPPT (Tanggal SPPT)': e.spptTanggal || '-',
    'SPPT (Asal OPD/UPTD)': e.spptAsal || '-',
    'Tempat Bertugas': e.tempatBertugas,
    Keterangan: e.keterangan || '-',
    'Status Kepegawaian': e.statusKepegawaian,
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: STANDARD_MASTER_HEADERS });
  ws['!cols'] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 18 },
    { wch: 20 },
    { wch: 10 },
    { wch: 28 },
    { wch: 16 },
    { wch: 12 },
    { wch: 22 },
    { wch: 15 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 26 },
    { wch: 34 },
    { wch: 22 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master Pegawai');
  XLSX.writeFile(wb, filename || `PANDAWA_Master_Pegawai_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Downloads official Master Pegawai template matching the 22-column format */
export function downloadExcelTemplate(): void {
  const sample = [
    {
      No: 1,
      'Nama Pegawai': 'dr. Yosef Bria Seran',
      'Tanggal Lahir': '1988-05-14',
      'Umur (Th)': calculateAgeYears('1988-05-14') ?? 38,
      'Jenis Kelamin': 'L',
      NIP: '198805142015031002',
      NIK: '5301011405880001',
      NPWP: '765432109876000',
      Pangkat: 'Penata Tk. I',
      'Gol.Ruang': 'III/d',
      Jabatan: 'Dokter Ahli Muda',
      'SK Gaji Berkala': '2025-03-01',
      Pendidikan: 'S1 Profesi',
      Jurusan: 'Kedokteran Umum',
      'TMT CPNS/PPPK': '2015-03-01',
      'Tugas Belajar (Tanggal Mulai)': '-',
      'Tugas Belajar (Tanggal Selesai)': '-',
      'SPPT (Tanggal SPPT)': '-',
      'SPPT (Asal OPD/UPTD)': '-',
      'Tempat Bertugas': 'Puskesmas Oesao',
      Keterangan: 'Format baku impor PANDAWA DinkesP2KB (mendukung semua format Dinkes/Puskesmas)',
      'Status Kepegawaian': 'PNS',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: STANDARD_MASTER_HEADERS });
  ws['!cols'] = STANDARD_MASTER_HEADERS.map(() => ({ wch: 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Master Pegawai');
  XLSX.writeFile(wb, 'Template_Impor_PANDAWA_DINKESP2KB.xlsx');
}

/** Exports official Daftar Urut Kepangkatan (DUK) */
export function exportDukExcel(employees: Employee[]): void {
  const sorted = sortDuk(employees.filter((e) => e.statusKepegawaian !== 'Non-ASN'));
  const rows = sorted.map((e, i) => ({
    'No Urut': i + 1,
    Nama: e.nama,
    NIP: e.nip,
    Pangkat: e.pangkat,
    'Gol.Ruang': e.golRuang,
    'TMT Pangkat': formatIndoDate(e.tmtPangkatTerakhir || e.tmtCpns),
    Jabatan: e.jabatan,
    'TMT CPNS/PPPK': formatIndoDate(e.tmtCpns),
    Pendidikan: `${e.pendidikan} - ${e.jurusan}`,
    'Tanggal Lahir': formatIndoDate(e.tanggalLahir),
    'Proyeksi BUP': formatIndoDate(getBupDate(e)),
    'Unit Kerja': e.tempatBertugas,
    Klaster: getEmployeeCluster(e.tempatBertugas),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = Object.keys(rows[0] || {}).map(() => ({ wch: 20 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DUK Resmi');
  XLSX.writeFile(wb, `DUK_DINKESP2KB_Kupang_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Exports multi-sheet Peta Jabatan, ABK & Renbut SDMK */
export function exportAbkMultiSheet(rows: ComputedAbkRow[], _rawPositions: AbkPosition[]): void {
  const wb = XLSX.utils.book_new();
  const buildSheet = (subset: ComputedAbkRow[]) =>
    XLSX.utils.json_to_sheet(
      subset.map((r, idx) => ({
        No: idx + 1,
        'Unit Kerja': r.unitName,
        Klaster: r.cluster,
        'Nama Jabatan': r.jabatan,
        'Kelas Jabatan': `KL ${r.kelasJabatan}`,
        'Eksisting Aktif (B)': r.eksistingAktif,
        'Tugas Belajar (Dikecualikan)': r.jumlahTubel,
        'Standar ABK (K)': r.standarAbk,
        'Selisih (S = B - K)': r.selisih,
        'Akan Pensiun <=1 Thn': r.akanPensiun1Tahun,
        'Fill Rate (%)': r.fillRate,
        'Kuota Kemenkes': r.kuotaKemenkes,
        'Usulan Formasi Baru': r.usulanFormasi,
      }))
    );

  // Sheet 1 uses EXACT 6-column import template for 100% round-trip editing & re-import
  const templateRoundTrip = XLSX.utils.json_to_sheet(
    rows.map((r, idx) => ({
      NO: idx + 1,
      'UNIT KERJA': r.unitName,
      'NAMA JABATAN': r.jabatan,
      KL: r.kelasJabatan,
      'ABK (K)': r.standarAbk,
      'REKOM KEMENKES': r.kuotaKemenkes,
    })),
    { header: STANDARD_ABK_6_HEADERS }
  );
  templateRoundTrip['!cols'] = [
    { wch: 6 },
    { wch: 38 },
    { wch: 38 },
    { wch: 8 },
    { wch: 12 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(wb, templateRoundTrip, 'Template ABK 6 Kolom');
  XLSX.utils.book_append_sheet(wb, buildSheet(rows), 'Rekap Semua Unit');
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'DINKES')),
    'Dinkes Induk (9)'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'LABKESDA')),
    'UPTD Labkesda'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'PUSKESMAS')),
    '26 Puskesmas'
  );

  XLSX.writeFile(wb, `Peta_Jabatan_ABK_Renbut_Kupang_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Downloads official 6-column template for Peta Jabatan & Renbut import */
export function downloadAbkExcelTemplate(): void {
  const sample = [
    {
      NO: 1,
      'UNIT KERJA': 'Puskesmas Tarus',
      'NAMA JABATAN': 'Dokter Ahli Muda',
      KL: 10,
      'ABK (K)': 2,
      'REKOM KEMENKES': 2,
    },
    {
      NO: 2,
      'UNIT KERJA': 'UPTD Labkesda Kabupaten Kupang',
      'NAMA JABATAN': 'Pranata Laboratorium Kesehatan Terampil',
      KL: 6,
      'ABK (K)': 3,
      'REKOM KEMENKES': 3,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: STANDARD_ABK_6_HEADERS });
  ws['!cols'] = [{ wch: 6 }, { wch: 36 }, { wch: 38 }, { wch: 8 }, { wch: 12 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template ABK 6 Kolom');
  XLSX.writeFile(wb, 'Template_Peta_Jabatan_ABK_PANDAWA.xlsx');
}

/** Exports 6-column round-trip identical Peta Jabatan & ABK file */
export function exportAbkTemplateRoundTrip(rows: ComputedAbkRow[]): void {
  const data = rows.map((r, idx) => ({
    NO: idx + 1,
    'UNIT KERJA': r.unitName,
    'NAMA JABATAN': r.jabatan,
    KL: r.kelasJabatan,
    'ABK (K)': r.standarAbk,
    'REKOM KEMENKES': r.kuotaKemenkes,
  }));
  const ws = XLSX.utils.json_to_sheet(data, { header: STANDARD_ABK_6_HEADERS });
  ws['!cols'] = [{ wch: 6 }, { wch: 38 }, { wch: 38 }, { wch: 8 }, { wch: 12 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template ABK 6 Kolom');
  XLSX.writeFile(wb, `PANDAWA_ABK_6Kolom_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export interface AbkImportResult {
  positions: AbkPosition[];
  skipped: number;
  sheetName: string;
}

function validateStrictHeaders(actualHeaders: string[], requiredHeaders: string[]): string[] {
  const normalizedActual = new Set(actualHeaders.map((h) => normalizeHeader(h)));
  return requiredHeaders.filter((req) => !normalizedActual.has(normalizeHeader(req)));
}

function getByAlias(row: Record<string, unknown>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const hit = keys.find((k) => normalizeHeader(k) === target);
    if (hit !== undefined && row[hit] !== undefined && row[hit] !== null) {
      return String(row[hit]).trim();
    }
  }
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const hit = keys.find((k) => normalizeHeader(k).includes(target));
    if (hit !== undefined && row[hit] !== undefined && row[hit] !== null) {
      return String(row[hit]).trim();
    }
  }
  return '';
}

/** Strict 6-column Peta Jabatan & ABK Excel importer */
export async function importAbkFromExcel(file: File): Promise<AbkImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const headerMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const actualHeaders = (headerMatrix[0] || []).map((c) => String(c || '').trim()).filter(Boolean);

  if (actualHeaders.length === 0) {
    throw new Error('File Excel kosong. Silakan unduh Format Template Peta Jabatan & Renbut (6 Kolom).');
  }

  const missing = validateStrictHeaders(actualHeaders, STANDARD_ABK_6_HEADERS);
  if (missing.length > 0) {
    throw new Error(
      `Format kolom Excel ABK tidak sesuai template resmi. Kolom wajib yang tidak ditemukan: ${missing.join(', ')}. Wajib 6 kolom: NO | UNIT KERJA | NAMA JABATAN | KL | ABK (K) | REKOM KEMENKES.`
    );
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  const positions: AbkPosition[] = [];
  let skipped = 0;

  rawRows.forEach((row, idx) => {
    const rawUnit = getByAlias(row, ['UNIT KERJA']);
    const jabatan = getByAlias(row, ['NAMA JABATAN']);
    if (!rawUnit || !jabatan) {
      skipped++;
      return;
    }
    const matchedUnit = findUnitByName(rawUnit);
    const unitName = matchedUnit ? matchedUnit.name : rawUnit;
    const unitId = matchedUnit ? matchedUnit.id : `custom-${idx}`;
    const cluster = matchedUnit ? matchedUnit.cluster : getEmployeeCluster(unitName);
    const klRaw = Number(String(getByAlias(row, ['KL'])).replace(/[^0-9]/g, ''));
    const abkRaw = Number(String(getByAlias(row, ['ABK (K)'])).replace(/[^0-9]/g, ''));
    const rekomRaw = Number(String(getByAlias(row, ['REKOM KEMENKES'])).replace(/[^0-9]/g, ''));

    positions.push({
      id: `abk-imp-${Date.now()}-${idx}`,
      unitId,
      unitName,
      cluster,
      jabatan,
      kelasJabatan: Number.isFinite(klRaw) && klRaw > 0 ? Math.min(15, Math.max(1, klRaw)) : 7,
      standarAbk: Number.isFinite(abkRaw) ? Math.max(0, abkRaw) : 1,
      kuotaKemenkes: Number.isFinite(rekomRaw) ? Math.max(0, rekomRaw) : 0,
      usulanFormasi: 0,
    });
  });

  return { positions, skipped, sheetName };
}

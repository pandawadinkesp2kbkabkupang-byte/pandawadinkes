import { DocumentCategory, DocumentScanResult, Employee, SupportingDocument } from '../types';
import { PANGKAT_BY_GOLONGAN } from './calculations';

const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'photos.google.com',
  'photos.app.goo.gl',
]);

export function normalizeDriveUrl(raw: string): string {
  return String(raw ?? '').trim().slice(0, 500);
}

/**
 * Validates that a Drive URL uses https:// and points to an official Google Drive/Docs host.
 * Empty string is considered valid (optional field).
 */
export function isValidDriveUrl(raw: string): boolean {
  const cleaned = normalizeDriveUrl(raw);
  if (!cleaned) return true;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_DRIVE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function extractDriveFileId(rawUrl: string): string {
  const cleaned = normalizeDriveUrl(rawUrl);
  if (!cleaned || !isValidDriveUrl(cleaned)) return '';
  const folderMatch = cleaned.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const fileMatch = cleaned.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];
  try {
    const u = new URL(cleaned);
    const idParam = u.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;
  } catch {
    return '';
  }
  return '';
}

export interface DriveFolderBlueprint {
  rootFolder: string;
  unitFolder: string;
  employeeFolder: string;
  fullPath: string;
  suggestedFileName: (kategori: DocumentCategory, ext: string) => string;
}

function cleanSegment(val: string, fallback: string): string {
  const s = String(val ?? '')
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return s || fallback;
}

export function buildDriveFolderSpec(emp: Pick<Employee, 'nama' | 'nip' | 'tempatBertugas'>): DriveFolderBlueprint {
  const rootFolder = 'PANDAWA-DINKESP2KB';
  const unitFolder = cleanSegment(emp.tempatBertugas, 'Dinas Kesehatan');
  const nipPart = cleanSegment(emp.nip, 'TANPA-NIP');
  const namaPart = cleanSegment(emp.nama, 'Pegawai');
  const employeeFolder = `${namaPart}_${nipPart}`;
  return {
    rootFolder,
    unitFolder,
    employeeFolder,
    fullPath: `${rootFolder}/${unitFolder}/${employeeFolder}`,
    suggestedFileName: (kategori: DocumentCategory, ext: string) => {
      const tag = kategori.replace(/[^a-zA-Z0-9]+/g, '_').toUpperCase();
      const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'pdf';
      return `${tag}_${namaPart.replace(/\s+/g, '_')}_${nipPart}.${safeExt}`;
    },
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Safely converts an AI document scanner result into structured Employee field updates.
 * Only applies valid, non-empty parsed dates/numbers without overwriting unrelated attributes.
 */
export function mapScanToEmployeePatch(
  emp: Employee,
  scan: DocumentScanResult
): Partial<Employee> {
  const patch: Partial<Employee> = {};
  const saran = scan.saranPembaruan || {};

  if (saran.tmtKgbTerakhir && ISO_DATE_RE.test(saran.tmtKgbTerakhir)) {
    patch.tmtKgbTerakhir = saran.tmtKgbTerakhir;
  } else if (scan.kategoriTerdeteksi === 'SK KGB' && ISO_DATE_RE.test(scan.tmtBerlaku)) {
    patch.tmtKgbTerakhir = scan.tmtBerlaku;
  }

  if (typeof saran.gajiPokok === 'number' && saran.gajiPokok > 0) {
    patch.gajiPokok = Math.round(saran.gajiPokok);
  } else if (typeof scan.gajiBaruTertera === 'number' && scan.gajiBaruTertera > 0) {
    patch.gajiPokok = Math.round(scan.gajiBaruTertera);
  }

  if (saran.tubelMulai && ISO_DATE_RE.test(saran.tubelMulai)) {
    patch.tubelMulai = saran.tubelMulai;
  } else if (scan.kategoriTerdeteksi === 'Izin/Tugas Belajar' && ISO_DATE_RE.test(scan.tmtBerlaku)) {
    patch.tubelMulai = scan.tmtBerlaku;
  }

  if (saran.tubelSelesai && ISO_DATE_RE.test(saran.tubelSelesai)) {
    patch.tubelSelesai = saran.tubelSelesai;
  } else if (scan.kategoriTerdeteksi === 'Izin/Tugas Belajar' && ISO_DATE_RE.test(scan.periodeBerakhir)) {
    patch.tubelSelesai = scan.periodeBerakhir;
  }

  if (saran.tmtPangkatTerakhir && ISO_DATE_RE.test(saran.tmtPangkatTerakhir)) {
    patch.tmtPangkatTerakhir = saran.tmtPangkatTerakhir;
  } else if (scan.kategoriTerdeteksi === 'SK Pangkat' && ISO_DATE_RE.test(scan.tmtBerlaku)) {
    patch.tmtPangkatTerakhir = scan.tmtBerlaku;
  }

  const resolvedGol = (saran.golRuang || scan.golonganTertera || '').trim();
  if (resolvedGol) {
    patch.golRuang = resolvedGol;
    patch.pangkat = saran.pangkat?.trim() || PANGKAT_BY_GOLONGAN[resolvedGol] || emp.pangkat;
  }

  if (saran.strBerlakuSampai && ISO_DATE_RE.test(saran.strBerlakuSampai)) {
    patch.strBerlakuSampai = saran.strBerlakuSampai;
  } else if (scan.kategoriTerdeteksi === 'STR/SIP' && ISO_DATE_RE.test(scan.periodeBerakhir)) {
    patch.strBerlakuSampai = scan.periodeBerakhir;
  }

  if (saran.keterangan && saran.keterangan.trim()) {
    const note = saran.keterangan.trim();
    const baseKet = (emp.keterangan || '').trim();
    if (!baseKet) {
      patch.keterangan = note.slice(0, 500);
    } else if (!baseKet.includes(note)) {
      patch.keterangan = `${baseKet}; ${note}`.slice(0, 500);
    }
  }

  return patch;
}

export interface EmployeeDocumentSummary {
  total: number;
  scanned: number;
  matched: number;
  warnings: number;
  withDriveLink: number;
  byCategory: Record<DocumentCategory, SupportingDocument[]>;
}

export function getDocumentBadgeSummary(emp?: Employee | null): EmployeeDocumentSummary {
  const docs = emp?.dokumenPendukung || [];
  const byCategory: Record<DocumentCategory, SupportingDocument[]> = {
    'SK KGB': [],
    'Izin/Tugas Belajar': [],
    'Surat Cuti': [],
    'SK Pangkat': [],
    'STR/SIP': [],
    Lainnya: [],
  };
  let scanned = 0;
  let matched = 0;
  let warnings = 0;
  let withDriveLink = 0;

  for (const d of docs) {
    const cat = d.kategoriDokumen in byCategory ? d.kategoriDokumen : 'Lainnya';
    byCategory[cat].push(d);
    if (d.driveWebViewLink && isValidDriveUrl(d.driveWebViewLink)) withDriveLink += 1;
    if (d.scanResult) {
      scanned += 1;
      if (d.scanResult.statusKecocokan === 'Cocok') matched += 1;
      else warnings += 1;
    }
  }

  return {
    total: docs.length,
    scanned,
    matched,
    warnings,
    withDriveLink,
    byCategory,
  };
}

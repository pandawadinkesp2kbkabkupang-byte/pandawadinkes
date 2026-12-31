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

export interface DocumentDurationInfo {
  mode: 'range' | 'since_tmt' | 'future' | 'invalid';
  years: number;
  months: number;
  days: number;
  totalDays: number;
  endDateIso: string;
  label: string;
  note: string;
}

function parseIsoUtc(iso: string): [number, number, number] | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return [y, m, d];
}

function formatDurationYmd(years: number, months: number, days: number): string {
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} tahun`);
  if (months > 0) parts.push(`${months} bulan`);
  if (days > 0) parts.push(`${days} hari`);
  return parts.length > 0 ? parts.join(' ') : '0 hari';
}

function computeCalendarDiff(startIso: string, endIso: string): {
  years: number;
  months: number;
  days: number;
  totalDays: number;
} {
  const s = parseIsoUtc(startIso)!;
  const e = parseIsoUtc(endIso)!;
  const [sy, sm, sd] = s;
  const [ey, em, ed] = e;
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  const totalDays = Math.round((endMs - startMs) / 86_400_000);

  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;
  let refY = ey;
  let refM = em;
  while (days < 0) {
    refM -= 1;
    if (refM < 1) {
      refM = 12;
      refY -= 1;
    }
    const daysInPrev = new Date(Date.UTC(refY, refM, 0)).getUTCDate();
    days += daysInPrev;
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days, totalDays };
}

/**
 * Calculates document duration strictly using UTC calendar dates:
 * - If both TMT and end date exist: computes exact span from TMT s.d. end date.
 * - If only TMT exists: computes elapsed span from TMT up to the scan date.
 */
export function calculateDocumentDuration(
  tmtBerlaku?: string,
  periodeBerakhir?: string,
  referenceDateIso?: string
): DocumentDurationInfo | null {
  const startIso = String(tmtBerlaku || '').trim().slice(0, 10);
  if (!parseIsoUtc(startIso)) return null;

  const endRaw = String(periodeBerakhir || '').trim().slice(0, 10);
  if (endRaw && parseIsoUtc(endRaw)) {
    if (endRaw < startIso) {
      return {
        mode: 'invalid',
        years: 0,
        months: 0,
        days: 0,
        totalDays: 0,
        endDateIso: endRaw,
        label: 'Tanggal akhir lebih awal dari TMT',
        note: 'Periksa kembali rentang tanggal mulai dan selesai pada dokumen.',
      };
    }
    if (endRaw === startIso) {
      return {
        mode: 'range',
        years: 0,
        months: 0,
        days: 1,
        totalDays: 1,
        endDateIso: endRaw,
        label: '1 hari',
        note: 'Rentang tanggal pada dokumen (mulai & selesai di hari yang sama)',
      };
    }
    const diff = computeCalendarDiff(startIso, endRaw);
    return {
      mode: 'range',
      ...diff,
      endDateIso: endRaw,
      label: formatDurationYmd(diff.years, diff.months, diff.days),
      note: `Rentang dokumen (${startIso} s.d. ${endRaw})`,
    };
  }

  const fallbackRef = new Date().toISOString().slice(0, 10);
  const refCand = String(referenceDateIso || '').trim().slice(0, 10);
  const refIso = parseIsoUtc(refCand) ? refCand : fallbackRef;

  if (refIso < startIso) {
    const diff = computeCalendarDiff(refIso, startIso);
    return {
      mode: 'future',
      ...diff,
      endDateIso: refIso,
      label: `Belum berjalan (mulai ${formatDurationYmd(diff.years, diff.months, diff.days)} lagi)`,
      note: `TMT (${startIso}) berada setelah tanggal scan (${refIso})`,
    };
  }

  if (refIso === startIso) {
    return {
      mode: 'since_tmt',
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      endDateIso: refIso,
      label: '0 hari (mulai tepat pada tanggal scan)',
      note: `Terhitung dari TMT (${startIso}) s.d. tanggal scan (${refIso})`,
    };
  }

  const diff = computeCalendarDiff(startIso, refIso);
  return {
    mode: 'since_tmt',
    ...diff,
    endDateIso: refIso,
    label: formatDurationYmd(diff.years, diff.months, diff.days),
    note: `Otomatis terhitung dari TMT s.d. tanggal scan (${refIso})`,
  };
}

const VALID_CATEGORIES = new Set<DocumentCategory>([
  'SK CPNS/PPPK',
  'SK KGB',
  'SK Pangkat',
  'SK Mutasi/SPPT',
  'Izin/Tugas Belajar',
  'Surat Cuti',
  'STR/SIP',
  'Lainnya',
]);

function normalizeNipDigits(raw?: string): string {
  return String(raw ?? '').replace(/[^0-9]/g, '');
}

function stripTitlesAndNormalizeName(raw?: string): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/\b(drg?|prof|ns|skm|s\.?kep|s\.?ked|s\.?farm|s\.?gz|s\.?tr|s\.?sos|s\.?kom|s\.?ap|s\.?ip|s\.?pd|s\.?si|s\.?h|s\.?e|a\.?md|am\.?k|am\.?kg|am\.?keb|m\.?kes|m\.?si|m\.?m|m\.?h|apt|sp\.?\w+|h\.|hj\.)\.?/gi, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesLikelyMatch(a: string, b: string): boolean {
  const na = stripTitlesAndNormalizeName(a);
  const nb = stripTitlesAndNormalizeName(b);
  if (!na || !nb) return true; // cannot judge if one side is empty
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const tokA = na.split(' ').filter((t) => t.length >= 3);
  const tokB = new Set(nb.split(' ').filter((t) => t.length >= 3));
  if (tokA.length === 0 || tokB.size === 0) return true;
  const overlap = tokA.filter((t) => tokB.has(t)).length;
  return overlap >= Math.min(2, Math.min(tokA.length, tokB.size));
}

function extractBirthDateFromNip18(nipDigits: string): string {
  if (!/^\d{18}$/.test(nipDigits)) return '';
  const yyyy = Number(nipDigits.slice(0, 4));
  const mm = Number(nipDigits.slice(4, 6));
  const dd = Number(nipDigits.slice(6, 8));
  if (yyyy < 1945 || yyyy > 2015 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
  return `${String(yyyy)}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function inferDocumentCategory(
  rawCategory?: string,
  jenisDokumen?: string,
  fileName?: string
): DocumentCategory {
  const haystack = `${jenisDokumen || ''} ${fileName || ''}`.toLowerCase();
  if (/cpns|pppk|calon pegawai|pengangkatan pertama|pegawai pemerintah dengan perjanjian kerja/.test(haystack)) {
    return 'SK CPNS/PPPK';
  }
  if (/kenaikan gaji|gaji berkala|\bkgb\b/.test(haystack)) {
    return 'SK KGB';
  }
  if (/kenaikan pangkat|\bsk pangkat\b|penyesuaian ijazah/.test(haystack)) {
    return 'SK Pangkat';
  }
  if (/\bsppt\b|\bspmt\b|mutasi|pemindahan|penempatan sementara|alih tugas/.test(haystack)) {
    return 'SK Mutasi/SPPT';
  }
  if (/tugas belajar|izin belajar|\btubel\b/.test(haystack)) {
    return 'Izin/Tugas Belajar';
  }
  if (/\bcuti\b/.test(haystack)) {
    return 'Surat Cuti';
  }
  if (/\bstr\b|\bsip\b|surat tanda registrasi|surat izin praktik/.test(haystack)) {
    return 'STR/SIP';
  }
  if (rawCategory && VALID_CATEGORIES.has(rawCategory as DocumentCategory)) {
    return rawCategory as DocumentCategory;
  }
  return 'Lainnya';
}

export function getImpactedPandawaMenus(category: DocumentCategory): string[] {
  switch (category) {
    case 'SK CPNS/PPPK':
      return [
        'Master Pegawai',
        'Peta Jabatan & ABK',
        'Keuangan & KGB (MKG)',
        'Layanan ASN · DUK & BUP',
        'Radar Peringatan Dini',
      ];
    case 'SK KGB':
      return ['Master Pegawai', 'Keuangan & KGB', 'Radar Peringatan Dini'];
    case 'SK Pangkat':
      return ['Master Pegawai', 'Layanan ASN · KP & DUK', 'Radar Peringatan Dini'];
    case 'SK Mutasi/SPPT':
      return ['Master Pegawai', 'Peta Jabatan & ABK', 'Layanan ASN · Mutasi/SPPT'];
    case 'Izin/Tugas Belajar':
      return ['Master Pegawai', 'Peta Jabatan & ABK (Bebas B Aktif)'];
    case 'Surat Cuti':
      return ['Master Pegawai', 'Layanan ASN · Cuti'];
    case 'STR/SIP':
      return ['Master Pegawai', 'Radar Peringatan Dini (H-90)'];
    default:
      return ['Master Pegawai'];
  }
}

/**
 * Deterministically validates and enriches a raw AI/manual scan result against
 * the currently opened Master Pegawai record so mismatched SKs are ALWAYS flagged
 * and relevant PANDAWA menus + summary notes are always complete.
 */
export function reconcileScanResultWithEmployee(
  emp: Employee,
  raw: DocumentScanResult,
  fileName = ''
): DocumentScanResult {
  const kategori = inferDocumentCategory(raw.kategoriTerdeteksi, raw.jenisDokumen, fileName);
  const nipDoc = normalizeNipDigits(raw.nipTertera);
  const nipEmp = normalizeNipDigits(emp.nip);
  const hasNipMismatch = Boolean(nipDoc.length >= 8 && nipEmp.length >= 8 && nipDoc !== nipEmp);
  const hasNameMismatch = Boolean(
    raw.namaTertera &&
      raw.namaTertera !== '-' &&
      emp.nama &&
      !namesLikelyMatch(raw.namaTertera, emp.nama)
  );

  const mismatches: string[] = [];
  if (hasNipMismatch) {
    mismatches.push(`NIP pada berkas (${raw.nipTertera}) berbeda dengan Master Pegawai ${emp.nama} (${emp.nip})`);
  }
  if (hasNameMismatch) {
    mismatches.push(`Nama pada berkas (${raw.namaTertera}) berbeda dengan pegawai aktif (${emp.nama})`);
  }

  let statusKecocokan: DocumentScanResult['statusKecocokan'] = raw.statusKecocokan || 'Perlu Verifikasi';
  if (hasNipMismatch || hasNameMismatch) {
    statusKecocokan = 'Tidak Sesuai';
  } else if (nipDoc.length >= 16 && nipDoc === nipEmp) {
    statusKecocokan = 'Cocok';
  }

  const rawSummary = (raw.ringkasanValidator || '').trim();
  const isGenericSummary = !rawSummary || rawSummary === 'Dokumen berhasil dipindai.';
  const menuTerkait =
    Array.isArray(raw.menuTerkait) && raw.menuTerkait.length > 0
      ? raw.menuTerkait
      : getImpactedPandawaMenus(kategori);

  const cleanGol = (raw.golonganTertera || raw.saranPembaruan?.golRuang || '').trim();
  const derivedPangkat =
    (raw.pangkatTertera || raw.saranPembaruan?.pangkat || '').trim() ||
    (cleanGol ? PANGKAT_BY_GOLONGAN[cleanGol] || '' : '');
  const derivedBirth =
    raw.tanggalLahirTertera ||
    raw.saranPembaruan?.tanggalLahir ||
    (!hasNipMismatch ? extractBirthDateFromNip18(nipDoc) : '');

  let ringkasanValidator = rawSummary;
  if (isGenericSummary || hasNipMismatch || hasNameMismatch) {
    const pieces: string[] = [
      `Terbaca sebagai ${raw.jenisDokumen || kategori}`,
      raw.nomorSurat && raw.nomorSurat !== '-' ? `Nomor ${raw.nomorSurat}` : '',
      raw.namaTertera && raw.namaTertera !== '-' ? `atas nama ${raw.namaTertera}` : '',
      raw.tmtBerlaku && ISO_DATE_RE.test(raw.tmtBerlaku) ? `TMT ${raw.tmtBerlaku}` : '',
      cleanGol ? `Gol. ${cleanGol}` : '',
      raw.jabatanTertera ? `jabatan ${raw.jabatanTertera}` : '',
      raw.unitKerjaTertera ? `unit ${raw.unitKerjaTertera}` : '',
    ].filter(Boolean);
    ringkasanValidator = `${pieces.join(', ')}.`;
    if (mismatches.length > 0) {
      ringkasanValidator += ` Peringatan: ${mismatches.join('; ')}.`;
    }
  }

  const catatanKecocokan =
    mismatches.length > 0
      ? `TIDAK COCOK — ${mismatches.join('; ')}. Pastikan Anda tidak salah mengunggah berkas pegawai lain sebelum menerapkan data.`
      : (raw.catatanKecocokan || '').trim() ||
        (statusKecocokan === 'Cocok'
          ? `Identitas Nama dan NIP pada dokumen cocok dengan Master Pegawai ${emp.nama}.`
          : 'Periksa kembali kelengkapan identitas, TMT, dan nominal pada lampiran asli.');

  const poinValidasi = [...(raw.poinValidasi || [])];
  if (poinValidasi.length === 0) {
    if (raw.nomorSurat && raw.nomorSurat !== '-') poinValidasi.push(`Nomor SK: ${raw.nomorSurat}`);
    if (raw.tmtBerlaku) poinValidasi.push(`TMT Berlaku: ${raw.tmtBerlaku}`);
    if (cleanGol) poinValidasi.push(`Golongan/Pangkat: ${cleanGol}${derivedPangkat ? ` (${derivedPangkat})` : ''}`);
    if (raw.jabatanTertera) poinValidasi.push(`Jabatan: ${raw.jabatanTertera}`);
    if (raw.unitKerjaTertera) poinValidasi.push(`Unit Penempatan: ${raw.unitKerjaTertera}`);
    if (raw.gajiBaruTertera && raw.gajiBaruTertera > 0) {
      poinValidasi.push(`Gaji Pokok Baru: Rp ${Math.round(raw.gajiBaruTertera).toLocaleString('id-ID')}`);
    }
  }
  if (mismatches.length > 0 && !poinValidasi.some((p) => p.toLowerCase().includes('berbeda'))) {
    poinValidasi.unshift(`Ketidaksesuaian identitas: ${mismatches[0]}`);
  }

  const prevSaran = raw.saranPembaruan || {};
  const isCpns = /cpns/i.test(raw.jenisDokumen || fileName);
  const isPppk = /pppk/i.test(raw.jenisDokumen || fileName);
  const inferredStatus =
    prevSaran.statusKepegawaian ||
    raw.statusKepegawaianTertera ||
    (kategori === 'SK CPNS/PPPK' ? (isPppk ? 'PPPK' : isCpns ? 'CPNS' : '') : '');

  const durationInfo = calculateDocumentDuration(
    raw.tmtBerlaku,
    raw.periodeBerakhir,
    raw.scannedAt
  );
  if (durationInfo && !poinValidasi.some((p) => p.toLowerCase().startsWith('lama:'))) {
    poinValidasi.push(`Lama: ${durationInfo.label} (${durationInfo.note})`);
  }

  return {
    ...raw,
    kategoriTerdeteksi: kategori,
    ...(durationInfo ? { lamaTertera: durationInfo.label } : {}),
    golonganTertera: cleanGol,
    pangkatTertera: derivedPangkat,
    tanggalLahirTertera: derivedBirth,
    statusKepegawaianTertera: inferredStatus || undefined,
    menuTerkait,
    ringkasanValidator,
    statusKecocokan,
    catatanKecocokan,
    poinValidasi: poinValidasi.slice(0, 8),
    saranPembaruan: {
      ...prevSaran,
      ...(derivedBirth && !prevSaran.tanggalLahir ? { tanggalLahir: derivedBirth } : {}),
      ...(inferredStatus && !prevSaran.statusKepegawaian ? { statusKepegawaian: inferredStatus } : {}),
      ...(kategori === 'SK CPNS/PPPK' && ISO_DATE_RE.test(raw.tmtBerlaku) && !prevSaran.tmtCpns
        ? { tmtCpns: raw.tmtBerlaku }
        : {}),
      ...(cleanGol && !prevSaran.golRuang ? { golRuang: cleanGol } : {}),
      ...(derivedPangkat && !prevSaran.pangkat ? { pangkat: derivedPangkat } : {}),
      ...(raw.jabatanTertera && !prevSaran.jabatan ? { jabatan: raw.jabatanTertera } : {}),
      ...(raw.unitKerjaTertera && !prevSaran.tempatBertugas ? { tempatBertugas: raw.unitKerjaTertera } : {}),
      ...(raw.pendidikanTertera && !prevSaran.pendidikan ? { pendidikan: raw.pendidikanTertera } : {}),
      ...(raw.jurusanTertera && !prevSaran.jurusan ? { jurusan: raw.jurusanTertera } : {}),
    },
  };
}

/**
 * Safely converts an AI or manual document scanner result into structured Employee field updates.
 * Only applies valid, non-empty parsed dates/numbers/strings without overwriting employee identity (Nama/NIP).
 */
export function mapScanToEmployeePatch(
  emp: Employee,
  scan: DocumentScanResult
): Partial<Employee> {
  const patch: Partial<Employee> = {};
  const saran = scan.saranPembaruan || {};

  if (saran.tanggalLahir && ISO_DATE_RE.test(saran.tanggalLahir)) {
    patch.tanggalLahir = saran.tanggalLahir;
  } else if (scan.tanggalLahirTertera && ISO_DATE_RE.test(scan.tanggalLahirTertera)) {
    patch.tanggalLahir = scan.tanggalLahirTertera;
  }

  const jk = saran.jenisKelamin || scan.jenisKelaminTertera;
  if (jk === 'L' || jk === 'P') {
    patch.jenisKelamin = jk;
  }

  const status = saran.statusKepegawaian || scan.statusKepegawaianTertera;
  if (status === 'PNS' || status === 'CPNS' || status === 'PPPK' || status === 'Non-ASN') {
    patch.statusKepegawaian = status;
  }

  if (saran.tmtCpns && ISO_DATE_RE.test(saran.tmtCpns)) {
    patch.tmtCpns = saran.tmtCpns;
  } else if (scan.kategoriTerdeteksi === 'SK CPNS/PPPK' && ISO_DATE_RE.test(scan.tmtBerlaku)) {
    patch.tmtCpns = scan.tmtBerlaku;
  }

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
    patch.pangkat =
      saran.pangkat?.trim() ||
      scan.pangkatTertera?.trim() ||
      PANGKAT_BY_GOLONGAN[resolvedGol] ||
      emp.pangkat;
  }

  const resolvedJab = (saran.jabatan || scan.jabatanTertera || '').trim();
  if (resolvedJab) {
    patch.jabatan = resolvedJab;
  }

  const resolvedUnit = (saran.tempatBertugas || scan.unitKerjaTertera || '').trim();
  if (resolvedUnit) {
    patch.tempatBertugas = resolvedUnit;
  }

  const resolvedPend = (saran.pendidikan || scan.pendidikanTertera || '').trim();
  if (resolvedPend) {
    patch.pendidikan = resolvedPend;
  }

  const resolvedJur = (saran.jurusan || scan.jurusanTertera || '').trim();
  if (resolvedJur) {
    patch.jurusan = resolvedJur;
  }

  if (saran.strBerlakuSampai && ISO_DATE_RE.test(saran.strBerlakuSampai)) {
    patch.strBerlakuSampai = saran.strBerlakuSampai;
  } else if (scan.kategoriTerdeteksi === 'STR/SIP' && ISO_DATE_RE.test(scan.periodeBerakhir)) {
    patch.strBerlakuSampai = scan.periodeBerakhir;
  }

  if (saran.kontrakBerakhir && ISO_DATE_RE.test(saran.kontrakBerakhir)) {
    patch.kontrakBerakhir = saran.kontrakBerakhir;
  } else if (
    scan.kategoriTerdeteksi === 'SK CPNS/PPPK' &&
    status === 'PPPK' &&
    ISO_DATE_RE.test(scan.periodeBerakhir)
  ) {
    patch.kontrakBerakhir = scan.periodeBerakhir;
  }

  if (saran.spptTanggal && ISO_DATE_RE.test(saran.spptTanggal)) {
    patch.spptTanggal = saran.spptTanggal;
  }
  if (saran.spptAsal && saran.spptAsal.trim()) {
    patch.spptAsal = saran.spptAsal.trim();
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
    'SK CPNS/PPPK': [],
    'SK KGB': [],
    'SK Pangkat': [],
    'SK Mutasi/SPPT': [],
    'Izin/Tugas Belajar': [],
    'Surat Cuti': [],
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

export interface DocumentStatusBadgeItem {
  kategori: DocumentCategory;
  count: number;
  status: 'verified' | 'mismatch' | 'pending';
  label: string;
}

/**
 * Returns compact per-category verification badges to display directly alongside
 * an employee's name in Master Pegawai, Keuangan, and Layanan ASN tables.
 */
export function getEmployeeDocumentStatusBadges(
  emp?: Employee | null
): DocumentStatusBadgeItem[] {
  const docs = emp?.dokumenPendukung || [];
  if (docs.length === 0) return [];

  const summary = getDocumentBadgeSummary(emp);
  const categories = Object.keys(summary.byCategory) as DocumentCategory[];
  const items: DocumentStatusBadgeItem[] = [];

  for (const kategori of categories) {
    const list = summary.byCategory[kategori];
    if (!list || list.length === 0) continue;

    const hasVerified = list.some((d) => d.scanResult?.statusKecocokan === 'Cocok');
    const hasMismatch = list.some((d) => d.scanResult?.statusKecocokan === 'Tidak Sesuai');

    if (hasVerified) {
      items.push({
        kategori,
        count: list.length,
        status: 'verified',
        label: `${kategori} · Berkas Terverifikasi`,
      });
    } else if (hasMismatch) {
      items.push({
        kategori,
        count: list.length,
        status: 'mismatch',
        label: `${kategori} · Tidak Sesuai`,
      });
    } else {
      items.push({
        kategori,
        count: list.length,
        status: 'pending',
        label: `${kategori} · Perlu Verifikasi`,
      });
    }
  }

  return items;
}


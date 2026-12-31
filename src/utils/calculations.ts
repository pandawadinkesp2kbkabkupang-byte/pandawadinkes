import {
  AbkPosition,
  CutiRecord,
  EarlyWarningItem,
  Employee,
  MutasiRecord,
} from '../types';
import { findOfficialAnjabEntry } from '../data/databaseAnjabAsli';

export const GOLONGAN_ORDER = [
  'I/a',
  'I/b',
  'I/c',
  'I/d',
  'II/a',
  'II/b',
  'II/c',
  'II/d',
  'III/a',
  'III/b',
  'III/c',
  'III/d',
  'IV/a',
  'IV/b',
  'IV/c',
  'IV/d',
  'IV/e',
  'V',
  'VII',
  'IX',
  'X',
];

export const PANGKAT_BY_GOLONGAN: Record<string, string> = {
  'I/a': 'Juru Muda',
  'I/b': 'Juru Muda Tk. I',
  'I/c': 'Juru',
  'I/d': 'Juru Tk. I',
  'II/a': 'Pengatur Muda',
  'II/b': 'Pengatur Muda Tk. I',
  'II/c': 'Pengatur',
  'II/d': 'Pengatur Tk. I',
  'III/a': 'Penata Muda',
  'III/b': 'Penata Muda Tk. I',
  'III/c': 'Penata',
  'III/d': 'Penata Tk. I',
  'IV/a': 'Pembina',
  'IV/b': 'Pembina Tk. I',
  'IV/c': 'Pembina Utama Muda',
  'IV/d': 'Pembina Utama Madya',
  'IV/e': 'Pembina Utama',
  V: 'PPPK Gol. V',
  VII: 'PPPK Gol. VII',
  IX: 'PPPK Gol. IX',
  X: 'PPPK Gol. X',
};

/** Simplified Indonesian PNS PP 5/2024 reference base salary by golongan */
const BASE_SALARY_TABLE: Record<string, number> = {
  'I/a': 1685700,
  'I/b': 1840800,
  'I/c': 1918700,
  'I/d': 1999900,
  'II/a': 2184000,
  'II/b': 2385000,
  'II/c': 2485900,
  'II/d': 2591100,
  'III/a': 2785700,
  'III/b': 2903600,
  'III/c': 3026400,
  'III/d': 3154400,
  'IV/a': 3287800,
  'IV/b': 3426900,
  'IV/c': 3571900,
  'IV/d': 3723000,
  'IV/e': 3880400,
  V: 2511500,
  VII: 2858800,
  IX: 3203600,
  X: 3339100,
};

const INDO_MONTHS: Record<string, number> = {
  jan: 0,
  januari: 0,
  january: 0,
  feb: 1,
  februari: 1,
  february: 1,
  mar: 2,
  maret: 2,
  march: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  agu: 7,
  ags: 7,
  agustus: 7,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  des: 11,
  desember: 11,
  dec: 11,
  december: 11,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function parseIsoDate(iso: string): Date | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

/**
 * Universal Excel/Indonesian date parser -> returns YYYY-MM-DD or ''
 * Supports Excel serial numbers, ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY,
 * and Indonesian month names (e.g., "14 Agustus 1990").
 */
export function parseUniversalDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  // Date object directly from SheetJS
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatIsoDate(
      new Date(Date.UTC(raw.getFullYear(), raw.getMonth(), raw.getDate()))
    );
  }

  // Excel serial number (e.g., 35210)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 80000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const dt = new Date(excelEpoch + Math.round(raw) * 86400000);
    return formatIsoDate(dt);
  }

  const s = String(raw).trim();
  if (!s || s === '-' || s.toLowerCase() === 'null' || s.toLowerCase() === 'n/a') return '';

  // Numeric string Excel serial
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (num > 1000 && num < 80000) {
      const excelEpoch = Date.UTC(1899, 11, 30);
      return formatIsoDate(new Date(excelEpoch + Math.round(num) * 86400000));
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) {
    const dt = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return formatIsoDate(dt);
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const dt = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    return formatIsoDate(dt);
  }

  // "14 Agustus 1990" or "14-Agu-1990"
  const textMatch = s.toLowerCase().match(/^(\d{1,2})[\s\-,.]+([a-z]+)[\s\-,.]+(\d{4})$/);
  if (textMatch) {
    const day = Number(textMatch[1]);
    const month = INDO_MONTHS[textMatch[2]];
    const year = Number(textMatch[3]);
    if (month !== undefined) {
      return formatIsoDate(new Date(Date.UTC(year, month, day)));
    }
  }

  return '';
}

export function addYearsIso(iso: string, years: number): string {
  const dt = parseIsoDate(iso);
  if (!dt) return '';
  const target = new Date(Date.UTC(dt.getUTCFullYear() + years, dt.getUTCMonth(), dt.getUTCDate()));
  return formatIsoDate(target);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  if (!a || !b) return 9999;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function formatIndoDate(iso: string): string {
  const dt = parseIsoDate(iso);
  if (!dt) return '-';
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${dt.getUTCDate()} ${months[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function formatCurrencyIdr(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function getNextGolongan(current: string): string | null {
  const cur = String(current ?? '').trim();
  const idx = GOLONGAN_ORDER.indexOf(cur);
  if (idx === -1 || idx >= GOLONGAN_ORDER.length - 1) return null;
  // PNS ends at IV/e; PPPK jumps within V -> VII -> IX -> X
  if (cur === 'IV/e' || cur === 'X') return null;
  return GOLONGAN_ORDER[idx + 1];
}

export function calculateKgbSalary(golRuang: string, currentSalary: number): number {
  const base = BASE_SALARY_TABLE[golRuang] ?? currentSalary;
  const baseline = Math.max(currentSalary, base);
  // Standard ~3.15% biennial salary step rounded to nearest Rp100
  return Math.round((baseline * 1.0315) / 100) * 100;
}

/**
 * Estimates baseline monthly salary from golongan & employment status when Excel import lacks explicit salary.
 */
export function estimateBaseSalary(
  golRuang: string,
  statusKepegawaian: Employee['statusKepegawaian']
): number {
  if (statusKepegawaian === 'Non-ASN') return 1800000;
  return BASE_SALARY_TABLE[golRuang] ?? 2903600;
}

/**
 * Normalizes varied golongan formats (e.g., "II D", "II.D", "III-a", "Gol. IX")
 * into canonical PANDAWA values ("II/d", "III/a", "IX").
 */
export function normalizeGolonganInput(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/^gol(?:ongan)?\.?\s*/i, '')
    .replace(/\s+/g, ' ');
  if (!s || s === '-') return '';

  // Roman numeral I..IV + separator (space, dot, dash, slash) + letter a..e
  const pnsMatch = s.match(/^(I{1,3}|IV)\s*[/.\-\s]\s*([A-Ea-e])$/);
  if (pnsMatch) {
    return `${pnsMatch[1].toUpperCase()}/${pnsMatch[2].toLowerCase()}`;
  }

  // PPPK Roman golongan V, VII, IX, X
  const pppkMatch = s.match(/^(V|VII|IX|X)$/i);
  if (pppkMatch) {
    return pppkMatch[1].toUpperCase();
  }

  return s;
}

/**
 * Computes age in full years from YYYY-MM-DD birth date relative to refDateIso (or today).
 */
export function calculateAgeYears(tanggalLahir: string, refDateIso?: string): number | null {
  const dob = parseIsoDate(tanggalLahir);
  if (!dob) return null;
  const ref = (refDateIso && parseIsoDate(refDateIso)) || new Date();
  const refY = ref.getUTCFullYear();
  const refM = ref.getUTCMonth();
  const refD = ref.getUTCDate();
  let age = refY - dob.getUTCFullYear();
  if (refM < dob.getUTCMonth() || (refM === dob.getUTCMonth() && refD < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

/**
 * Checks whether an employee is actively on Tugas Belajar (Tubel) as of the Cut-Off date.
 */
export function isTubelActive(emp: Employee, cutOffIso: string): boolean {
  if (!emp.tubelMulai) return false;
  const started = daysBetweenIso(emp.tubelMulai, cutOffIso) >= 0;
  if (!started) return false;
  if (!emp.tubelSelesai) return true;
  return daysBetweenIso(cutOffIso, emp.tubelSelesai) >= 0;
}

/**
 * Calculates BUP (Batas Usia Pensiun) effective date:
 * 1st day of the month following birth + bupAge years.
 */
export function getBupDate(emp: Employee): string {
  const dob = parseIsoDate(emp.tanggalLahir);
  if (!dob) return '';
  let targetYear = dob.getUTCFullYear() + emp.bupAge;
  let targetMonth = dob.getUTCMonth() + 1;
  if (targetMonth > 11) {
    targetMonth = 0;
    targetYear += 1;
  }
  return formatIsoDate(new Date(Date.UTC(targetYear, targetMonth, 1)));
}

export function getNextKgbDate(emp: Employee): string {
  const base = emp.tmtKgbTerakhir || emp.tmtCpns;
  if (!base || emp.statusKepegawaian === 'Non-ASN') return '';
  return addYearsIso(base, 2);
}

export function getNextKpDate(emp: Employee): string {
  if (emp.statusKepegawaian !== 'PNS' && emp.statusKepegawaian !== 'CPNS') return '';
  const base = emp.tmtPangkatTerakhir || emp.tmtCpns;
  if (!base) return '';
  return addYearsIso(base, 4);
}

export function getEmployeeCluster(tempatBertugas: string): 'DINKES' | 'LABKESDA' | 'PUSKESMAS' {
  const lower = String(tempatBertugas || '').toLowerCase();
  if (lower.includes('labkesda')) return 'LABKESDA';
  if (lower.includes('puskesmas')) return 'PUSKESMAS';
  return 'DINKES';
}

export function calculateDataCompleteness(emp: Employee): number {
  const fields = [
    emp.nama,
    emp.tanggalLahir,
    emp.jenisKelamin,
    emp.nip,
    emp.pangkat,
    emp.golRuang,
    emp.jabatan,
    emp.pendidikan,
    emp.jurusan,
    emp.tmtCpns,
    emp.tempatBertugas,
  ];
  const filled = fields.filter((f) => Boolean(f && String(f).trim() && String(f).trim() !== '-')).length;
  return Math.round((filled / fields.length) * 100);
}

export interface ComputedAbkRow extends AbkPosition {
  eksistingAktif: number; // B (excluding active Tubel!)
  jumlahTubel: number;
  akanPensiun1Tahun: number;
  selisih: number; // S = B - K
  fillRate: number; // (B / K) * 100
  statusAbk: 'Kurang' | 'Surplus' | 'Ideal';
  occupants: Employee[];
  tubelOccupants: Employee[];
  isAutoSynced?: boolean;
}

/**
 * Normalizes Jabatan names across Master Pegawai and Peta Jabatan/ABK,
 * stripping optional leading "JF", "JF.", or "Jabatan Fungsional" prefixes.
 */
export function normalizeJabatan(jab: string): string {
  return String(jab || '')
    .trim()
    .toLowerCase()
    .replace(/^(jabatan\s+fungsional|jf\.?)\s+/i, '')
    .replace(/\s+/g, ' ');
}

/** Estimates default Kelas Jabatan (KL 1–20) from an ASN/health job title */
export function estimateKelasJabatan(jabatan: string): number {
  const j = String(jabatan || '').trim().toLowerCase();
  if (!j || j === '-') return 7;
  if (j.includes('kepala dinas')) return 14;
  if (j.includes('sekretaris dinas')) return 12;
  if (j.includes('kepala bidang') || j.includes('utama') || j.includes('madya')) return 11;
  if (j.includes('dokter') || j.includes('kepala uptd') || j.includes('kepala puskesmas')) return 10;
  if (
    j.includes('muda') ||
    j.includes('kepala sub bagian') ||
    j.includes('kasubag') ||
    j.includes('analis') ||
    j.includes('perencana')
  ) {
    return 9;
  }
  if (
    j.includes('pertama') ||
    j.includes('apoteker') ||
    j.includes('pranata komputer') ||
    j.includes('penata kelola')
  ) {
    return 8;
  }
  if (
    j.includes('penyelia') ||
    j.includes('mahir') ||
    j.includes('bendahara') ||
    j.includes('penelaah teknis') ||
    j.includes('penata layanan')
  ) {
    return 7;
  }
  if (
    j.includes('terampil') ||
    j.includes('pengolah data') ||
    j.includes('pengelola layanan')
  ) {
    return 6;
  }
  if (j.includes('pengadministrasi') || j.includes('operator') || j.includes('pelaksana')) return 5;
  return 7;
}

/**
 * Resolves Kelas Jabatan (KL 1–20) using the embedded official database
 * DATABASE_ANJAB_211_UTUH.json first, falling back to heuristic estimation.
 */
export function resolveKelasJabatan(jabatan: string, unitName?: string): number {
  const official = findOfficialAnjabEntry(jabatan, unitName);
  if (official?.kelas_jabatan) {
    const match = String(official.kelas_jabatan).match(/\d+/);
    if (match) {
      const parsed = Number(match[0]);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
        return parsed;
      }
    }
  }
  return estimateKelasJabatan(jabatan);
}

export interface AbkDeficitAggregate {
  label: string;
  normalizedKey: string;
  deficit: number;
}

/**
 * Aggregates negative ABK gaps (B - K < 0) across units by normalized Jabatan
 * so prefix variants (e.g. "Perawat Mahir" vs "JF Perawat Mahir") combine cleanly.
 */
export function aggregateTopAbkDeficits(
  rows: ReadonlyArray<Pick<ComputedAbkRow, 'jabatan' | 'selisih'>>,
  limit = 6
): AbkDeficitAggregate[] {
  const agg = new Map<string, AbkDeficitAggregate>();
  for (const r of rows) {
    if (r.selisih >= 0) continue;
    const rawJab = String(r.jabatan || '').trim();
    const key = normalizeJabatan(rawJab);
    if (!key) continue;
    const cleanLabel = rawJab.replace(/^(jabatan\s+fungsional|jf\.?)\s+/i, '');
    const existing = agg.get(key);
    if (existing) {
      existing.deficit += Math.abs(r.selisih);
    } else {
      agg.set(key, {
        label: cleanLabel || rawJab,
        normalizedKey: key,
        deficit: Math.abs(r.selisih),
      });
    }
  }
  return Array.from(agg.values())
    .sort((a, b) => b.deficit - a.deficit || a.label.localeCompare(b.label, 'id'))
    .slice(0, Math.max(1, limit));
}

function hashSlug(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 6);
}

/** Builds a deterministic, Firestore-rule-safe AbkPosition document ID */
export function buildAutoAbkId(unitName: string, jabatan: string): string {
  const safeUnit = String(unitName || '').trim();
  const safeJab = String(jabatan || '').trim();
  const unitSlug = safeUnit
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'unit';
  const jabSlug = normalizeJabatan(safeJab)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'jab';
  const digest = hashSlug(`${safeUnit.toLowerCase()}|${normalizeJabatan(safeJab)}`);
  return `abk-auto-${unitSlug}-${jabSlug}-${digest}`.slice(0, 120);
}

export interface UnitLookupRef {
  id: string;
  name: string;
  shortName?: string;
  cluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS';
}

function resolveUnitMeta(
  unitName: string,
  units: UnitLookupRef[]
): { unitId: string; unitName: string; cluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS' } {
  const trimmed = String(unitName || '').trim();
  const lower = trimmed.toLowerCase();
  const found = units.find(
    (u) =>
      u.name.toLowerCase() === lower ||
      (u.shortName && u.shortName.toLowerCase() === lower)
  );
  if (found) {
    return { unitId: found.id, unitName: found.name, cluster: found.cluster };
  }
  const fallbackId =
    trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'unit-custom';
  return {
    unitId: fallbackId,
    unitName: trimmed,
    cluster: getEmployeeCluster(trimmed),
  };
}

/**
 * Ensures every distinct (unitName, jabatan) held by employees in Master Data has
 * a corresponding AbkPosition record so Peta Jabatan & ABK never misses edited job titles.
 */
export function reconcileAbkPositionsWithEmployees(
  abkPositions: AbkPosition[],
  employees: Employee[],
  units: UnitLookupRef[] = []
): { positions: AbkPosition[]; added: AbkPosition[] } {
  const existingKeys = new Set(
    abkPositions.map(
      (p) => `${String(p.unitName || '').trim().toLowerCase()}|${normalizeJabatan(p.jabatan)}`
    )
  );
  const usedIds = new Set(abkPositions.map((p) => p.id));
  const added: AbkPosition[] = [];

  for (const emp of employees) {
    const rawUnit = (emp.tempatBertugas || '').trim();
    const rawJab = (emp.jabatan || '').trim();
    if (!rawUnit || !rawJab || rawJab === '-') continue;

    const normJab = normalizeJabatan(rawJab);
    if (!normJab) continue;

    const key = `${rawUnit.toLowerCase()}|${normJab}`;
    if (existingKeys.has(key)) continue;

    const meta = resolveUnitMeta(rawUnit, units);
    let candidateId = buildAutoAbkId(meta.unitName, rawJab);
    while (usedIds.has(candidateId)) {
      candidateId = `${candidateId.slice(0, 114)}-${usedIds.size}`;
    }

    const newPos: AbkPosition = {
      id: candidateId,
      unitId: meta.unitId,
      unitName: meta.unitName,
      cluster: meta.cluster,
      jabatan: rawJab,
      kelasJabatan: resolveKelasJabatan(rawJab, meta.unitName),
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    };

    existingKeys.add(key);
    usedIds.add(candidateId);
    added.push(newPos);
  }

  return {
    positions: added.length > 0 ? [...abkPositions, ...added] : abkPositions,
    added,
  };
}

/** Propagates a Jabatan rename from Peta Jabatan back to matching employees in the same unit */
export function applyJabatanRenameToEmployees(
  employees: Employee[],
  unitName: string,
  oldJabatan: string,
  newJabatan: string
): { employees: Employee[]; updated: Employee[] } {
  const targetUnit = String(unitName || '').trim().toLowerCase();
  const targetOldJab = normalizeJabatan(oldJabatan);
  const cleanNewJab = String(newJabatan || '').trim();
  if (!cleanNewJab || targetOldJab === normalizeJabatan(cleanNewJab)) {
    return { employees, updated: [] };
  }

  const updated: Employee[] = [];
  const next = employees.map((emp) => {
    if (
      String(emp.tempatBertugas || '').trim().toLowerCase() === targetUnit &&
      normalizeJabatan(emp.jabatan) === targetOldJab
    ) {
      const nextEmp = { ...emp, jabatan: cleanNewJab };
      updated.push(nextEmp);
      return nextEmp;
    }
    return emp;
  });

  return { employees: updated.length > 0 ? next : employees, updated };
}

/** Fill Rate = (Total B / Total K) × 100% rounded to 1 decimal place */
export function computeFillRate(totalB: number, totalK: number): number {
  if (totalK <= 0) return 0;
  return Math.round((totalB / totalK) * 1000) / 10;
}

/** Usulan Formasi Baru (Renbut CASN) = if S < 0 then max(0, |S| - Kuota Kemenkes) else 0 */
export function computeUsulanFormasi(selisih: number, kuotaKemenkes: number): number {
  if (selisih >= 0) return 0;
  return Math.max(0, Math.abs(selisih) - Math.max(0, kuotaKemenkes));
}

/**
 * Computes real-time ABK reconciliation strictly excluding active Tugas Belajar employees
 * from Eksisting Aktif (B). Also auto-includes any (unit, jabatan) held by employees
 * that is not yet listed in abkPositions so edited/new job titles always stay synced.
 */
export function computeAbkRows(
  abkPositions: AbkPosition[],
  employees: Employee[],
  cutOffIso: string
): ComputedAbkRow[] {
  const { positions: effectivePositions, added } = reconcileAbkPositionsWithEmployees(
    abkPositions,
    employees
  );
  const autoIds = new Set(added.map((a) => a.id));

  return effectivePositions.map((pos) => {
    const targetUnit = String(pos.unitName || '').trim().toLowerCase();
    const targetJab = normalizeJabatan(pos.jabatan);

    const matched = employees.filter(
      (e) =>
        String(e.tempatBertugas || '').trim().toLowerCase() === targetUnit &&
        normalizeJabatan(e.jabatan) === targetJab
    );

    const tubelOccupants = matched.filter((e) => isTubelActive(e, cutOffIso));
    const occupants = matched.filter((e) => !isTubelActive(e, cutOffIso));
    const akanPensiun1Tahun = occupants.filter((e) => {
      const bup = getBupDate(e);
      if (!bup) return false;
      const diff = daysBetweenIso(cutOffIso, bup);
      return diff >= 0 && diff <= 365;
    }).length;

    const eksistingAktif = occupants.length;
    const selisih = eksistingAktif - pos.standarAbk;
    const fillRate = computeFillRate(eksistingAktif, pos.standarAbk);
    const statusAbk: ComputedAbkRow['statusAbk'] =
      selisih < 0 ? 'Kurang' : selisih > 0 ? 'Surplus' : 'Ideal';
    const usulanFormasi = computeUsulanFormasi(selisih, pos.kuotaKemenkes);

    return {
      ...pos,
      eksistingAktif,
      jumlahTubel: tubelOccupants.length,
      akanPensiun1Tahun,
      selisih,
      fillRate,
      statusAbk,
      usulanFormasi,
      occupants,
      tubelOccupants,
      ...(autoIds.has(pos.id) ? { isAutoSynced: true } : {}),
    };
  });
}

export interface SpptRecommendation {
  jabatan: string;
  dariUnit: string;
  keUnit: string;
  surplusCount: number;
  deficitCount: number;
  rekomendasiJumlah: number;
}

/** Matches surplus Puskesmas/units to deficit units for the exact same Jabatan */
export function generateSpptRecommendations(rows: ComputedAbkRow[]): SpptRecommendation[] {
  const byJabatan = new Map<string, ComputedAbkRow[]>();
  for (const r of rows) {
    const key = normalizeJabatan(r.jabatan);
    if (!byJabatan.has(key)) byJabatan.set(key, []);
    byJabatan.get(key)!.push(r);
  }

  const recs: SpptRecommendation[] = [];
  for (const [, group] of byJabatan) {
    const surpluses = group
      .filter((r) => r.selisih > 0)
      .map((r) => ({ unit: r.unitName, jab: r.jabatan, avail: r.selisih }))
      .sort((a, b) => b.avail - a.avail);
    const deficits = group
      .filter((r) => r.selisih < 0)
      .map((r) => ({ unit: r.unitName, jab: r.jabatan, need: Math.abs(r.selisih) }))
      .sort((a, b) => b.need - a.need);

    let i = 0;
    let j = 0;
    while (i < surpluses.length && j < deficits.length) {
      const move = Math.min(surpluses[i].avail, deficits[j].need);
      if (move > 0) {
        recs.push({
          jabatan: surpluses[i].jab,
          dariUnit: surpluses[i].unit,
          keUnit: deficits[j].unit,
          surplusCount: surpluses[i].avail,
          deficitCount: deficits[j].need,
          rekomendasiJumlah: move,
        });
      }
      surpluses[i].avail -= move;
      deficits[j].need -= move;
      if (surpluses[i].avail === 0) i++;
      if (deficits[j].need === 0) j++;
    }
  }
  return recs;
}

export function calculateRemainingAnnualLeave(
  employeeId: string,
  cutiRecords: CutiRecord[],
  year: number
): number {
  const used = cutiRecords
    .filter(
      (c) =>
        c.employeeId === employeeId &&
        c.jenisCuti === 'Tahunan' &&
        c.status !== 'Ditolak' &&
        String(c.tanggalMulai || '').startsWith(String(year))
    )
    .reduce((sum, c) => sum + (Number(c.jumlahHariKerja) || 0), 0);
  return Math.max(0, 12 - used);
}

/** Counts working days (Mon-Fri) inclusive between two ISO dates */
export function countWorkingDays(startIso: string, endIso: string): number {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (!start || !end || end < start) return 0;
  let count = 0;
  const cur = new Date(start.getTime());
  while (cur <= end) {
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

/** Detects duplicate employees by matching NIP (non-empty) or normalized name + DOB */
export function findDuplicateEmployeeIds(employees: Employee[]): string[] {
  const seenNip = new Set<string>();
  const seenNameDob = new Set<string>();
  const dupIds: string[] = [];

  for (const e of employees) {
    const nip = String(e.nip || '').replace(/\s+/g, '').trim();
    const keyName = `${String(e.nama || '').trim().toLowerCase()}|${String(e.tanggalLahir || '')}`;
    if ((nip && nip !== '-' && seenNip.has(nip)) || seenNameDob.has(keyName)) {
      dupIds.push(e.id);
    } else {
      if (nip && nip !== '-') seenNip.add(nip);
      seenNameDob.add(keyName);
    }
  }
  return dupIds;
}

/** Builds unified Early Warning Radar list relative to the selected Cut-Off date */
export function buildEarlyWarnings(
  employees: Employee[],
  cutiRecords: CutiRecord[],
  mutasiRecords: MutasiRecord[],
  cutOffIso: string
): EarlyWarningItem[] {
  const items: EarlyWarningItem[] = [];

  for (const emp of employees) {
    // 1. KGB <= 90 hari or overdue
    const nextKgb = getNextKgbDate(emp);
    if (nextKgb) {
      const diff = daysBetweenIso(cutOffIso, nextKgb);
      if (diff <= 90) {
        items.push({
          id: `kgb-${emp.id}`,
          employeeId: emp.id,
          nama: emp.nama,
          nip: emp.nip,
          unit: emp.tempatBertugas,
          jenis: 'KGB',
          labelJenis: 'KGB 2 Tahunan',
          jatuhTempo: nextKgb,
          sisaHari: diff,
          status: diff < 0 ? 'Terlambat' : diff <= 30 ? 'Kritis' : 'Segera',
          detail: `Gaji pokok saat ini ${formatCurrencyIdr(emp.gajiPokok)} · Gol. ${emp.golRuang}`,
          actionTarget: 'keuangan',
        });
      }
    }

    // 2. STR expiry <= 90 hari (H-90) or overdue
    if (emp.strBerlakuSampai) {
      const diff = daysBetweenIso(cutOffIso, emp.strBerlakuSampai);
      if (diff <= 90) {
        items.push({
          id: `str-${emp.id}`,
          employeeId: emp.id,
          nama: emp.nama,
          nip: emp.nip,
          unit: emp.tempatBertugas,
          jenis: 'STR',
          labelJenis: 'Masa Berlaku STR',
          jatuhTempo: emp.strBerlakuSampai,
          sisaHari: diff,
          status: diff < 0 ? 'Terlambat' : diff <= 45 ? 'Kritis' : 'Segera',
          detail: `${emp.jabatan} · Perlu pembaruan STR seumur hidup/perpanjangan`,
          actionTarget: 'pegawai',
        });
      }
    }

    // 3. PPPK Contract expiry <= 180 hari
    if (emp.statusKepegawaian === 'PPPK' && emp.kontrakBerakhir) {
      const diff = daysBetweenIso(cutOffIso, emp.kontrakBerakhir);
      if (diff <= 180) {
        items.push({
          id: `pppk-${emp.id}`,
          employeeId: emp.id,
          nama: emp.nama,
          nip: emp.nip,
          unit: emp.tempatBertugas,
          jenis: 'KONTRAK_PPPK',
          labelJenis: 'Kontrak PPPK',
          jatuhTempo: emp.kontrakBerakhir,
          sisaHari: diff,
          status: diff < 0 ? 'Terlambat' : diff <= 60 ? 'Kritis' : 'Segera',
          detail: `Perjanjian kerja PPPK Gol. ${emp.golRuang} perlu evaluasi perpanjangan`,
          actionTarget: 'pegawai',
        });
      }
    }

    // 4. Pensiun BUP <= 365 hari
    const bupDate = getBupDate(emp);
    if (bupDate && emp.statusKepegawaian !== 'Non-ASN') {
      const diff = daysBetweenIso(cutOffIso, bupDate);
      if (diff <= 365) {
        items.push({
          id: `bup-${emp.id}`,
          employeeId: emp.id,
          nama: emp.nama,
          nip: emp.nip,
          unit: emp.tempatBertugas,
          jenis: 'PENSIUN_BUP',
          labelJenis: `Pensiun BUP (${emp.bupAge} thn)`,
          jatuhTempo: bupDate,
          sisaHari: diff,
          status: diff < 0 ? 'Terlambat' : diff <= 90 ? 'Kritis' : 'Segera',
          detail: `${emp.jabatan} · Persiapan berkas pensiun & suksesi jabatan`,
          actionTarget: 'layanan',
          actionSubTab: 'pensiun',
        });
      }
    }

    // 5. KP (Kenaikan Pangkat) <= 90 hari
    const nextKp = getNextKpDate(emp);
    if (nextKp && getNextGolongan(emp.golRuang)) {
      const diff = daysBetweenIso(cutOffIso, nextKp);
      if (diff <= 90) {
        items.push({
          id: `kp-${emp.id}`,
          employeeId: emp.id,
          nama: emp.nama,
          nip: emp.nip,
          unit: emp.tempatBertugas,
          jenis: 'KP',
          labelJenis: 'Kenaikan Pangkat',
          jatuhTempo: nextKp,
          sisaHari: diff,
          status: diff < 0 ? 'Terlambat' : diff <= 30 ? 'Kritis' : 'Segera',
          detail: `Proyeksi dari ${emp.golRuang} ke ${getNextGolongan(emp.golRuang)}`,
          actionTarget: 'layanan',
          actionSubTab: 'kp',
        });
      }
    }
  }

  // 6. Pending Cuti / Mutasi approvals (strictly synced to existing Master Pegawai)
  const empById = new Map(employees.map((e) => [e.id, e]));

  for (const c of cutiRecords) {
    if (c.status === 'Menunggu Atasan' || c.status === 'Menunggu Kasubag') {
      const emp = empById.get(c.employeeId);
      if (!emp) continue;
      items.push({
        id: `cuti-${c.id}`,
        employeeId: emp.id,
        nama: emp.nama,
        nip: emp.nip,
        unit: emp.tempatBertugas,
        jenis: 'CUTI_MUTASI',
        labelJenis: `Cuti ${c.jenisCuti}`,
        jatuhTempo: c.tanggalMulai,
        sisaHari: daysBetweenIso(cutOffIso, c.tanggalMulai),
        status: 'Menunggu',
        detail: `${c.status} · ${c.jumlahHariKerja} hari kerja`,
        actionTarget: 'layanan',
        actionSubTab: 'cuti',
      });
    }
  }

  for (const m of mutasiRecords) {
    if (m.status !== 'SK Diterbitkan') {
      const emp = empById.get(m.employeeId);
      if (!emp) continue;
      items.push({
        id: `mutasi-${m.id}`,
        employeeId: emp.id,
        nama: emp.nama,
        nip: emp.nip,
        unit: emp.tempatBertugas,
        jenis: 'CUTI_MUTASI',
        labelJenis: m.jenis,
        jatuhTempo: m.tmtSk,
        sisaHari: daysBetweenIso(cutOffIso, m.tmtSk),
        status: 'Menunggu',
        detail: `${m.status} · Tujuan: ${m.unitTujuan}`,
        actionTarget: 'layanan',
        actionSubTab: 'mutasi',
      });
    }
  }

  return items.sort((a, b) => a.sisaHari - b.sisaHari);
}

/** Sorts employees in DUK (Daftar Urut Kepangkatan) order */
export function sortDuk(employees: Employee[]): Employee[] {
  return [...employees].sort((a, b) => {
    const ga = GOLONGAN_ORDER.indexOf(String(a.golRuang || '').trim());
    const gb = GOLONGAN_ORDER.indexOf(String(b.golRuang || '').trim());
    if (ga !== gb) return gb - ga; // Higher rank first
    const ta = a.tmtPangkatTerakhir || a.tmtCpns || '9999-99-99';
    const tb = b.tmtPangkatTerakhir || b.tmtCpns || '9999-99-99';
    if (ta !== tb) return ta.localeCompare(tb); // Earlier TMT first
    const ca = a.tmtCpns || '9999-99-99';
    const cb = b.tmtCpns || '9999-99-99';
    if (ca !== cb) return ca.localeCompare(cb);
    return String(a.tanggalLahir || '').localeCompare(String(b.tanggalLahir || '')); // Older first
  });
}

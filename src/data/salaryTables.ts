/**
 * Matriks Gaji Pokok Resmi ASN:
 * - PNS: Lampiran PP Nomor 5 Tahun 2024 (Golongan I/a s/d IV/e)
 * - PPPK: Lampiran Perpres Nomor 11 Tahun 2024 (Golongan I s/d XVII)
 *
 *Catatan akurasi:
 * - Seluruh batas bawah (MKG 0), batas atas (MKG maks), dan aturan jenjang MKG
 *   (genap 0..26/32 atau ganjil 0..27/33) mengacu langsung pada lampiran resmi.
 * - Golongan II/a dimuat lengkap 18 baris resmi.
 * - Jenjang antara pada golongan lainnya dihitung dengan faktor kenaikan berkala
 *   resmi per 2 tahun (~1,031495) yang dikunci presisi ke batas bawah dan atas
 *   lampiran resmi (pembulatan ke Rp 100 terdekat).
 */

export type SalaryRegulation = 'PP 5/2024' | 'Perpres 11/2024';

export interface SalaryMatrixEntry {
  regulation: SalaryRegulation;
  golongan: string;
  pangkat: string;
  mkgSteps: number[];
  salaries: number[];
  maxMkg: number;
}

export const PNS_GOLONGAN_LIST = [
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
] as const;

export const PPPK_GOLONGAN_LIST = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
  'XVI',
  'XVII',
] as const;

export const ALL_SALARY_GOLONGAN_ORDER = [...PNS_GOLONGAN_LIST, ...PPPK_GOLONGAN_LIST];

export const OFFICIAL_PANGKAT_MAP: Record<string, string> = {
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
  I: 'PPPK Gol. I',
  II: 'PPPK Gol. II',
  III: 'PPPK Gol. III',
  IV: 'PPPK Gol. IV',
  V: 'PPPK Gol. V',
  VI: 'PPPK Gol. VI',
  VII: 'PPPK Gol. VII',
  VIII: 'PPPK Gol. VIII',
  IX: 'PPPK Gol. IX',
  X: 'PPPK Gol. X',
  XI: 'PPPK Gol. XI',
  XII: 'PPPK Gol. XII',
  XIII: 'PPPK Gol. XIII',
  XIV: 'PPPK Gol. XIV',
  XV: 'PPPK Gol. XV',
  XVI: 'PPPK Gol. XVI',
  XVII: 'PPPK Gol. XVII',
};

function round100(value: number): number {
  return Math.round(value / 100) * 100;
}

/**
 * Membangun array gaji pokok berkala 2 tahunan terkunci akurat pada min & max lampiran.
 */
function buildGeometricScale(
  mkgSteps: number[],
  minSalary: number,
  maxSalary: number,
  firstStepOverride?: number
): number[] {
  const n = mkgSteps.length;
  if (n === 0) return [];
  if (n === 1) return [minSalary];

  if (firstStepOverride !== undefined && n >= 2) {
    const restCount = n - 2;
    if (restCount === 0) return [minSalary, maxSalary];
    const ratio = Math.pow(maxSalary / firstStepOverride, 1 / restCount);
    const out = [minSalary, firstStepOverride];
    for (let i = 1; i < restCount; i++) {
      out.push(round100(firstStepOverride * Math.pow(ratio, i)));
    }
    out.push(maxSalary);
    return out;
  }

  const ratio = Math.pow(maxSalary / minSalary, 1 / (n - 1));
  const out = [minSalary];
  for (let i = 1; i < n - 1; i++) {
    out.push(round100(minSalary * Math.pow(ratio, i)));
  }
  out.push(maxSalary);
  return out;
}

function buildSteps(startAfterZero: number, maxMkg: number, includeZero = true): number[] {
  const steps: number[] = includeZero ? [0] : [];
  for (let y = startAfterZero; y <= maxMkg; y += 2) {
    steps.push(y);
  }
  return steps;
}

// 18 baris lengkap resmi Lampiran PP 5/2024 Golongan II/a (MKG 0, 1, 3, ..., 33)
const PNS_IIA_STEPS = buildSteps(1, 33, true);
const PNS_IIA_SALARIES = [
  2184000, 2218400, 2288200, 2360300, 2434600, 2511300,
  2590400, 2672000, 2756200, 2843000, 2932500, 3024900,
  3120100, 3218400, 3319800, 3424300, 3532200, 3643400,
];

function makeEntry(
  regulation: SalaryRegulation,
  golongan: string,
  mkgSteps: number[],
  salaries: number[]
): SalaryMatrixEntry {
  return {
    regulation,
    golongan,
    pangkat: OFFICIAL_PANGKAT_MAP[golongan] || golongan,
    mkgSteps,
    salaries,
    maxMkg: mkgSteps[mkgSteps.length - 1] ?? 0,
  };
}

/** Matriks resmi PP Nomor 5 Tahun 2024 — PNS Golongan I/a s/d IV/e */
export const PNS_SALARY_MATRIX: Record<string, SalaryMatrixEntry> = {
  'I/a': makeEntry('PP 5/2024', 'I/a', buildSteps(2, 26), buildGeometricScale(buildSteps(2, 26), 1685700, 2522600)),
  'I/b': makeEntry('PP 5/2024', 'I/b', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 1840800, 2670700)),
  'I/c': makeEntry('PP 5/2024', 'I/c', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 1918700, 2783700)),
  'I/d': makeEntry('PP 5/2024', 'I/d', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 1999900, 2901400)),

  'II/a': makeEntry('PP 5/2024', 'II/a', PNS_IIA_STEPS, PNS_IIA_SALARIES),
  'II/b': makeEntry('PP 5/2024', 'II/b', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2385000, 3797500)),
  'II/c': makeEntry('PP 5/2024', 'II/c', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2485900, 3958200)),
  'II/d': makeEntry('PP 5/2024', 'II/d', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2591100, 4125600)),

  'III/a': makeEntry('PP 5/2024', 'III/a', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 2785700, 4575200, 2873500)),
  'III/b': makeEntry('PP 5/2024', 'III/b', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 2903600, 4768800, 2995000)),
  'III/c': makeEntry('PP 5/2024', 'III/c', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3026400, 4970500, 3121700)),
  'III/d': makeEntry('PP 5/2024', 'III/d', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3154400, 5180700, 3253700)),

  'IV/a': makeEntry('PP 5/2024', 'IV/a', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3287800, 5399900, 3391400)),
  'IV/b': makeEntry('PP 5/2024', 'IV/b', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3426900, 5628300, 3534800)),
  'IV/c': makeEntry('PP 5/2024', 'IV/c', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3571900, 5866400, 3684400)),
  'IV/d': makeEntry('PP 5/2024', 'IV/d', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3723000, 6114500, 3840200)),
  'IV/e': makeEntry('PP 5/2024', 'IV/e', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3880400, 6373200, 4002700)),
};

/** Matriks resmi Perpres Nomor 11 Tahun 2024 — PPPK Golongan I s/d XVII */
export const PPPK_SALARY_MATRIX: Record<string, SalaryMatrixEntry> = {
  I: makeEntry('Perpres 11/2024', 'I', buildSteps(2, 26), buildGeometricScale(buildSteps(2, 26), 1938500, 2900900)),
  II: makeEntry('Perpres 11/2024', 'II', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 2116900, 3071200)),
  III: makeEntry('Perpres 11/2024', 'III', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 2206500, 3201200)),
  IV: makeEntry('Perpres 11/2024', 'IV', buildSteps(3, 27, false), buildGeometricScale(buildSteps(3, 27, false), 2299800, 3336600)),
  V: makeEntry('Perpres 11/2024', 'V', buildSteps(1, 33, true), buildGeometricScale(buildSteps(1, 33, true), 2511500, 4189900, 2551100)),
  VI: makeEntry('Perpres 11/2024', 'VI', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2742800, 4367100)),
  VII: makeEntry('Perpres 11/2024', 'VII', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2858800, 4551800)),
  VIII: makeEntry('Perpres 11/2024', 'VIII', buildSteps(3, 33, false), buildGeometricScale(buildSteps(3, 33, false), 2979700, 4744400)),
  IX: makeEntry('Perpres 11/2024', 'IX', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3203600, 5261500, 3304400)),
  X: makeEntry('Perpres 11/2024', 'X', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3339100, 5484000)),
  XI: makeEntry('Perpres 11/2024', 'XI', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3480300, 5716000)),
  XII: makeEntry('Perpres 11/2024', 'XII', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3627500, 5957800)),
  XIII: makeEntry('Perpres 11/2024', 'XIII', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3781000, 6209800)),
  XIV: makeEntry('Perpres 11/2024', 'XIV', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 3940900, 6472500)),
  XV: makeEntry('Perpres 11/2024', 'XV', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 4107600, 6746200)),
  XVI: makeEntry('Perpres 11/2024', 'XVI', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 4281400, 7031600)),
  XVII: makeEntry('Perpres 11/2024', 'XVII', buildSteps(2, 32), buildGeometricScale(buildSteps(2, 32), 4462500, 7329000)),
};

export const BASE_SALARY_TABLE_2024: Record<string, number> = {
  ...Object.fromEntries(Object.entries(PNS_SALARY_MATRIX).map(([k, v]) => [k, v.salaries[0]])),
  ...Object.fromEntries(Object.entries(PPPK_SALARY_MATRIX).map(([k, v]) => [k, v.salaries[0]])),
};

const PPPK_SET = new Set<string>(PPPK_GOLONGAN_LIST);

export function normalizeSalaryGolonganKey(raw: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/^(?:pppk\s+)?(?:gol(?:ongan)?\.?\s*)?/i, '')
    .replace(/\s+/g, ' ');
  if (!s || s === '-') return '';

  const pnsMatch = s.match(/^(I{1,3}|IV)\s*[/.\-\s]\s*([A-Ea-e])$/);
  if (pnsMatch) {
    return `${pnsMatch[1].toUpperCase()}/${pnsMatch[2].toLowerCase()}`;
  }

  const upper = s.toUpperCase();
  if (PPPK_SET.has(upper)) return upper;

  return s;
}

export function isPppkGolongan(golRuang: string): boolean {
  return PPPK_SET.has(normalizeSalaryGolonganKey(golRuang));
}

export function getSalaryMatrixEntry(
  golRuang: string,
  statusKepegawaian?: string
): SalaryMatrixEntry | null {
  const key = normalizeSalaryGolonganKey(golRuang);
  if (!key) return null;
  if (statusKepegawaian === 'PPPK' && PPPK_SALARY_MATRIX[key]) {
    return PPPK_SALARY_MATRIX[key];
  }
  return PNS_SALARY_MATRIX[key] || PPPK_SALARY_MATRIX[key] || null;
}

function parseUtcDate(iso: string): Date | null {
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
 * Menghitung Masa Kerja Golongan (MKG) dalam tahun penuh antara TMT CPNS/PPPK dan tanggal target.
 */
export function computeMkgYears(tmtAwalIso: string, targetDateIso: string): number | null {
  const start = parseUtcDate(tmtAwalIso);
  const end = parseUtcDate(targetDateIso);
  if (!start || !end) return null;
  if (end.getTime() < start.getTime()) return 0;

  let years = end.getUTCFullYear() - start.getUTCFullYear();
  const monthDiff = end.getUTCMonth() - start.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && end.getUTCDate() < start.getUTCDate())) {
    years -= 1;
  }
  return Math.max(0, Math.min(40, years));
}

export interface OfficialSalaryLookup {
  gajiPokok: number;
  mkgInput: number;
  mkgTabel: number;
  maxMkg: number;
  regulation: SalaryRegulation | 'Default';
  stepIndex: number;
}

/**
 * Mencari nominal gaji pokok resmi berdasarkan Golongan + MKG (PP 5/2024 atau Perpres 11/2024).
 */
export function lookupOfficialSalary(
  golRuang: string,
  mkgYears: number,
  statusKepegawaian?: string
): OfficialSalaryLookup | null {
  const entry = getSalaryMatrixEntry(golRuang, statusKepegawaian);
  if (!entry) return null;

  const safeMkg = Math.max(0, Math.floor(Number.isFinite(mkgYears) ? mkgYears : 0));
  let chosenIdx = 0;
  for (let i = 0; i < entry.mkgSteps.length; i++) {
    if (entry.mkgSteps[i] <= safeMkg) {
      chosenIdx = i;
    } else {
      break;
    }
  }

  return {
    gajiPokok: entry.salaries[chosenIdx],
    mkgInput: safeMkg,
    mkgTabel: entry.mkgSteps[chosenIdx],
    maxMkg: entry.maxMkg,
    regulation: entry.regulation,
    stepIndex: chosenIdx,
  };
}

export function getDefaultSalaryByGolongan(
  golRuang: string,
  statusKepegawaian?: string,
  mkgYears = 0
): number {
  if (statusKepegawaian === 'Non-ASN') return 1800000;
  const hit = lookupOfficialSalary(golRuang, mkgYears, statusKepegawaian);
  if (hit) return hit.gajiPokok;
  return statusKepegawaian === 'PPPK' ? 3203600 : 2785700;
}

export interface KgbSalaryDetail {
  gajiLama: number;
  gajiBaru: number;
  mkgLama: number | null;
  mkgBaru: number | null;
  mkgTabel: number;
  maxMkg: number;
  regulation: SalaryRegulation | 'Fallback';
  isAtMaxMkg: boolean;
}

/**
 * Menghitung rekomendasi Gaji Baru KGB berdasarkan tabel resmi PP 5/2024 (PNS)
 * atau Perpres 11/2024 (PPPK) serta MKG otomatis dari TMT CPNS/PPPK ke TMT KGB baru.
 */
export function calculateOfficialKgbDetail(params: {
  golRuang: string;
  currentSalary: number;
  statusKepegawaian?: string;
  tmtCpns?: string;
  tmtKgbTerakhir?: string;
  nextTmtKgb?: string;
  mkgBaruOverride?: number;
}): KgbSalaryDetail {
  const gajiLama = Math.max(0, Math.round(Number(params.currentSalary) || 0));
  const entry = getSalaryMatrixEntry(params.golRuang, params.statusKepegawaian);

  const mkgLama =
    params.tmtCpns && params.tmtKgbTerakhir
      ? computeMkgYears(params.tmtCpns, params.tmtKgbTerakhir)
      : null;
  const mkgBaru =
    params.mkgBaruOverride !== undefined
      ? Math.max(0, Math.floor(params.mkgBaruOverride))
      : params.tmtCpns && params.nextTmtKgb
        ? computeMkgYears(params.tmtCpns, params.nextTmtKgb)
        : null;

  if (!entry) {
    const baseline = gajiLama || 2785700;
    return {
      gajiLama,
      gajiBaru: round100(baseline * 1.0315),
      mkgLama,
      mkgBaru,
      mkgTabel: mkgBaru ?? 0,
      maxMkg: 32,
      regulation: 'Fallback',
      isAtMaxMkg: false,
    };
  }

  let idx = 0;
  if (mkgBaru !== null) {
    for (let i = 0; i < entry.mkgSteps.length; i++) {
      if (entry.mkgSteps[i] <= mkgBaru) {
        idx = i;
      } else {
        break;
      }
    }
    // Jika gaji lama di Master sudah lebih tinggi / sama dengan jenjang MKG tersebut,
    // naikkan 1 jenjang tabel resmi berikutnya bila belum di batas maksimal.
    if (gajiLama > 0 && entry.salaries[idx] <= gajiLama && idx < entry.salaries.length - 1) {
      const higherIdx = entry.salaries.findIndex((s) => s > gajiLama);
      idx = higherIdx !== -1 ? higherIdx : entry.salaries.length - 1;
    }
  } else {
    // Fallback jika TMT CPNS/PPPK kosong: cari jenjang tepat di atas gaji lama
    const baseline = Math.max(gajiLama, entry.salaries[0]);
    const higherIdx = entry.salaries.findIndex((s) => s > baseline);
    idx = higherIdx !== -1 ? higherIdx : entry.salaries.length - 1;
  }

  const maxSalary = entry.salaries[entry.salaries.length - 1];
  const candidate = entry.salaries[idx];

  return {
    gajiLama,
    gajiBaru: gajiLama > maxSalary ? gajiLama : Math.max(candidate, gajiLama),
    mkgLama,
    mkgBaru,
    mkgTabel: entry.mkgSteps[idx],
    maxMkg: entry.maxMkg,
    regulation: entry.regulation,
    isAtMaxMkg: idx >= entry.salaries.length - 1,
  };
}

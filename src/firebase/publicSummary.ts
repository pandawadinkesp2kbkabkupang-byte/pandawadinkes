import { Employee } from '../types';
import { getEmployeeCluster } from '../utils/calculations';

export interface PublicClusterBucket {
  total: number;
  pns: number;
  pppk: number;
  nonAsn: number;
  male: number;
  female: number;
  highEd: number;
  ageSum: number;
  ageCount: number;
  ageFemale: number[]; // length 5: <30, 30-39, 40-49, 50-55, >=56
  ageMale: number[]; // length 5
  eduDinkes: number[]; // length 5: D3, D4/S1, Profesi/Sp, S2/S3, Lainnya
  eduLab: number[]; // length 5
  eduPkm: number[]; // length 5
  ranks: number[]; // length 6: Gol IV, Gol III, Gol II, Gol I, PPPK, Non-ASN
}

export interface UnitCountBreakdown {
  total: number;
  pns: number;
  pppk: number;
  nonAsn: number;
}

export interface PublicSummary {
  total: number;
  pns: number;
  pppk: number;
  nonAsn: number;
  dinkes: number;
  nonDinkes: number;
  unitCounts: Record<string, UnitCountBreakdown>;
  buckets: {
    ALL: PublicClusterBucket;
    DINKES: PublicClusterBucket;
    UPTD: PublicClusterBucket;
  };
}

function emptyBucket(): PublicClusterBucket {
  return {
    total: 0,
    pns: 0,
    pppk: 0,
    nonAsn: 0,
    male: 0,
    female: 0,
    highEd: 0,
    ageSum: 0,
    ageCount: 0,
    ageFemale: [0, 0, 0, 0, 0],
    ageMale: [0, 0, 0, 0, 0],
    eduDinkes: [0, 0, 0, 0, 0],
    eduLab: [0, 0, 0, 0, 0],
    eduPkm: [0, 0, 0, 0, 0],
    ranks: [0, 0, 0, 0, 0, 0],
  };
}

function addEmployeeToBucket(bucket: PublicClusterBucket, e: Employee, currentYear: number): void {
  bucket.total += 1;
  if (e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS') bucket.pns += 1;
  else if (e.statusKepegawaian === 'PPPK') bucket.pppk += 1;
  else bucket.nonAsn += 1;

  if (e.jenisKelamin === 'L') bucket.male += 1;
  else bucket.female += 1;

  const p = (e.pendidikan || '').toUpperCase();
  if (p.includes('S1') || p.includes('D4') || p.includes('PROFESI') || p.includes('SP') || p.includes('S2') || p.includes('S3')) {
    bucket.highEd += 1;
  }

  const y = parseInt((e.tanggalLahir || '').slice(0, 4), 10);
  if (Number.isFinite(y) && y >= 1945 && y <= currentYear) {
    const age = currentYear - y;
    bucket.ageSum += age;
    bucket.ageCount += 1;
    const idx = age < 30 ? 0 : age < 40 ? 1 : age < 50 ? 2 : age < 56 ? 3 : 4;
    if (e.jenisKelamin === 'L') bucket.ageMale[idx] += 1;
    else bucket.ageFemale[idx] += 1;
  }

  const eduIdx = p.includes('D3')
    ? 0
    : p.includes('PROFESI') || p.includes('SP')
      ? 2
      : p.includes('S2') || p.includes('S3')
        ? 3
        : p.includes('S1') || p.includes('D4')
          ? 1
          : 4;
  const cl = getEmployeeCluster(e.tempatBertugas);
  if (cl === 'DINKES') bucket.eduDinkes[eduIdx] += 1;
  else if (cl === 'LABKESDA') bucket.eduLab[eduIdx] += 1;
  else bucket.eduPkm[eduIdx] += 1;

  const g = (e.golRuang || '').trim().toUpperCase();
  if (e.statusKepegawaian === 'PPPK') bucket.ranks[4] += 1;
  else if (e.statusKepegawaian === 'Non-ASN') bucket.ranks[5] += 1;
  else if (g.startsWith('IV')) bucket.ranks[0] += 1;
  else if (g.startsWith('III')) bucket.ranks[1] += 1;
  else if (g.startsWith('II')) bucket.ranks[2] += 1;
  else if (g.startsWith('I')) bucket.ranks[3] += 1;
  else bucket.ranks[5] += 1;
}

/**
 * Computes a strictly non-PII aggregate summary matching every KPI, chart,
 * and map pin shown on the Public Portal (no names, NIPs, phones, or DOBs).
 */
export function buildPublicSummary(employees: Employee[]): PublicSummary {
  const currentYear = new Date().getFullYear();
  const unitCounts: Record<string, UnitCountBreakdown> = {};
  const allBucket = emptyBucket();
  const dinkesBucket = emptyBucket();
  const uptdBucket = emptyBucket();

  for (const e of employees) {
    const unit = e.tempatBertugas || 'Tidak Diketahui';
    if (!unitCounts[unit]) {
      unitCounts[unit] = { total: 0, pns: 0, pppk: 0, nonAsn: 0 };
    }
    unitCounts[unit].total += 1;
    if (e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS') unitCounts[unit].pns += 1;
    else if (e.statusKepegawaian === 'PPPK') unitCounts[unit].pppk += 1;
    else unitCounts[unit].nonAsn += 1;

    addEmployeeToBucket(allBucket, e, currentYear);
    if (getEmployeeCluster(unit) === 'DINKES') addEmployeeToBucket(dinkesBucket, e, currentYear);
    else addEmployeeToBucket(uptdBucket, e, currentYear);
  }

  return {
    total: allBucket.total,
    pns: allBucket.pns,
    pppk: allBucket.pppk,
    nonAsn: allBucket.nonAsn,
    dinkes: dinkesBucket.total,
    nonDinkes: uptdBucket.total,
    unitCounts,
    buckets: {
      ALL: allBucket,
      DINKES: dinkesBucket,
      UPTD: uptdBucket,
    },
  };
}

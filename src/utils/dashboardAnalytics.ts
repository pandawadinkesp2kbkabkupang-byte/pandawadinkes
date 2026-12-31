import { EarlyWarningItem, Employee, WarningType } from '../types';
import { ComputedAbkRow, calculateAgeYears, getEmployeeCluster, isTubelActive } from './calculations';

export interface ClusterDistributionItem {
  key: 'DINKES' | 'LABKESDA' | 'PUSKESMAS';
  label: string;
  pegawaiAktif: number;
  pegawaiTubel: number;
  standarAbk: number;
  fillRate: number;
}

export interface BreakdownSlice {
  label: string;
  count: number;
  color: string;
}

export interface WarningDomainStat {
  jenis: WarningType;
  label: string;
  terlambat: number;
  kritis: number;
  segeraAtauMenunggu: number;
  total: number;
}

export interface PayrollGroupStat {
  status: 'PNS/CPNS' | 'PPPK' | 'Non-ASN';
  count: number;
  totalGajiPokok: number;
}

export interface MonthlyPayrollSummary {
  totalBulanan: number;
  rataRataPerPegawai: number;
  groups: PayrollGroupStat[];
}

export function computeClusterDistribution(
  employees: Employee[],
  abkRows: ComputedAbkRow[],
  cutOffIso: string
): ClusterDistributionItem[] {
  const configs: { key: ClusterDistributionItem['key']; label: string }[] = [
    { key: 'DINKES', label: 'Dinkes Induk' },
    { key: 'LABKESDA', label: 'UPTD Labkesda' },
    { key: 'PUSKESMAS', label: '26 Puskesmas' },
  ];

  return configs.map(({ key, label }) => {
    const emps = employees.filter((e) => getEmployeeCluster(e.tempatBertugas) === key);
    const pegawaiTubel = emps.filter((e) => isTubelActive(e, cutOffIso)).length;
    const pegawaiAktif = emps.length - pegawaiTubel;
    const rows = abkRows.filter((r) => r.cluster === key);
    const standarAbk = rows.reduce((sum, r) => sum + r.standarAbk, 0);
    const eksistingAbk = rows.reduce((sum, r) => sum + r.eksistingAktif, 0);
    const fillRate = standarAbk > 0 ? Math.round((eksistingAbk / standarAbk) * 1000) / 10 : 0;
    return {
      key,
      label,
      pegawaiAktif,
      pegawaiTubel,
      standarAbk,
      fillRate,
    };
  });
}

export function computeEducationBreakdown(employees: Employee[]): BreakdownSlice[] {
  let pasca = 0;
  let sarjana = 0;
  let diploma3 = 0;
  let dasar = 0;

  for (const emp of employees) {
    const edu = (emp.pendidikan || '').trim().toUpperCase();
    if (!edu || edu === '-') {
      dasar++;
    } else if (
      edu.includes('S3') ||
      edu.includes('S2') ||
      edu.includes('SPESIALIS') ||
      edu.includes('SP.') ||
      edu.includes('MAGISTER')
    ) {
      pasca++;
    } else if (
      edu.includes('S1') ||
      edu.includes('D4') ||
      edu.includes('D-IV') ||
      edu.includes('PROFESI') ||
      edu.includes('NERS') ||
      edu.includes('APT')
    ) {
      sarjana++;
    } else if (edu.includes('D3') || edu.includes('D-III') || edu.includes('A.MD')) {
      diploma3++;
    } else {
      dasar++;
    }
  }

  return [
    { label: 'S2 / S3 / Spesialis', count: pasca, color: '#4F46E5' },
    { label: 'S1 / D4 / Profesi', count: sarjana, color: '#0D9488' },
    { label: 'D3 / Vokasi', count: diploma3, color: '#F59E0B' },
    { label: 'SMA / D1-D2 / Lainnya', count: dasar, color: '#64748B' },
  ];
}

export function computeAgeBracketBreakdown(
  employees: Employee[],
  cutOffIso: string
): BreakdownSlice[] {
  const buckets = [
    { label: '< 30 th', count: 0, color: '#06B6D4' },
    { label: '30–39 th', count: 0, color: '#0D9488' },
    { label: '40–49 th', count: 0, color: '#3B82F6' },
    { label: '50–57 th', count: 0, color: '#F59E0B' },
    { label: '≥ 58 th', count: 0, color: '#EF4444' },
  ];

  for (const emp of employees) {
    const age = calculateAgeYears(emp.tanggalLahir, cutOffIso);
    if (age === null) continue;
    if (age < 30) buckets[0].count++;
    else if (age < 40) buckets[1].count++;
    else if (age < 50) buckets[2].count++;
    else if (age < 58) buckets[3].count++;
    else buckets[4].count++;
  }

  return buckets;
}

export function computeWarningBreakdown(warnings: EarlyWarningItem[]): WarningDomainStat[] {
  const domains: { jenis: WarningType; label: string }[] = [
    { jenis: 'KGB', label: 'KGB 2 Tahunan' },
    { jenis: 'KP', label: 'Kenaikan Pangkat' },
    { jenis: 'STR', label: 'Masa Berlaku STR' },
    { jenis: 'KONTRAK_PPPK', label: 'Kontrak PPPK' },
    { jenis: 'PENSIUN_BUP', label: 'Pensiun BUP' },
    { jenis: 'CUTI_MUTASI', label: 'Cuti / Mutasi' },
  ];

  return domains.map(({ jenis, label }) => {
    const matched = warnings.filter((w) => w.jenis === jenis);
    const terlambat = matched.filter((w) => w.status === 'Terlambat').length;
    const kritis = matched.filter((w) => w.status === 'Kritis').length;
    const segeraAtauMenunggu = matched.length - terlambat - kritis;
    return {
      jenis,
      label,
      terlambat,
      kritis,
      segeraAtauMenunggu,
      total: matched.length,
    };
  });
}

export function computeMonthlyPayrollSummary(employees: Employee[]): MonthlyPayrollSummary {
  const buckets: Record<PayrollGroupStat['status'], { count: number; totalGajiPokok: number }> = {
    'PNS/CPNS': { count: 0, totalGajiPokok: 0 },
    PPPK: { count: 0, totalGajiPokok: 0 },
    'Non-ASN': { count: 0, totalGajiPokok: 0 },
  };

  for (const emp of employees) {
    const key: PayrollGroupStat['status'] =
      emp.statusKepegawaian === 'PPPK'
        ? 'PPPK'
        : emp.statusKepegawaian === 'Non-ASN'
        ? 'Non-ASN'
        : 'PNS/CPNS';
    buckets[key].count++;
    buckets[key].totalGajiPokok += Number.isFinite(emp.gajiPokok) ? Math.max(0, emp.gajiPokok) : 0;
  }

  const groups: PayrollGroupStat[] = (['PNS/CPNS', 'PPPK', 'Non-ASN'] as const).map((status) => ({
    status,
    count: buckets[status].count,
    totalGajiPokok: buckets[status].totalGajiPokok,
  }));

  const totalBulanan = groups.reduce((sum, g) => sum + g.totalGajiPokok, 0);
  const rataRataPerPegawai = employees.length > 0 ? Math.round(totalBulanan / employees.length) : 0;

  return {
    totalBulanan,
    rataRataPerPegawai,
    groups,
  };
}

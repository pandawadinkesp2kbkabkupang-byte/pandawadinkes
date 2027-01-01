import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  Layers,
  Lock,
  PieChart,
  Search,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { ChartConfiguration } from 'chart.js';
import {
  AppState,
  EarlyWarningItem,
  ServiceSubTab,
  UserRole,
  WarningType,
  WorkspaceSection,
} from '../../types';
import { UNITS } from '../../data/units';
import {
  aggregateTopAbkDeficits,
  buildEarlyWarnings,
  computeAbkRows,
  computeFillRate,
  formatCurrencyIdr,
  formatIndoDate,
  getEmployeeCluster,
  isTubelActive,
} from '../../utils/calculations';
import {
  computeAgeBracketBreakdown,
  computeClusterDistribution,
  computeEducationBreakdown,
  computeMonthlyPayrollSummary,
  computeWarningBreakdown,
} from '../../utils/dashboardAnalytics';
import {
  DATABASE_ANJAB_ASLI_ENTRIES,
  OFFICIAL_ANJAB_DECREE_REF,
  REKAP_PETA_JABATAN_SHEETS,
  findOfficialAnjabEntry,
} from '../../data/databaseAnjabAsli';
import { hasSavedWorksheet } from '../../utils/anjabWorksheet';
import { AnomalySeverity, auditEmployeeData } from '../../utils/dataAudit';
import { exportStyledExcelTable } from '../../utils/kopSurat';
import { canAccessSection } from '../../utils/rbac';
import { ChartCanvas } from '../common/ChartCanvas';

interface DashboardViewProps {
  state: AppState;
  userRole: UserRole;
  assignedUnit?: string | null;
  cutOffDate: string;
  onChangeCutOff: (iso: string) => void;
  onNavigate: (section: WorkspaceSection, subTab?: ServiceSubTab, searchQuery?: string) => void;
}

const CUTOFF_PRESETS = [
  { label: 'Hari Ini', value: '2026-12-29' },
  { label: 'Akhir 2026', value: '2026-12-31' },
  { label: 'Akhir 2027', value: '2027-12-31' },
  { label: 'Akhir 2028', value: '2028-12-31' },
];

type DemoChartTab = 'status' | 'pendidikan' | 'usia';
type AbkChartTab = 'defisit' | 'klaster';

function formatShortCompactIdr(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (amount >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatCurrencyIdr(amount);
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  userRole,
  assignedUnit = null,
  cutOffDate,
  onChangeCutOff,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'STR_PPPK' | WarningType>('ALL');
  const [showAuditDetail, setShowAuditDetail] = useState(false);
  const [auditSeverity, setAuditSeverity] = useState<'ALL' | AnomalySeverity>('ALL');
  const [demoTab, setDemoTab] = useState<DemoChartTab>('status');
  const [abkTab, setAbkTab] = useState<AbkChartTab>('defisit');

  const warnings = useMemo(
    () => buildEarlyWarnings(state.employees, state.cutiRecords, state.mutasiRecords, cutOffDate),
    [state.employees, state.cutiRecords, state.mutasiRecords, cutOffDate]
  );

  const abkRows = useMemo(
    () => computeAbkRows(state.abkPositions, state.employees, cutOffDate),
    [state.abkPositions, state.employees, cutOffDate]
  );

  const auditSummary = useMemo(
    () =>
      auditEmployeeData(
        state.employees,
        UNITS.map((u) => u.name),
        cutOffDate
      ),
    [state.employees, cutOffDate]
  );

  const filteredAnomalies = useMemo(() => {
    if (auditSeverity === 'ALL') return auditSummary.anomalies;
    return auditSummary.anomalies.filter((a) => a.severity === auditSeverity);
  }, [auditSummary.anomalies, auditSeverity]);

  const canFixPegawai = canAccessSection(userRole, 'pegawai');
  const canOpenKeuangan = canAccessSection(userRole, 'keuangan');
  const canOpenAbk = canAccessSection(userRole, 'abk');
  const canOpenLayanan = canAccessSection(userRole, 'layanan');

  const kpis = useMemo(() => {
    const dinkes = state.employees.filter((e) => getEmployeeCluster(e.tempatBertugas) === 'DINKES').length;
    const nonDinkes = state.employees.length - dinkes;
    const tubelAktif = state.employees.filter((e) => isTubelActive(e, cutOffDate)).length;
    const kgbItems = warnings.filter((w) => w.jenis === 'KGB');
    const kgbDue = kgbItems.length;
    const kgbOverdue = kgbItems.filter((w) => w.status === 'Terlambat').length;
    const strCount = warnings.filter((w) => w.jenis === 'STR').length;
    const pppkContractCount = warnings.filter((w) => w.jenis === 'KONTRAK_PPPK').length;
    const strPppk = strCount + pppkContractCount;
    const pensiunDue = warnings.filter((w) => w.jenis === 'PENSIUN_BUP').length;
    const pendingApprovals = warnings.filter((w) => w.jenis === 'CUTI_MUTASI').length;
    const totalEksistingAktif = abkRows.reduce((sum, r) => sum + r.eksistingAktif, 0);
    const totalStandarAbk = abkRows.reduce((sum, r) => sum + r.standarAbk, 0);
    const totalSelisihAbk = abkRows.reduce((sum, r) => sum + r.selisih, 0);
    const totalUsulanFormasi = abkRows.reduce((sum, r) => sum + r.usulanFormasi, 0);
    const fillRate = computeFillRate(totalEksistingAktif, totalStandarAbk);
    let matchedOfficialRows = 0;
    let savedWorksheetRows = 0;
    for (const row of abkRows) {
      if (findOfficialAnjabEntry(row.jabatan, row.unitName, row.kelasJabatan)) {
        matchedOfficialRows++;
      }
      if (hasSavedWorksheet(row)) {
        savedWorksheetRows++;
      }
    }
    return {
      dinkes,
      nonDinkes,
      tubelAktif,
      kgbDue,
      kgbOverdue,
      strCount,
      pppkContractCount,
      strPppk,
      pensiunDue,
      pendingApprovals,
      totalEksistingAktif,
      totalStandarAbk,
      totalSelisihAbk,
      totalUsulanFormasi,
      fillRate,
      matchedOfficialRows,
      savedWorksheetRows,
      totalAbkRows: abkRows.length,
    };
  }, [state.employees, warnings, abkRows, cutOffDate]);

  const clusterStats = useMemo(
    () => computeClusterDistribution(state.employees, abkRows, cutOffDate),
    [state.employees, abkRows, cutOffDate]
  );

  const educationSlices = useMemo(
    () => computeEducationBreakdown(state.employees),
    [state.employees]
  );

  const ageBracketSlices = useMemo(
    () => computeAgeBracketBreakdown(state.employees, cutOffDate),
    [state.employees, cutOffDate]
  );

  const warningDomainStats = useMemo(
    () => computeWarningBreakdown(warnings),
    [warnings]
  );

  const payrollSummary = useMemo(
    () => computeMonthlyPayrollSummary(state.employees),
    [state.employees]
  );

  const filteredWarnings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warnings.filter((w) => {
      if (filterType === 'STR_PPPK') {
        if (w.jenis !== 'STR' && w.jenis !== 'KONTRAK_PPPK') return false;
      } else if (filterType !== 'ALL' && w.jenis !== filterType) {
        return false;
      }
      if (!q) return true;
      return (
        w.nama.toLowerCase().includes(q) ||
        w.nip.toLowerCase().includes(q) ||
        w.unit.toLowerCase().includes(q) ||
        w.labelJenis.toLowerCase().includes(q)
      );
    });
  }, [warnings, search, filterType]);

  // Demographics multi-mode chart
  const demographicsChart = useMemo<ChartConfiguration>(() => {
    if (demoTab === 'pendidikan') {
      return {
        type: 'polarArea',
        data: {
          labels: educationSlices.map((s) => s.label),
          datasets: [
            {
              data: educationSlices.map((s) => s.count),
              backgroundColor: [
                'rgba(79, 70, 229, 0.85)',
                'rgba(13, 148, 136, 0.85)',
                'rgba(245, 158, 11, 0.85)',
                'rgba(100, 116, 139, 0.78)',
              ],
              borderWidth: 2,
              borderColor: '#FFFFFF',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: { boxWidth: 11, padding: 12, font: { family: 'Plus Jakarta Sans', size: 11 } },
            },
          },
          scales: {
            r: {
              ticks: { display: false },
              grid: { color: '#E2E8F0' },
            },
          },
        },
      };
    }

    if (demoTab === 'usia') {
      return {
        type: 'bar',
        data: {
          labels: ageBracketSlices.map((b) => b.label),
          datasets: [
            {
              label: 'Jumlah Pegawai',
              data: ageBracketSlices.map((b) => b.count),
              backgroundColor: ageBracketSlices.map((b) => b.color),
              borderRadius: 8,
              barThickness: 28,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 11 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: '#F1F5F9' },
              ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
            },
          },
        },
      };
    }

    const pns = state.employees.filter(
      (e) => e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS'
    ).length;
    const pppk = state.employees.filter((e) => e.statusKepegawaian === 'PPPK').length;
    const nonAsn = state.employees.filter((e) => e.statusKepegawaian === 'Non-ASN').length;
    return {
      type: 'doughnut',
      data: {
        labels: ['PNS / CPNS', 'PPPK', 'Non-ASN'],
        datasets: [
          {
            data: [pns, pppk, nonAsn],
            backgroundColor: ['#0F766E', '#F59E0B', '#6366F1'],
            hoverBackgroundColor: ['#0D9488', '#D97706', '#4F46E5'],
            borderWidth: 3,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 11, padding: 14, font: { family: 'Plus Jakarta Sans', size: 12 } },
          },
        },
      },
    };
  }, [demoTab, state.employees, educationSlices, ageBracketSlices]);

  // ABK Deficit vs Cluster Unit Distribution Chart
  const abkAnalyticsChart = useMemo<ChartConfiguration>(() => {
    if (abkTab === 'klaster') {
      return {
        type: 'bar',
        data: {
          labels: clusterStats.map((c) => c.label),
          datasets: [
            {
              label: 'Pegawai Aktif (B)',
              data: clusterStats.map((c) => c.pegawaiAktif),
              backgroundColor: '#0D9488',
              borderRadius: 6,
            },
            {
              label: 'Standar ABK (K)',
              data: clusterStats.map((c) => c.standarAbk),
              backgroundColor: '#4F46E5',
              borderRadius: 6,
            },
            {
              label: 'Tugas Belajar',
              data: clusterStats.map((c) => c.pegawaiTubel),
              backgroundColor: '#F59E0B',
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: { boxWidth: 11, padding: 12, font: { family: 'Plus Jakarta Sans', size: 11 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#1E293B', font: { family: 'Plus Jakarta Sans', size: 11 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: '#F1F5F9' },
              ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
            },
          },
        },
      };
    }

    const sorted = aggregateTopAbkDeficits(abkRows, 6);
    const barColors = ['#DC2626', '#EA580C', '#D97706', '#F59E0B', '#0D9488', '#0284C7'];
    return {
      type: 'bar',
      data: {
        labels: sorted.map((item) => (item.label.length > 22 ? item.label.slice(0, 21) + '…' : item.label)),
        datasets: [
          {
            label: 'Kekurangan Formasi',
            data: sorted.map((item) => item.deficit),
            backgroundColor: sorted.map((_, idx) => barColors[idx % barColors.length]),
            borderRadius: 7,
            barThickness: 20,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { left: 4, right: 16 } },
        plugins: { legend: { display: false } },
        scales: {
          x: {
            beginAtZero: true,
            suggestedMax: Math.max(...sorted.map((x) => x.deficit), 5) + 4,
            grid: { color: '#F1F5F9' },
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { autoSkip: false, color: '#1E293B', font: { family: 'Plus Jakarta Sans', size: 11 } },
          },
        },
      },
    };
  }, [abkTab, abkRows, clusterStats]);

  // Stacked Warning Urgency Chart
  const warningStackChart = useMemo<ChartConfiguration>(() => {
    return {
      type: 'bar',
      data: {
        labels: warningDomainStats.map((d) => d.label),
        datasets: [
          {
            label: 'Terlambat',
            data: warningDomainStats.map((d) => d.terlambat),
            backgroundColor: '#E11D48',
            borderRadius: 4,
          },
          {
            label: 'Kritis',
            data: warningDomainStats.map((d) => d.kritis),
            backgroundColor: '#F59E0B',
            borderRadius: 4,
          },
          {
            label: 'Segera / Menunggu',
            data: warningDomainStats.map((d) => d.segeraAtauMenunggu),
            backgroundColor: '#0D9488',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 11, padding: 12, font: { family: 'Plus Jakarta Sans', size: 11 } },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 11 } },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: '#F1F5F9' },
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
          },
        },
      },
    };
  }, [warningDomainStats]);

  const handleAction = (item: EarlyWarningItem) => {
    if (!canAccessSection(userRole, item.actionTarget)) return;
    onNavigate(item.actionTarget, item.actionSubTab, item.nama);
  };

  const handleQuickFilterRadar = (type: 'STR_PPPK' | WarningType) => {
    setFilterType((prev) => (prev === type ? 'ALL' : type));
    const el = document.getElementById('radar-peringatan');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleExportRadarCsv = () => {
    void exportStyledExcelTable({
      filename: `Radar_Peringatan_Dini_PANDAWA_${cutOffDate}.xlsx`,
      sheetName: 'Radar Peringatan Dini',
      docTitle: 'RADAR PERINGATAN DINI KEPEGAWAIAN',
      docSubtitle: `Cut-off: ${cutOffDate} · Total: ${filteredWarnings.length} peringatan`,
      headers: ['Pegawai', 'NIP', 'Unit Kerja', 'Jenis Peringatan', 'Detail', 'Jatuh Tempo', 'Sisa Hari', 'Status'],
      colWidths: [28, 22, 28, 20, 36, 15, 12, 16],
      rows: filteredWarnings.map((w) => [
        w.nama,
        w.nip,
        w.unit,
        w.labelJenis,
        w.detail,
        w.jatuhTempo,
        w.sisaHari,
        w.status,
      ]),
    });
  };

  const handleExportAuditCsv = () => {
    void exportStyledExcelTable({
      filename: `Audit_Kualitas_Data_PANDAWA_${cutOffDate}.xlsx`,
      sheetName: 'Audit Kualitas Data',
      docTitle: 'LAPORAN AUDIT KUALITAS DATA KEPEGAWAIAN',
      docSubtitle: `Cut-off: ${cutOffDate} · Total: ${filteredAnomalies.length} temuan`,
      headers: ['Tingkat Risiko', 'Kode Temuan', 'Kategori', 'Nama Pegawai', 'NIP', 'Unit Kerja', 'Rincian'],
      colWidths: [16, 16, 24, 28, 22, 28, 42],
      rows: filteredAnomalies.map((a) => [a.severity, a.code, a.label, a.nama, a.nip, a.unit, a.detail]),
    });
  };

  const dinkesSharePct =
    state.employees.length > 0 ? Math.round((kpis.dinkes / state.employees.length) * 100) : 0;
  const nonDinkesSharePct = state.employees.length > 0 ? 100 - dinkesSharePct : 0;
  const anjabCoveragePct =
    kpis.totalAbkRows > 0 ? Math.round((kpis.matchedOfficialRows / kpis.totalAbkRows) * 100) : 0;

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Executive Intelligence Command Strip */}
      <section className="dashboard-enter relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-900 text-white shadow-lg shadow-teal-950/15 border border-teal-800/80 p-5 sm:p-6 min-w-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-cyan-400/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-teal-950 flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight text-white">
                  Panel Kendali Tanggal Cut-Off Pemantauan
                </h2>
                {assignedUnit && (
                  <span className="text-[11px] font-semibold text-amber-200 border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 rounded-md">
                    {assignedUnit}
                  </span>
                )}
              </div>
              <p className="text-xs text-teal-100/85 mt-1 leading-relaxed">
                Pemantauan dinamis jatuh tempo KGB, KP, STR, Kontrak PPPK, Pensiun BUP, dan status Tugas Belajar aktif pada cut-off{' '}
                <strong className="text-amber-300 tabular-nums">{formatIndoDate(cutOffDate)}</strong>.
              </p>

              {/* Live Executive Pulse Strip */}
              <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div className="min-w-0 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2">
                  <p className="text-[11px] text-teal-200 font-medium truncate">Fill Rate ABK</p>
                  <p className="text-sm sm:text-base font-extrabold text-white tabular-nums mt-0.5">
                    {kpis.fillRate}%
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2">
                  <p className="text-[11px] text-teal-200 font-medium truncate">Integritas Data</p>
                  <p className="text-sm sm:text-base font-extrabold text-emerald-300 tabular-nums mt-0.5">
                    {auditSummary.healthScore.toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2">
                  <p className="text-[11px] text-teal-200 font-medium truncate">Belanja Gaji/Bln</p>
                  <p className="text-sm sm:text-base font-extrabold text-amber-300 tabular-nums mt-0.5 truncate">
                    {formatShortCompactIdr(payrollSummary.totalBulanan)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-teal-950/60 border border-teal-700/70 rounded-xl">
              {CUTOFF_PRESETS.map((preset) => {
                const active = cutOffDate === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => onChangeCutOff(preset.value)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-teal-950 shadow-sm'
                        : 'text-teal-100/90 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto xl:self-end">
              <span className="text-[11px] text-teal-200/85 font-medium whitespace-nowrap">
                Cut-off kustom:
              </span>
              <input
                type="date"
                aria-label="Pilih tanggal cut-off kustom"
                value={cutOffDate}
                onChange={(e) => e.target.value && onChangeCutOff(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-teal-600/80 rounded-lg bg-teal-950/80 text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400/60"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid — Rich Harmonious Gradients & Micro-Interactions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Total Pegawai */}
        <button
          type="button"
          onClick={() => canFixPegawai && onNavigate('pegawai')}
          className={`dashboard-enter group text-left rounded-2xl border border-teal-200/90 bg-gradient-to-br from-white via-teal-50/45 to-emerald-50/90 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${
            canFixPegawai ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-teal-900/80">
                Total Pegawai Aktif &amp; Terpetakan
              </span>
              <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-2 tracking-tight">
                {state.employees.length}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-teal-600/20 group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-teal-100 overflow-hidden flex">
              <div
                className="h-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-300"
                style={{ width: `${dinkesSharePct}%` }}
              />
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${nonDinkesSharePct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
              <span>
                {kpis.dinkes} Dinkes · {kpis.nonDinkes} Non-Dinkes · {kpis.tubelAktif} Tubel
              </span>
              {canFixPegawai && (
                <ArrowRight className="w-3.5 h-3.5 text-teal-700 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
              )}
            </div>
          </div>
        </button>

        {/* KPI 2: Wajib KGB */}
        <button
          type="button"
          onClick={() => canOpenKeuangan && onNavigate('keuangan')}
          disabled={!canOpenKeuangan}
          className={`dashboard-enter group text-left rounded-2xl border border-amber-200/90 bg-gradient-to-br from-white via-amber-50/50 to-orange-50/90 p-5 shadow-sm transition-all duration-200 ${
            canOpenKeuangan ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : 'cursor-default'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-amber-950/80">
                Wajib KGB &le; 90 Hari
              </span>
              <p className="text-3xl font-extrabold text-amber-700 tabular-nums mt-2 tracking-tight">
                {kpis.kgbDue}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25 group-hover:scale-105 transition-transform">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-orange-600 transition-all duration-300"
                style={{
                  width: `${kpis.kgbDue > 0 ? Math.min(100, Math.max(12, Math.round((kpis.kgbOverdue / kpis.kgbDue) * 100))) : 0}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-amber-900/80 tabular-nums">
              <span>{canOpenKeuangan ? 'Siap sinkron ke Sub Bag Keuangan' : `${kpis.kgbOverdue} lewat jadwal`}</span>
              {canOpenKeuangan && (
                <ArrowRight className="w-3.5 h-3.5 text-amber-700 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
              )}
            </div>
          </div>
        </button>

        {/* KPI 3: STR Nakes & Kontrak PPPK */}
        <button
          type="button"
          onClick={() => handleQuickFilterRadar('STR_PPPK')}
          className="dashboard-enter group text-left rounded-2xl border border-rose-200/90 bg-gradient-to-br from-white via-rose-50/50 to-red-50/90 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-rose-950/80">
                STR Nakes &amp; Kontrak PPPK
              </span>
              <p className="text-3xl font-extrabold text-rose-700 tabular-nums mt-2 tracking-tight">
                {kpis.strPppk}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/25 group-hover:scale-105 transition-transform">
              <FileWarning className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-rose-100 overflow-hidden flex">
              <div
                className="h-full bg-rose-600 transition-all duration-300"
                style={{
                  width: `${kpis.strPppk > 0 ? Math.round((kpis.strCount / kpis.strPppk) * 100) : 0}%`,
                }}
              />
              <div
                className="h-full bg-orange-400 transition-all duration-300"
                style={{
                  width: `${kpis.strPppk > 0 ? Math.round((kpis.pppkContractCount / kpis.strPppk) * 100) : 0}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-rose-900/80 tabular-nums">
              <span>
                {kpis.strCount} STR Nakes · {kpis.pppkContractCount} Kontrak PPPK
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-rose-700 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </div>
          </div>
        </button>

        {/* KPI 4: Selisih Riil ABK */}
        <button
          type="button"
          onClick={() => canOpenAbk && onNavigate('abk')}
          disabled={!canOpenAbk}
          className={`dashboard-enter group text-left rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-white via-indigo-50/45 to-sky-50/90 p-5 shadow-sm transition-all duration-200 ${
            canOpenAbk ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : 'cursor-default'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-indigo-950/80">
                Selisih Riil ABK (B - K)
              </span>
              <p
                className={`text-3xl font-extrabold tabular-nums mt-2 tracking-tight ${
                  kpis.totalSelisihAbk < 0 ? 'text-rose-700' : 'text-teal-800'
                }`}
              >
                {kpis.totalSelisihAbk > 0 ? `+${kpis.totalSelisihAbk}` : kpis.totalSelisihAbk}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/20 group-hover:scale-105 transition-transform">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-indigo-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, kpis.fillRate))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
              <span>
                Fill rate {kpis.fillRate}% · {kpis.totalUsulanFormasi} usulan · {kpis.tubelAktif} Tubel
              </span>
              {canOpenAbk && (
                <ArrowRight className="w-3.5 h-3.5 text-indigo-700 opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
              )}
            </div>
          </div>
        </button>
      </section>

      {/* Dual Strategic Intelligence Strips */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="dashboard-enter rounded-2xl border border-teal-200/90 bg-gradient-to-br from-teal-50/90 via-emerald-50/60 to-cyan-50/80 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-700 to-cyan-700 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-teal-950">
                Integrasi Peta Jabatan &amp; Anjab-ABK Resmi ({OFFICIAL_ANJAB_DECREE_REF})
              </h3>
              <p className="text-xs text-teal-900/90 tabular-nums leading-relaxed">
                <strong>{kpis.matchedOfficialRows}</strong> dari <strong>{kpis.totalAbkRows}</strong> formasi aktif terhubung ke{' '}
                <strong>{DATABASE_ANJAB_ASLI_ENTRIES.length}</strong> data Anjab-ABK resmi ({REKAP_PETA_JABATAN_SHEETS.length} sheet rekap peta)
                {kpis.savedWorksheetRows > 0
                  ? ` · ${kpis.savedWorksheetRows} lembar kerja 17 butir telah disesuaikan.`
                  : ' · Satuan standar JAM 1.250.'}
              </p>
              <div className="pt-1 flex items-center gap-2">
                <div className="flex-1 max-w-[180px] h-1.5 rounded-full bg-teal-200/70 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-teal-600 to-emerald-500"
                    style={{ width: `${anjabCoveragePct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono font-bold text-teal-800 tabular-nums">
                  {anjabCoveragePct}% terhubung
                </span>
              </div>
            </div>
          </div>
          {canAccessSection(userRole, 'abk') && (
            <button
              type="button"
              onClick={() => onNavigate('abk')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 text-white text-xs font-semibold hover:from-teal-800 hover:to-emerald-800 shadow-sm whitespace-nowrap shrink-0 transition-all"
            >
              Buka Peta Jabatan &amp; ABK
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="dashboard-enter rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-orange-50/65 to-yellow-50/75 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-950">
                Peringatan Lintas-Layanan ASN (Cut-Off {formatIndoDate(cutOffDate)})
              </h3>
              <p className="text-xs text-amber-950/85 leading-relaxed">
                Terdapat <strong className="tabular-nums">{kpis.pensiunDue}</strong> pegawai proyeksi Pensiun BUP (&le; 1 tahun),{' '}
                <strong className="tabular-nums">{kpis.pendingApprovals}</strong> berkas Cuti/Mutasi menunggu persetujuan, dan{' '}
                <strong className="tabular-nums">{kpis.kgbDue}</strong> ASN masuk jadwal KGB yang berdampak pada anggaran belanja pegawai.
              </p>
            </div>
          </div>
          {canOpenLayanan && (
            <button
              type="button"
              onClick={() => onNavigate('layanan', 'pensiun')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 text-white text-xs font-semibold hover:from-amber-700 hover:to-orange-700 shadow-sm whitespace-nowrap shrink-0 transition-all"
            >
              Tinjau Proyeksi BUP
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* Interactive Multi-Chart Analytics Row 1 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Card A: Demographics & Education & Age */}
        <div className="dashboard-enter min-w-0 lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <PieChart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {demoTab === 'status'
                      ? 'Komposisi Status Pegawai'
                      : demoTab === 'pendidikan'
                      ? 'Kualifikasi Pendidikan SDMK'
                      : 'Distribusi Kelompok Usia'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {demoTab === 'status'
                      ? 'Proporsi PNS/CPNS, PPPK, dan Non-ASN aktif'
                      : demoTab === 'pendidikan'
                      ? 'Sebaran jenjang akademik lintas 36 unit kerja'
                      : 'Piramida usia & kesiapan suksesi BUP'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'status', label: 'Status' },
                    { id: 'pendidikan', label: 'Pendidikan' },
                    { id: 'usia', label: 'Usia' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDemoTab(tab.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      demoTab === tab.id
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <ChartCanvas
              config={demographicsChart}
              height={240}
              ariaLabel="Grafik komposisi status kepegawaian"
            />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
            {demoTab === 'status' ? (
              payrollSummary.groups.map((g) => (
                <div key={g.status} className="rounded-xl bg-slate-50 px-2 py-1.5">
                  <p className="text-[11px] text-slate-500 truncate">{g.status}</p>
                  <p className="text-sm font-extrabold text-slate-900 tabular-nums">{g.count}</p>
                </div>
              ))
            ) : demoTab === 'pendidikan' ? (
              educationSlices.slice(0, 3).map((s) => (
                <div key={s.label} className="rounded-xl bg-slate-50 px-2 py-1.5">
                  <p className="text-[11px] text-slate-500 truncate">{s.label}</p>
                  <p className="text-sm font-extrabold text-slate-900 tabular-nums">{s.count}</p>
                </div>
              ))
            ) : (
              ageBracketSlices.slice(2, 5).map((b) => (
                <div key={b.label} className="rounded-xl bg-slate-50 px-2 py-1.5">
                  <p className="text-[11px] text-slate-500 truncate">{b.label}</p>
                  <p className="text-sm font-extrabold text-slate-900 tabular-nums">{b.count}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Card B: Top-6 ABK Deficits vs Cluster Unit Distribution */}
        <div className="dashboard-enter min-w-0 lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {abkTab === 'defisit'
                      ? 'Top-6 Jabatan Kekurangan ABK Terbesar'
                      : 'Sebaran Pegawai vs Standar ABK (3 Klaster Unit)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {abkTab === 'defisit'
                      ? 'Selisih kebutuhan riil setelah pengecualian Tugas Belajar aktif'
                      : 'Perbandingan pegawai aktif, standar kebutuhan ABK, dan Tugas Belajar'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAbkTab('defisit')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    abkTab === 'defisit'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Defisit ABK
                </button>
                <button
                  type="button"
                  onClick={() => setAbkTab('klaster')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    abkTab === 'klaster'
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3 Klaster Unit
                </button>
              </div>
            </div>

            <ChartCanvas
              config={abkAnalyticsChart}
              height={240}
              ariaLabel="Grafik enam jabatan dengan kekurangan ABK terbesar"
            />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {clusterStats.map((c) => (
              <div
                key={c.key}
                className="flex items-center justify-between rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-700 truncate">{c.label}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {c.pegawaiAktif} aktif · {c.standarAbk} ABK
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-teal-800 tabular-nums ml-2 shrink-0">
                  {c.fillRate}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Analytics Row 2: Warning Domain Matrix & Payroll Intelligence */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        <div className="dashboard-enter min-w-0 lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Peta Urgensi &amp; Beban Layanan ASN
                </h3>
                <p className="text-xs text-slate-500">
                  Klik kategori di bawah untuk menyaring langsung tabel Radar Peringatan Dini
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
              {warnings.length} item aktif
            </span>
          </div>

          <ChartCanvas
            config={warningStackChart}
            height={210}
            ariaLabel="Grafik distribusi urgensi peringatan layanan ASN"
          />

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {warningDomainStats.map((d) => {
              const active = filterType === d.jenis;
              return (
                <button
                  key={d.jenis}
                  type="button"
                  onClick={() => handleQuickFilterRadar(d.jenis)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-teal-900 text-white border-teal-900 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-600/50 hover:bg-teal-50/60'
                  }`}
                >
                  <span>{d.label}</span>
                  <span className="font-mono tabular-nums opacity-85">{d.total}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="dashboard-enter min-w-0 lg:col-span-5 bg-gradient-to-br from-white via-slate-50/60 to-indigo-50/55 border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Beban Gaji Pokok &amp; Akses Cepat Modul
                  </h3>
                  <p className="text-xs text-slate-500">
                    Akumulasi gaji pokok bulanan sinkron Sub Bag Keuangan
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-white border border-slate-200/80 p-3.5 shadow-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Total Gaji Pokok / Bulan</span>
                <span className="text-lg font-extrabold text-indigo-950 tabular-nums">
                  {formatCurrencyIdr(payrollSummary.totalBulanan)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Rata-rata {formatCurrencyIdr(payrollSummary.rataRataPerPegawai)} / pegawai aktif
              </p>

              <div className="mt-3 space-y-2.5">
                {payrollSummary.groups.map((g, idx) => {
                  const pct =
                    payrollSummary.totalBulanan > 0
                      ? Math.round((g.totalGajiPokok / payrollSummary.totalBulanan) * 100)
                      : 0;
                  const barGrad =
                    idx === 0
                      ? 'from-teal-600 to-emerald-500'
                      : idx === 1
                      ? 'from-amber-500 to-orange-500'
                      : 'from-indigo-500 to-sky-500';
                  return (
                    <div key={g.status} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700">
                          {g.status} ({g.count})
                        </span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {formatShortCompactIdr(g.totalGajiPokok)} · {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-r ${barGrad}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Module Links (RBAC-aware) */}
          <div className="grid grid-cols-2 gap-2">
            {canAccessSection(userRole, 'pegawai') && (
              <button
                type="button"
                onClick={() => onNavigate('pegawai')}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-teal-500/60 hover:bg-teal-50/40 text-xs font-semibold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-2 truncate">
                  <Users className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="truncate">Master Pegawai</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}
            {canAccessSection(userRole, 'abk') && (
              <button
                type="button"
                onClick={() => onNavigate('abk')}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-500/60 hover:bg-indigo-50/40 text-xs font-semibold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-2 truncate">
                  <Building2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span className="truncate">Peta Jabatan</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}
            {canAccessSection(userRole, 'layanan') && (
              <button
                type="button"
                onClick={() => onNavigate('layanan')}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-amber-500/60 hover:bg-amber-50/40 text-xs font-semibold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-2 truncate">
                  <Briefcase className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">Layanan ASN</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}
            {canAccessSection(userRole, 'keuangan') && (
              <button
                type="button"
                onClick={() => onNavigate('keuangan')}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-500/60 hover:bg-emerald-50/40 text-xs font-semibold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-2 truncate">
                  <Wallet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">Sinkron Keuangan</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Automated Data Quality & Anomaly Auditor */}
      <section className="dashboard-enter bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-teal-950/[0.04] via-white to-amber-50/60">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs border ${
                auditSummary.countsBySeverity.Tinggi > 0
                  ? 'bg-gradient-to-br from-rose-500 to-red-600 border-rose-500 text-white'
                  : auditSummary.anomalies.length > 0
                  ? 'bg-gradient-to-br from-amber-500 to-orange-500 border-amber-500 text-white'
                  : 'bg-gradient-to-br from-teal-600 to-emerald-600 border-teal-600 text-white'
              }`}
            >
              {auditSummary.anomalies.length === 0 ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Audit Kualitas &amp; Anomali Data Otomatis
                </h3>
                <span
                  className={`font-mono text-xs font-extrabold tabular-nums ${
                    auditSummary.healthScore >= 90
                      ? 'text-teal-800'
                      : auditSummary.healthScore >= 70
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                >
                  Skor {auditSummary.healthScore.toFixed(1)}%
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Memindai NIP ganda, format 18 digit ASN, kesesuaian 36 unit resmi, tanggal wajar, STR Nakes &amp; kontrak PPPK:{' '}
                <strong className="text-rose-700">{auditSummary.countsBySeverity.Tinggi} Tinggi</strong> ·{' '}
                <strong className="text-amber-700">{auditSummary.countsBySeverity.Sedang} Sedang</strong> ·{' '}
                <strong className="text-slate-700">{auditSummary.countsBySeverity.Rendah} Rendah</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportAuditCsv}
              disabled={auditSummary.anomalies.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Audit (.XLSX)
            </button>
            <button
              type="button"
              onClick={() => setShowAuditDetail((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-800 to-teal-950 text-white text-xs font-semibold hover:from-teal-700 hover:to-teal-900 shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              {showAuditDetail ? 'Sembunyikan Temuan' : `Tinjau Temuan (${auditSummary.anomalies.length})`}
            </button>
          </div>
        </div>

        {showAuditDetail && (
          <div className="border-t border-slate-200">
            <div className="px-4 sm:px-5 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
              <div className="flex items-center gap-1.5">
                {(['ALL', 'Tinggi', 'Sedang', 'Rendah'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setAuditSeverity(sev)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      auditSeverity === sev
                        ? 'bg-white text-teal-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sev === 'ALL'
                      ? `Semua (${auditSummary.anomalies.length})`
                      : `${sev} (${auditSummary.countsBySeverity[sev]})`}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {auditSummary.cleanEmployees} dari {auditSummary.totalEmployees} data pegawai bersih tanpa temuan
              </span>
            </div>

            <div className="overflow-x-auto table-scroll max-h-[340px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Risiko</th>
                    <th className="py-2.5 px-4 font-semibold">Pegawai &amp; NIP</th>
                    <th className="py-2.5 px-4 font-semibold">Kategori Temuan</th>
                    <th className="py-2.5 px-4 font-semibold">Rincian Pemeriksaan</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Perbaikan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAnomalies.slice(0, 40).map((item) => (
                    <tr key={item.id} className="hover:bg-teal-50/40 transition-colors">
                      <td
                        className={`py-2.5 px-4 font-bold whitespace-nowrap ${
                          item.severity === 'Tinggi'
                            ? 'text-rose-700'
                            : item.severity === 'Sedang'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.severity}
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{item.nama}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">{item.nip}</p>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-[340px]">{item.detail}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {canFixPegawai ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('pegawai', undefined, item.nama)}
                            className="px-2.5 py-1 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                          >
                            Perbaiki
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Lock className="w-3 h-3" /> Baca Saja
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredAnomalies.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Seluruh data pegawai pada kategori ini dinyatakan bersih dan valid.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Early Warning Radar Table */}
      <section
        id="radar-peringatan"
        className="dashboard-enter bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-teal-50/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Radar Peringatan Dini ({filteredWarnings.length} item)
            </h3>
            <p className="text-xs text-slate-500">
              Diurutkan berdasarkan jatuh tempo terdekat terhadap tanggal Cut-Off
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Cari nama, NIP, atau unit..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <select
              aria-label="Filter jenis peringatan dini"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'ALL' | 'STR_PPPK' | WarningType)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="STR_PPPK">STR Nakes &amp; Kontrak PPPK</option>
              <option value="KGB">KGB 2 Tahunan</option>
              <option value="STR">Masa Berlaku STR</option>
              <option value="KONTRAK_PPPK">Kontrak PPPK</option>
              <option value="PENSIUN_BUP">Pensiun BUP</option>
              <option value="KP">Kenaikan Pangkat</option>
              <option value="CUTI_MUTASI">Cuti / Mutasi Menunggu</option>
            </select>
            <button
              type="button"
              onClick={handleExportRadarCsv}
              disabled={filteredWarnings.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor (.XLSX)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Pegawai &amp; NIP</th>
                <th className="py-3 px-4 font-semibold">Unit Kerja</th>
                <th className="py-3 px-4 font-semibold">Jenis Peringatan</th>
                <th className="py-3 px-4 font-semibold">Jatuh Tempo</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWarnings.slice(0, 25).map((item) => {
                const statusColor =
                  item.status === 'Terlambat'
                    ? 'text-rose-700 font-bold'
                    : item.status === 'Kritis'
                    ? 'text-amber-700 font-bold'
                    : item.status === 'Menunggu'
                    ? 'text-teal-800 font-semibold'
                    : 'text-slate-700 font-medium';
                const StatusIcon =
                  item.status === 'Terlambat'
                    ? AlertTriangle
                    : item.status === 'Kritis'
                    ? Clock
                    : CheckCircle2;
                return (
                  <tr key={item.id} className="hover:bg-teal-50/35 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{item.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">{item.nip}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-[200px] truncate">{item.unit}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{item.labelJenis}</p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[220px]">{item.detail}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatIndoDate(item.jatuhTempo)}
                      <span className="block text-[11px] text-slate-500">
                        {item.sisaHari < 0 ? `Lewat ${Math.abs(item.sisaHari)} hari` : `${item.sisaHari} hari lagi`}
                      </span>
                    </td>
                    <td className={`py-3 px-4 whitespace-nowrap ${statusColor}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.status}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {canAccessSection(userRole, item.actionTarget) ? (
                        <button
                          type="button"
                          onClick={() => handleAction(item)}
                          className="px-3 py-1.5 rounded-xl border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-700 hover:text-white transition-all whitespace-nowrap shrink-0"
                        >
                          Tindak Lanjuti
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Lock className="w-3 h-3" /> Akses Dibatasi
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredWarnings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Tidak ada peringatan dini yang cocok dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filteredWarnings.length > 25 && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
            Menampilkan 25 prioritas teratas dari total {filteredWarnings.length} peringatan. Gunakan filter untuk mempersempit.
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  FileWarning,
  Lock,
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
  buildEarlyWarnings,
  computeAbkRows,
  formatIndoDate,
  getEmployeeCluster,
  isTubelActive,
} from '../../utils/calculations';
import { AnomalySeverity, auditEmployeeData } from '../../utils/dataAudit';
import { exportCsvFile } from '../../utils/csvExport';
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

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  userRole,
  assignedUnit = null,
  cutOffDate,
  onChangeCutOff,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | WarningType>('ALL');
  const [showAuditDetail, setShowAuditDetail] = useState(false);
  const [auditSeverity, setAuditSeverity] = useState<'ALL' | AnomalySeverity>('ALL');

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

  const kpis = useMemo(() => {
    const dinkes = state.employees.filter((e) => getEmployeeCluster(e.tempatBertugas) === 'DINKES').length;
    const nonDinkes = state.employees.length - dinkes;
    const tubelAktif = state.employees.filter((e) => isTubelActive(e, cutOffDate)).length;
    const kgbDue = warnings.filter((w) => w.jenis === 'KGB').length;
    const strPppk = warnings.filter((w) => w.jenis === 'STR' || w.jenis === 'KONTRAK_PPPK').length;
    const pensiunDue = warnings.filter((w) => w.jenis === 'PENSIUN_BUP').length;
    const pendingApprovals = warnings.filter((w) => w.jenis === 'CUTI_MUTASI').length;
    const totalSelisihAbk = abkRows.reduce((sum, r) => sum + r.selisih, 0);
    return { dinkes, nonDinkes, tubelAktif, kgbDue, strPppk, pensiunDue, pendingApprovals, totalSelisihAbk };
  }, [state.employees, warnings, abkRows, cutOffDate]);

  const filteredWarnings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warnings.filter((w) => {
      if (filterType !== 'ALL' && w.jenis !== filterType) return false;
      if (!q) return true;
      return (
        w.nama.toLowerCase().includes(q) ||
        w.nip.toLowerCase().includes(q) ||
        w.unit.toLowerCase().includes(q) ||
        w.labelJenis.toLowerCase().includes(q)
      );
    });
  }, [warnings, search, filterType]);

  // Composition chart
  const compChart = useMemo<ChartConfiguration>(() => {
    const pns = state.employees.filter((e) => e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS').length;
    const pppk = state.employees.filter((e) => e.statusKepegawaian === 'PPPK').length;
    const nonAsn = state.employees.filter((e) => e.statusKepegawaian === 'Non-ASN').length;
    return {
      type: 'doughnut',
      data: {
        labels: ['PNS/CPNS', 'PPPK', 'Non-ASN'],
        datasets: [
          {
            data: [pns, pppk, nonAsn],
            backgroundColor: ['#0F766E', '#F59E0B', '#94A3B8'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 11, font: { family: 'Plus Jakarta Sans', size: 12 } } },
        },
      },
    };
  }, [state.employees]);

  // Top-6 jabatan dengan kekurangan ABK terbesar
  const topDeficitChart = useMemo<ChartConfiguration>(() => {
    const agg = new Map<string, number>();
    for (const r of abkRows) {
      if (r.selisih < 0) {
        agg.set(r.jabatan, (agg.get(r.jabatan) || 0) + Math.abs(r.selisih));
      }
    }
    const sorted = Array.from(agg.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      type: 'bar',
      data: {
        labels: sorted.map(([name]) => (name.length > 20 ? name.slice(0, 19) + '…' : name)),
        datasets: [
          {
            label: 'Kekurangan Formasi',
            data: sorted.map(([, val]) => val),
            backgroundColor: '#D97706',
            borderRadius: 6,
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
            suggestedMax: Math.max(...sorted.map(([, v]) => v), 5) + 4,
            grid: { color: '#F1F5F9' },
            ticks: { precision: 0, color: '#64748B' },
          },
          y: { grid: { display: false }, ticks: { autoSkip: false, color: '#1E293B', font: { family: 'Plus Jakarta Sans', size: 11 } } },
        },
      },
    };
  }, [abkRows]);

  const handleAction = (item: EarlyWarningItem) => {
    if (!canAccessSection(userRole, item.actionTarget)) return;
    onNavigate(item.actionTarget, item.actionSubTab, item.nama);
  };

  const handleExportRadarCsv = () => {
    exportCsvFile(
      `Radar_Peringatan_Dini_PANDAWA_${cutOffDate}.csv`,
      ['Pegawai', 'NIP', 'Unit Kerja', 'Jenis Peringatan', 'Detail', 'Jatuh Tempo', 'Sisa Hari', 'Status'],
      filteredWarnings.map((w) => [
        w.nama,
        w.nip,
        w.unit,
        w.labelJenis,
        w.detail,
        w.jatuhTempo,
        w.sisaHari,
        w.status,
      ])
    );
  };

  const handleExportAuditCsv = () => {
    exportCsvFile(
      `Audit_Kualitas_Data_PANDAWA_${cutOffDate}.csv`,
      ['Tingkat Risiko', 'Kode Temuan', 'Kategori', 'Nama Pegawai', 'NIP', 'Unit Kerja', 'Rincian'],
      filteredAnomalies.map((a) => [a.severity, a.code, a.label, a.nama, a.nip, a.unit, a.detail])
    );
  };

  return (
    <div className="space-y-6">
      {/* Cut-Off Dynamic Control Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Panel Kendali Tanggal Cut-Off Proyeksi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulasi dinamis jatuh tempo KGB, KP, STR, Kontrak PPPK, Pensiun BUP, dan status Tugas Belajar aktif.
            </p>
            {assignedUnit && (
              <p className="mt-1 inline-flex items-center text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                {assignedUnit}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {CUTOFF_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChangeCutOff(preset.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  cutOffDate === preset.value
                    ? 'bg-white text-teal-800 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <input
            type="date"
            aria-label="Pilih tanggal cut-off kustom"
            value={cutOffDate}
            onChange={(e) => e.target.value && onChangeCutOff(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-800 tabular-nums"
          />
        </div>
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Pegawai Aktif &amp; Terpetakan</span>
            <Users className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2">{state.employees.length}</p>
          <p className="text-xs text-slate-500 mt-1">
            {kpis.dinkes} Dinkes Induk · {kpis.nonDinkes} Non-Dinkes · {kpis.tubelAktif} Tubel
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('keuangan')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Wajib KGB &le; 90 Hari</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-2">{kpis.kgbDue}</p>
          <p className="text-xs text-slate-500 mt-1">Siap sinkron ke Sub Bag Keuangan</p>
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">STR Nakes &amp; Kontrak PPPK</span>
            <FileWarning className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-extrabold text-red-700 tabular-nums mt-2">{kpis.strPppk}</p>
          <p className="text-xs text-slate-500 mt-1">Perlu pembaruan &amp; evaluasi perpanjangan</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('abk')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-600/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Selisih Riil ABK (B - K)</span>
            <AlertTriangle className="w-4 h-4 text-slate-700" />
          </div>
          <p
            className={`text-2xl font-extrabold tabular-nums mt-2 ${
              kpis.totalSelisihAbk < 0 ? 'text-red-700' : 'text-teal-800'
            }`}
          >
            {kpis.totalSelisihAbk > 0 ? `+${kpis.totalSelisihAbk}` : kpis.totalSelisihAbk}
          </p>
          <p className="text-xs text-slate-500 mt-1">Mengecualikan {kpis.tubelAktif} pegawai Tubel aktif</p>
        </button>
      </section>

      {/* Cross-Service Warning Card */}
      <section className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-amber-950">Peringatan Lintas-Layanan ASN (Cut-Off {formatIndoDate(cutOffDate)})</h3>
          <p className="text-xs text-amber-900/90">
            Terdapat <strong className="tabular-nums">{kpis.pensiunDue}</strong> pegawai proyeksi Pensiun BUP (&le; 1 tahun),{' '}
            <strong className="tabular-nums">{kpis.pendingApprovals}</strong> berkas Cuti/Mutasi menunggu persetujuan, dan{' '}
            <strong className="tabular-nums">{kpis.kgbDue}</strong> ASN masuk jadwal KGB yang berdampak pada anggaran belanja pegawai.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('layanan', 'pensiun')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 whitespace-nowrap shrink-0"
        >
          Tinjau Proyeksi BUP
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Interactive Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">Komposisi Status Pegawai</h3>
          <p className="text-xs text-slate-500 mb-4">Proporsi PNS/CPNS, PPPK, dan Non-ASN aktif</p>
          <ChartCanvas config={compChart} height={240} ariaLabel="Grafik komposisi status kepegawaian" />
        </div>
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">Top-6 Jabatan Kekurangan ABK Terbesar</h3>
          <p className="text-xs text-slate-500 mb-4">Selisih kebutuhan riil setelah pengecualian Tugas Belajar aktif</p>
          <ChartCanvas config={topDeficitChart} height={240} ariaLabel="Grafik enam jabatan dengan kekurangan ABK terbesar" />
        </div>
      </section>

      {/* Automated Data Quality & Anomaly Auditor */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-teal-950/[0.03] via-white to-amber-50/40">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                auditSummary.countsBySeverity.Tinggi > 0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : auditSummary.anomalies.length > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-teal-50 border-teal-200 text-teal-700'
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
                      : 'text-red-700'
                  }`}
                >
                  Skor {auditSummary.healthScore.toFixed(1)}%
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Memindai NIP ganda, format 18 digit ASN, kesesuaian 36 unit resmi, tanggal wajar, STR Nakes &amp; kontrak PPPK:{' '}
                <strong className="text-red-700">{auditSummary.countsBySeverity.Tinggi} Tinggi</strong> ·{' '}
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Audit (.CSV)
            </button>
            <button
              type="button"
              onClick={() => setShowAuditDetail((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-900 text-white text-xs font-semibold hover:bg-teal-800"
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
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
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
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td
                        className={`py-2.5 px-4 font-bold whitespace-nowrap ${
                          item.severity === 'Tinggi'
                            ? 'text-red-700'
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
                            className="px-2.5 py-1 rounded-md border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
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
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Radar Peringatan Dini ({filteredWarnings.length} item)
            </h3>
            <p className="text-xs text-slate-500">Diurutkan berdasarkan jatuh tempo terdekat terhadap tanggal Cut-Off</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Cari nama, NIP, atau unit..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <select
              aria-label="Filter jenis peringatan dini"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'ALL' | WarningType)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">Semua Jenis</option>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor (.CSV)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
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
                    ? 'text-red-700 font-bold'
                    : item.status === 'Kritis'
                    ? 'text-amber-700 font-bold'
                    : item.status === 'Menunggu'
                    ? 'text-teal-800 font-semibold'
                    : 'text-slate-700 font-medium';
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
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
                    <td className={`py-3 px-4 whitespace-nowrap ${statusColor}`}>{item.status}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {canAccessSection(userRole, item.actionTarget) ? (
                        <button
                          type="button"
                          onClick={() => handleAction(item)}
                          className="px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 transition-colors"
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

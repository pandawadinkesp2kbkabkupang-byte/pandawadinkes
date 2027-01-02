import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderUp,
  Network,
  Pencil,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AbkPosition,
  AppSettings,
  ClusterType,
  Employee,
  ServiceSubTab,
  WorkspaceSection,
} from '../../types';
import { buildUnifiedJabatanOptions } from '../../data/jabatanCatalog';
import { ALL_ABK_UNIT_OPTIONS, EXTRA_DINKES_UNIT_OPTIONS, UNITS } from '../../data/units';
import {
  buildAutoAbkId,
  ComputedAbkRow,
  computeAbkRows,
  computeFillRate,
  computeUsulanFormasi,
  formatIndoDate,
  generateSpptRecommendations,
  getBupDate,
  normalizeJabatan,
  resolveKelasJabatan,
  SpptRecommendation,
} from '../../utils/calculations';
import {
  downloadAbkExcelTemplate,
  exportAbkMultiSheet,
  exportAbkTemplateRoundTrip,
} from '../../utils/excel';
import { AnjabPreviewItem, FailedAnjabFile, parseAnjabFiles } from '../../utils/anjabParser';
import { hasSavedWorksheet } from '../../utils/anjabWorksheet';
import {
  DATABASE_ANJAB_ASLI_ENTRIES,
  OFFICIAL_ANJAB_DECREE_REF,
  REKAP_PETA_JABATAN_SHEETS,
  findOfficialAnjabEntry,
} from '../../data/databaseAnjabAsli';
import { AnjabImportPreviewModal } from '../modals/AnjabImportPreviewModal';
import { AnjabWorksheetModal } from '../modals/AnjabWorksheetModal';
import { EditFormasiModal } from '../modals/EditFormasiModal';
import { PetaJabatanOrgChart } from './PetaJabatanOrgChart';
import { AnjabCatalogTab } from './AnjabCatalogTab';

type AbkSubTab = 'rekap' | 'bagan' | 'katalog';

interface AbkRenbutViewProps {
  abkPositions: AbkPosition[];
  employees: Employee[];
  settings?: Partial<AppSettings>;
  cutOffDate: string;
  readOnly?: boolean;
  assignedUnit?: string | null;
  initialSearch?: string;
  onAddAbk: (pos: AbkPosition) => void;
  onUpdateAbk: (
    id: string,
    patch: Partial<AbkPosition>,
    options?: { syncEmployees?: boolean; basePosition?: AbkPosition }
  ) => boolean | void;
  onDeleteAbk?: (id: string, baseRow?: AbkPosition) => boolean | void;
  onImportAbk?: (positions: AbkPosition[], sheetName: string) => void;
  onMergeImportAbk: (items: AnjabPreviewItem[], sourceSummary: string) => void;
  onProposeSppt: (rec: SpptRecommendation) => void;
  onNavigate?: (section: WorkspaceSection, subTab?: ServiceSubTab, searchQuery?: string) => void;
  onToast: (msg: string) => void;
}

const SUB_TABS: Array<{
  id: AbkSubTab;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  activeCard: string;
  inactiveCard: string;
  activeIcon: string;
  inactiveIcon: string;
  activeSubtitle: string;
  accentBar: string;
  ringColor: string;
}> = [
  {
    id: 'rekap',
    title: 'Rekap Formasi & Renbut',
    subtitle: 'Tabel rekonsiliasi Eksisting B, Tubel, ABK K, Selisih S, Usulan CASN, & SPPT.',
    icon: BarChart3,
    activeCard:
      'bg-gradient-to-br from-teal-900 via-teal-800 to-emerald-700 text-white border-teal-800 shadow-lg shadow-teal-900/20',
    inactiveCard:
      'bg-gradient-to-br from-teal-50/95 via-white to-emerald-50/75 text-slate-900 border-teal-200/90 hover:border-teal-400 hover:shadow-md hover:shadow-teal-700/10',
    activeIcon: 'bg-white/15 text-amber-300 border border-white/25 shadow-inner',
    inactiveIcon: 'bg-gradient-to-br from-teal-700 to-emerald-600 text-white shadow-sm',
    activeSubtitle: 'text-teal-50/90',
    accentBar: 'bg-gradient-to-r from-teal-500 via-emerald-400 to-amber-300',
    ringColor: 'focus-visible:ring-teal-500',
  },
  {
    id: 'bagan',
    title: 'Bagan Peta Jabatan Visual (Lampiran II)',
    subtitle: 'Pohon struktur organisasi hierarkis resmi Dinkes Induk, Labkesda, dan 26 Puskesmas.',
    icon: Network,
    activeCard:
      'bg-gradient-to-br from-sky-950 via-sky-900 to-indigo-800 text-white border-sky-800 shadow-lg shadow-sky-950/20',
    inactiveCard:
      'bg-gradient-to-br from-sky-50/95 via-white to-indigo-50/75 text-slate-900 border-sky-200/90 hover:border-sky-400 hover:shadow-md hover:shadow-sky-700/10',
    activeIcon: 'bg-white/15 text-sky-200 border border-white/25 shadow-inner',
    inactiveIcon: 'bg-gradient-to-br from-sky-700 to-indigo-600 text-white shadow-sm',
    activeSubtitle: 'text-sky-100/90',
    accentBar: 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-400',
    ringColor: 'focus-visible:ring-sky-500',
  },
  {
    id: 'katalog',
    title: 'Katalog Dokumen Anjab-ABK (Per Unit)',
    subtitle: 'Tersinkron per unit kerja (Dinkes, Labkesda & 26 Puskesmas).',
    icon: BookOpen,
    activeCard:
      'bg-gradient-to-br from-amber-800 via-amber-700 to-orange-700 text-white border-amber-800 shadow-lg shadow-amber-900/20',
    inactiveCard:
      'bg-gradient-to-br from-amber-50/95 via-white to-orange-50/75 text-slate-900 border-amber-200/90 hover:border-amber-400 hover:shadow-md hover:shadow-amber-700/10',
    activeIcon: 'bg-white/15 text-amber-100 border border-white/25 shadow-inner',
    inactiveIcon: 'bg-gradient-to-br from-amber-600 to-orange-600 text-white shadow-sm',
    activeSubtitle: 'text-amber-50/95',
    accentBar: 'bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-300',
    ringColor: 'focus-visible:ring-amber-500',
  },
];

function getStatusBadge(status: ComputedAbkRow['statusAbk']): {
  label: string;
  className: string;
} {
  if (status === 'Kurang') {
    return {
      label: 'Kurang',
      className: 'bg-red-50 text-red-800 border-red-200',
    };
  }
  if (status === 'Surplus') {
    return {
      label: 'Surplus',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  return {
    label: 'Ideal',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
}

export const AbkRenbutView: React.FC<AbkRenbutViewProps> = ({
  abkPositions,
  employees,
  settings,
  cutOffDate,
  readOnly = false,
  assignedUnit = null,
  initialSearch = '',
  onAddAbk,
  onUpdateAbk,
  onDeleteAbk,
  onMergeImportAbk,
  onProposeSppt,
  onNavigate,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<AbkSubTab>('rekap');
  const [filterCluster, setFilterCluster] = useState<'ALL' | ClusterType>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [filterJabatan, setFilterJabatan] = useState('ALL');
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(100);
  const [importError, setImportError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<{
    done: number;
    total: number;
    currentFile: string;
  } | null>(null);
  const [anjabPreview, setAnjabPreview] = useState<{
    items: AnjabPreviewItem[];
    skippedSheets: number;
    failedFiles: FailedAnjabFile[];
    sourceSummary: string;
  } | null>(null);
  const [inspectRowId, setInspectRowId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<ComputedAbkRow | null>(null);
  const [worksheetRow, setWorksheetRow] = useState<ComputedAbkRow | null>(null);
  const [worksheetVersion, setWorksheetVersion] = useState(0);
  const [showSpptEngine, setShowSpptEngine] = useState(false);
  const [showAddFormasiModal, setShowAddFormasiModal] = useState(false);
  const [formasiForm, setFormasiForm] = useState({
    unitName: assignedUnit || UNITS[0].name,
    jabatan: '',
    kelasJabatan: 7,
    standarAbk: 1,
    kuotaKemenkes: 0,
    syncEmployees: true,
  });

  const computedRows = useMemo(
    () => computeAbkRows(abkPositions, employees, cutOffDate),
    [abkPositions, employees, cutOffDate]
  );

  const recommendations = useMemo(
    () => generateSpptRecommendations(computedRows),
    [computedRows]
  );

  const jabatanOptions = useMemo(
    () => buildUnifiedJabatanOptions(employees, abkPositions),
    [abkPositions, employees]
  );

  const rowStatusMeta = useMemo(() => {
    const map = new Map<
      string,
      { isSaved: boolean; officialEntry: ReturnType<typeof findOfficialAnjabEntry> }
    >();
    let matched = 0;
    for (const row of computedRows) {
      const officialEntry = findOfficialAnjabEntry(row.jabatan, row.unitName, row.kelasJabatan);
      const isSaved = worksheetVersion >= 0 && hasSavedWorksheet(row);
      if (officialEntry) matched++;
      map.set(row.id, { isSaved, officialEntry });
    }
    return { map, matched, total: computedRows.length };
  }, [computedRows, worksheetVersion]);

  const officialCoverage = { matched: rowStatusMeta.matched, total: rowStatusMeta.total };
  const inspectRow = useMemo(
    () => (inspectRowId ? computedRows.find((r) => r.id === inspectRowId) || null : null),
    [computedRows, inspectRowId]
  );

  const openWorksheet = (row: ComputedAbkRow) => {
    setWorksheetRow(row);
  };

  const openAddFormasi = () => {
    setFormasiForm({
      unitName: assignedUnit || (filterUnit !== 'ALL' ? filterUnit : UNITS[0].name),
      jabatan: '',
      kelasJabatan: 7,
      standarAbk: 1,
      kuotaKemenkes: 0,
      syncEmployees: false,
    });
    setShowAddFormasiModal(true);
  };

  const handleSaveFormasi = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanJabatan = formasiForm.jabatan.trim();
    if (!cleanJabatan) {
      onToast('Nama jabatan wajib diisi.');
      return;
    }
    const kl = Math.max(1, Math.min(20, Number(formasiForm.kelasJabatan) || 7));
    const standar = Math.max(0, Math.min(999, Number(formasiForm.standarAbk) || 0));
    const kuota = Math.max(0, Math.min(999, Number(formasiForm.kuotaKemenkes) || 0));

    const unitMeta =
      ALL_ABK_UNIT_OPTIONS.find(
        (u) => u.name.toLowerCase() === formasiForm.unitName.trim().toLowerCase()
      ) || ALL_ABK_UNIT_OPTIONS[0];
    const targetUnitName = assignedUnit || unitMeta.name;
    const matchedUnit =
      ALL_ABK_UNIT_OPTIONS.find(
        (u) => u.name.toLowerCase() === targetUnitName.toLowerCase()
      ) || unitMeta;
    onAddAbk({
      id: buildAutoAbkId(matchedUnit.name, cleanJabatan),
      unitId: matchedUnit.id,
      unitName: matchedUnit.name,
      cluster: matchedUnit.cluster,
      jabatan: cleanJabatan,
      kelasJabatan: kl,
      standarAbk: standar,
      kuotaKemenkes: kuota,
      usulanFormasi: computeUsulanFormasi(-standar, kuota),
    });
    setShowAddFormasiModal(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedRows.filter((r) => {
      if (filterCluster !== 'ALL' && r.cluster !== filterCluster) return false;
      if (filterUnit !== 'ALL' && r.unitName.toLowerCase() !== filterUnit.toLowerCase()) {
        return false;
      }
      if (
        filterJabatan !== 'ALL' &&
        normalizeJabatan(r.jabatan) !== normalizeJabatan(filterJabatan)
      ) {
        return false;
      }
      if (!q) return true;
      return r.unitName.toLowerCase().includes(q) || r.jabatan.toLowerCase().includes(q);
    });
  }, [computedRows, filterCluster, filterUnit, filterJabatan, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        b: acc.b + r.eksistingAktif,
        tubel: acc.tubel + r.jumlahTubel,
        k: acc.k + r.standarAbk,
        s: acc.s + r.selisih,
        kuota: acc.kuota + r.kuotaKemenkes,
        usulan: acc.usulan + r.usulanFormasi,
      }),
      { b: 0, tubel: 0, k: 0, s: 0, kuota: 0, usulan: 0 }
    );
  }, [filtered]);

  const effectivePageSize = pageSize <= 0 ? Math.max(1, filtered.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * effectivePageSize;
  const paginatedRows = useMemo(
    () => (pageSize <= 0 ? filtered : filtered.slice(pageStart, pageStart + effectivePageSize)),
    [filtered, pageSize, pageStart, effectivePageSize]
  );

  const fillRateTotal = useMemo(
    () => computeFillRate(totals.b, totals.k),
    [totals.b, totals.k]
  );

  const handleImportAbkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setImportError(null);
    setImportProgress({ done: 0, total: files.length, currentFile: files[0].name });
    try {
      const res = await parseAnjabFiles(files, assignedUnit, (done, total, currentFile) => {
        setImportProgress({ done, total, currentFile });
      });
      if (res.items.length === 0) {
        setImportError(
          res.failedFiles.length > 0
            ? `Tidak ditemukan berkas Peta Jabatan / Anjab-ABK valid (${res.failedFiles.length} berkas gagal dibaca). Pastikan berkas tidak terenkripsi dan memuat kolom Jabatan / KL / K (ABK) atau format Anjab 17 Butir.`
            : 'Tidak ditemukan struktur Peta Jabatan (Lampiran II format lebar/2-3 kolom), dokumen Anjab-ABK, maupun Template 6 Kolom pada berkas yang dipilih.'
        );
        onToast('Tidak ada data Peta Jabatan / Anjab-ABK valid yang terdeteksi.');
      } else {
        const eligibleCount = files.filter((f) => {
          const l = f.name.toLowerCase();
          return (
            !l.startsWith('~$') &&
            (l.endsWith('.xlsx') || l.endsWith('.xls') || l.endsWith('.csv'))
          );
        }).length;
        const sourceSummary =
          eligibleCount === 1
            ? files[0].name
            : `${eligibleCount} berkas (${res.items.length} baris/sheet)`;
        setAnjabPreview({
          items: res.items,
          skippedSheets: res.skippedSheets,
          failedFiles: res.failedFiles,
          sourceSummary,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membaca berkas Excel/CSV Peta Jabatan & Anjab-ABK. Periksa format berkas dan coba kembali.';
      setImportError(msg);
      onToast('Gagal memindai berkas Excel.');
    } finally {
      setImportProgress(null);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden File & Folder Inputs (shared across sub-tabs) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        multiple
        aria-label="Impor Excel Peta Jabatan atau Anjab-ABK (.xlsx/.xls/.csv)"
        className="hidden"
        onChange={handleImportAbkFile}
      />
      <input
        ref={(el) => {
          folderInputRef.current = el;
          if (el) {
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
        }}
        type="file"
        accept=".xlsx,.xls,.csv"
        multiple
        aria-label="Pilih folder Anjab-ABK (batch upload semua subfolder Excel/CSV)"
        className="hidden"
        onChange={handleImportAbkFile}
      />

      {/* Modern 3 Sub-Tab Capsule Navigation Header */}
      <section className="no-print bg-white border border-slate-200/90 rounded-2xl p-3 md:p-4 shadow-xs space-y-3">
        <div
          role="tablist"
          aria-label="Navigasi Peta Jabatan dan Anjab-ABK"
          className="grid grid-cols-1 lg:grid-cols-3 gap-3"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveSubTab(tab.id)}
                className={`group relative overflow-hidden text-left px-4 py-3.5 rounded-xl border transition-all duration-200 flex items-start gap-3.5 cursor-pointer hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  tab.ringColor
                } ${isActive ? tab.activeCard : tab.inactiveCard}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-0 right-0 h-1 ${tab.accentBar} ${
                    isActive ? 'opacity-100' : 'opacity-75 group-hover:opacity-100'
                  }`}
                />
                <span
                  className={`mt-0.5 p-2.5 rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                    isActive ? tab.activeIcon : tab.inactiveIcon
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-xs md:text-[13px] font-extrabold leading-snug tracking-tight ${
                      isActive ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {tab.title}
                  </span>
                  <span
                    className={`block text-[11px] leading-snug mt-0.5 ${
                      isActive ? tab.activeSubtitle : 'text-slate-600'
                    }`}
                  >
                    {tab.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Contextual Action Strip per Active Sub-Tab */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[11px] text-slate-600 tabular-nums">
            {activeSubTab === 'rekap' && (
              <>
                Terhubung{' '}
                <strong className="text-teal-800">
                  {officialCoverage.matched}/{officialCoverage.total}
                </strong>{' '}
                formasi ke {DATABASE_ANJAB_ASLI_ENTRIES.length} data resmi ({OFFICIAL_ANJAB_DECREE_REF} · {REKAP_PETA_JABATAN_SHEETS.length} sheet)
              </>
            )}
            {activeSubTab === 'bagan' && (
              <>
                Visualisasi hierarki resmi Lampiran II Bupati Kupang · Perubahan KL &amp; ABK tersinkron otomatis dari impor &amp; tabel.
              </>
            )}
            {activeSubTab === 'katalog' && (
              <>
                Tersinkron langsung per unit kerja dari Peta Jabatan &amp; <strong>{DATABASE_ANJAB_ASLI_ENTRIES.length}</strong> uraian resmi 17 butir ({OFFICIAL_ANJAB_DECREE_REF}).
              </>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && activeSubTab !== 'katalog' && (
              <button
                type="button"
                disabled={importProgress !== null}
                onClick={() => fileInputRef.current?.click()}
                title="Impor adaptif Excel Peta Jabatan (format lebar Dinkes/Labkesda maupun 2-3 kolom Puskesmas), dokumen Anjab-ABK, atau Template 6 Kolom"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-700 text-teal-900 text-xs font-semibold hover:bg-teal-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Impor Excel Peta Jabatan
              </button>
            )}
            {!readOnly && activeSubTab === 'rekap' && (
              <>
                <button
                  type="button"
                  disabled={importProgress !== null}
                  onClick={() => folderInputRef.current?.click()}
                  title="Unggah satu folder beserta subfolder berkas Anjab-ABK (.xlsx/.xls/.csv)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  Impor Folder
                </button>
                <button
                  type="button"
                  onClick={openAddFormasi}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Jabatan
                </button>
              </>
            )}
            {activeSubTab === 'rekap' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    exportAbkTemplateRoundTrip(filtered);
                    onToast(`Diekspor ${filtered.length} formasi ke template 6 kolom standar (.xlsx).`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor 6 Kolom
                </button>
                <button
                  type="button"
                  onClick={downloadAbkExcelTemplate}
                  className="text-xs font-medium text-teal-700 hover:underline px-1 whitespace-nowrap shrink-0"
                >
                  Template
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportAbkMultiSheet(computedRows, abkPositions);
                    onToast('Berhasil mengekspor Peta Jabatan & ABK multi-sheet (.xlsx).');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor Multi-Sheet
                </button>
              </>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        {importProgress && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950"
          >
            <div className="w-4 h-4 border-2 border-teal-700 border-t-transparent rounded-full animate-spin shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold">
                Memindai dokumen Peta Jabatan &amp; Anjab-ABK ({importProgress.done} / {importProgress.total})
              </p>
              <p className="text-[11px] text-teal-800 truncate">{importProgress.currentFile}</p>
            </div>
            <div className="w-28 h-2 bg-teal-100 rounded-full overflow-hidden shrink-0">
              <div
                className="h-full bg-teal-700 transition-all duration-150"
                style={{
                  width: `${Math.min(100, Math.round((importProgress.done / Math.max(1, importProgress.total)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Validation Alert */}
        {importError && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Validasi Impor Dokumen Peta Jabatan &amp; Anjab-ABK</p>
                <p className="text-red-800 leading-relaxed">{importError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadAbkExcelTemplate}
                className="px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100"
              >
                Unduh Template 6 Kolom
              </button>
              <button
                type="button"
                onClick={() => setImportError(null)}
                aria-label="Tutup pesan kesalahan impor ABK"
                className="p-1 rounded text-red-500 hover:text-red-800 hover:bg-red-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SUB-TAB 1: REKAP FORMASI & RENBUT */}
      {activeSubTab === 'rekap' && (
        <div className="space-y-4">
          {/* Summary KPI Strip */}
          <section className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Eksisting Aktif (B)</p>
              <p className="text-xl font-extrabold text-teal-800 tabular-nums mt-0.5">
                {totals.b}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Tubel Dikecualikan</p>
              <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                {totals.tubel}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Standar ABK (K)</p>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {totals.k}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Selisih (B - K)</p>
              <p
                className={`text-xl font-extrabold tabular-nums mt-0.5 ${
                  totals.s < 0 ? 'text-red-700' : 'text-teal-800'
                }`}
              >
                {totals.s > 0 ? `+${totals.s}` : totals.s}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Fill Rate (B / K)</p>
              <p
                className={`text-xl font-extrabold tabular-nums mt-0.5 ${
                  fillRateTotal < 80 ? 'text-amber-700' : 'text-teal-800'
                }`}
              >
                {fillRateTotal}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <p className="text-[11px] text-slate-500">Kuota Kemenkes</p>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {totals.kuota}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 md:col-span-1">
              <p className="text-[11px] text-slate-500">Usulan Formasi</p>
              <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                {totals.usulan}
              </p>
            </div>
          </section>

          {/* Filter Bar */}
          <section className="no-print bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
            {assignedUnit ? (
              <span className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900">
                {assignedUnit}
              </span>
            ) : (
              <>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['ALL', 'DINKES', 'LABKESDA', 'PUSKESMAS'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setFilterCluster(key);
                        setFilterUnit('ALL');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                        filterCluster === key
                          ? 'bg-white text-teal-800 shadow-sm font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {key === 'ALL'
                        ? 'Semua'
                        : key === 'DINKES'
                          ? 'Dinkes'
                          : key === 'LABKESDA'
                            ? 'Labkesda'
                            : '26 PKM'}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Filter unit kerja ABK"
                  value={filterUnit}
                  onChange={(e) => setFilterUnit(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[235px]"
                >
                  <option value="ALL">Semua Unit Kerja ({ALL_ABK_UNIT_OPTIONS.length})</option>
                  <optgroup label="Dinas Kesehatan (Induk &amp; Pimpinan)">
                    {EXTRA_DINKES_UNIT_OPTIONS.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Struktur 36 Unit Kerja Resmi">
                    {UNITS.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </>
            )}
            <select
              aria-label="Filter jabatan ABK"
              value={filterJabatan}
              onChange={(e) => setFilterJabatan(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[220px]"
            >
              <option value="ALL">Semua Jabatan ({jabatanOptions.length})</option>
              {jabatanOptions.map((jab) => (
                <option key={jab} value={jab}>
                  {jab}
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Cari unit atau jabatan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </section>

          {/* Main Reconciliation Table */}
          <section className="print-surface bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                    <th className="py-3 px-2.5 font-semibold text-center w-10">No</th>
                    <th className="py-3 px-3 font-semibold">Unit Kerja</th>
                    <th className="py-3 px-3 font-semibold">Nama Jabatan</th>
                    <th
                      className="py-3 px-2 font-semibold text-center"
                      title="Kelas Jabatan — dapat diedit langsung dan tersinkron otomatis ke Bagan & Lembar Kerja 17 Butir"
                    >
                      KL
                    </th>
                    <th
                      className="py-3 px-2 font-semibold text-center"
                      title="Eksisting Aktif (tanpa Tubel aktif)"
                    >
                      Eksisting (B)
                    </th>
                    <th className="py-3 px-2 font-semibold text-center">Tubel</th>
                    <th className="py-3 px-2 font-semibold text-center" title="Standar ABK">
                      ABK (K)
                    </th>
                    <th
                      className="py-3 px-2.5 font-semibold text-center"
                      title="Selisih (B - K) & status formasi"
                    >
                      Selisih (S)
                    </th>
                    <th
                      className="py-3 px-2 font-semibold text-center"
                      title="Kuota Kemenkes"
                    >
                      Kuota
                    </th>
                    <th
                      className="py-3 px-2 font-semibold text-center"
                      title="Usulan Formasi Baru (Renbut CASN)"
                    >
                      Usulan
                    </th>
                    <th className="no-print py-3 px-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRows.map((row, idx) => {
                    const badge = getStatusBadge(row.statusAbk);
                    const meta = rowStatusMeta.map.get(row.id);
                    const hasOfficialOrSaved =
                      Boolean(meta?.isSaved) || Boolean(meta?.officialEntry);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-400">
                          {pageStart + idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800 max-w-[180px] leading-snug">
                          {row.unitName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-900 max-w-[205px] leading-snug font-medium">
                          {row.jabatan}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          {readOnly ? (
                            <span className="font-mono font-semibold tabular-nums text-slate-700">
                              {row.kelasJabatan}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={1}
                              max={20}
                              aria-label={`Kelas Jabatan ${row.jabatan} ${row.unitName}`}
                              value={row.kelasJabatan}
                              onChange={(e) => {
                                const nextKl = Math.max(
                                  1,
                                  Math.min(20, Math.round(Number(e.target.value) || 7))
                                );
                                onUpdateAbk(
                                  row.id,
                                  { kelasJabatan: nextKl },
                                  { basePosition: row }
                                );
                              }}
                              className="w-12 text-center px-1 py-1 border border-slate-300 rounded font-mono font-semibold tabular-nums bg-white focus:border-teal-600 focus:outline-none"
                            />
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold tabular-nums text-teal-800 whitespace-nowrap">
                          {row.eksistingAktif}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-amber-700 whitespace-nowrap">
                          {row.jumlahTubel > 0 ? row.jumlahTubel : '-'}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          {readOnly ? (
                            <span className="font-mono tabular-nums text-slate-700">
                              {row.standarAbk}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label={`Standar ABK ${row.jabatan} ${row.unitName}`}
                              value={row.standarAbk}
                              onChange={(e) =>
                                onUpdateAbk(
                                  row.id,
                                  { standarAbk: Math.max(0, Number(e.target.value) || 0) },
                                  { basePosition: row }
                                )
                              }
                              className="w-12 text-center px-1 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white focus:border-teal-600 focus:outline-none"
                            />
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                row.selisih < 0
                                  ? 'text-red-700'
                                  : row.selisih > 0
                                    ? 'text-sky-800'
                                    : 'text-slate-700'
                              }`}
                            >
                              {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          {readOnly ? (
                            <span className="font-mono tabular-nums text-slate-700">
                              {row.kuotaKemenkes}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label={`Kuota Kemenkes ${row.jabatan} ${row.unitName}`}
                              value={row.kuotaKemenkes}
                              onChange={(e) =>
                                onUpdateAbk(
                                  row.id,
                                  { kuotaKemenkes: Math.max(0, Number(e.target.value) || 0) },
                                  { basePosition: row }
                                )
                              }
                              className="w-12 text-center px-1 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white focus:border-teal-600 focus:outline-none"
                            />
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-center font-mono font-bold tabular-nums whitespace-nowrap ${
                            row.usulanFormasi > 0 ? 'text-amber-700' : 'text-slate-500'
                          }`}
                          title="Rumus terkunci: jika S < 0 maka max(0, |S| - Kuota Kemenkes), selain itu 0"
                        >
                          {row.usulanFormasi}
                        </td>
                        <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setInspectRowId(row.id)}
                              aria-label={`Inspeksi pegawai ${row.jabatan} ${row.unitName}`}
                              title="Inspeksi Pegawai Pengisi & Tubel"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 text-[11px] font-medium"
                            >
                              <Users className="w-3 h-3" />
                              {row.occupants.length + row.tubelOccupants.length}
                            </button>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() => setEditingRow(row)}
                                aria-label={`Edit formasi ${row.jabatan} ${row.unitName}`}
                                title="Edit Nama Jabatan / Unit / KL / ABK / Hapus"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300 bg-amber-50/80 text-amber-900 hover:bg-amber-100 text-[11px] font-semibold"
                              >
                                <Pencil className="w-3 h-3" />
                                <span className="hidden xl:inline">Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openWorksheet(row)}
                              aria-label={`Edit Lembar Kerja 17 Butir ${row.jabatan} ${row.unitName}`}
                              title={
                                meta?.officialEntry
                                  ? `Buka Lembar Kerja 17 Butir Resmi (${meta.officialEntry.tugas.length} tugas · Kepbup 652/2025)`
                                  : meta?.isSaved
                                    ? 'Buka Lembar Kerja 17 Butir tersimpan'
                                    : 'Edit & Buka Lembar Kerja Digital Anjab-ABK (17 Butir)'
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                hasOfficialOrSaved
                                  ? 'border-teal-700 bg-teal-50 text-teal-900 hover:bg-teal-100'
                                  : 'border-slate-300 text-slate-700 hover:text-teal-900 hover:bg-teal-50 hover:border-teal-300'
                              }`}
                            >
                              {readOnly ? (
                                <FileSpreadsheet className="w-3 h-3" />
                              ) : (
                                <Edit3 className="w-3 h-3" />
                              )}
                              <span className="hidden xl:inline">17 Butir</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-500">
                        Tidak ada formasi yang cocok dengan filter aktif.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-teal-50/80 border-t-2 border-teal-800 font-bold text-slate-900 whitespace-nowrap">
                    <td colSpan={3} className="py-3 px-3 text-xs uppercase tracking-wide text-teal-950">
                      Total Rekapitulasi ({filtered.length} Formasi)
                    </td>
                    <td className="py-3 px-2 text-center font-mono text-slate-400">-</td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-teal-900">
                      {totals.b}
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-amber-800">
                      {totals.tubel}
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-900">
                      {totals.k}
                    </td>
                    <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                      <span
                        className={
                          totals.s < 0
                            ? 'text-red-800'
                            : totals.s > 0
                              ? 'text-sky-800'
                              : 'text-slate-700'
                        }
                      >
                        {totals.s > 0 ? `+${totals.s}` : totals.s}
                      </span>
                      <span className="block text-[10px] font-sans font-medium text-slate-600">
                        Fill Rate {fillRateTotal}%
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-900">
                      {totals.kuota}
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-amber-800">
                      {totals.usulan}
                    </td>
                    <td className="no-print py-3 px-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
            {filtered.length > 50 && (
              <div className="no-print px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex items-center gap-2 tabular-nums">
                  <span>
                    Menampilkan{' '}
                    <strong className="text-slate-900">
                      {pageStart + 1}–{Math.min(pageStart + paginatedRows.length, filtered.length)}
                    </strong>{' '}
                    dari <strong className="text-slate-900">{filtered.length}</strong> formasi
                  </span>
                  <select
                    aria-label="Jumlah baris per halaman"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="px-2 py-1 text-xs border border-slate-300 rounded bg-white text-slate-800"
                  >
                    <option value={50}>50 / hal</option>
                    <option value={100}>100 / hal</option>
                    <option value={200}>200 / hal</option>
                    <option value={0}>Semua</option>
                  </select>
                </div>
                {pageSize > 0 && totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Sebelumnya
                    </button>
                    <span className="px-2 font-mono tabular-nums text-slate-800 font-semibold">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Berikutnya
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Collapsible SPPT Redistribution Engine */}
          <section className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-teal-800" />
                <h3 className="text-xs font-bold text-slate-900">
                  Mesin Rekomendasi Redistribusi SPPT ({recommendations.length} Pasangan Unit)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSpptEngine((v) => !v)}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                {showSpptEngine ? 'Sembunyikan' : 'Tampilkan Rekomendasi'}
              </button>
            </div>
            {showSpptEngine && (
              <div className="p-4">
                {recommendations.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {recommendations.slice(0, 6).map((rec, i) => (
                      <div
                        key={i}
                        className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2 bg-slate-50/50"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900">{rec.jabatan}</p>
                          <p className="text-xs text-slate-600 mt-1">
                            Surplus: <strong className="text-teal-800">{rec.dariUnit}</strong> → Defisit:{' '}
                            <strong className="text-red-700">{rec.keUnit}</strong>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                            Rekomendasi relokasi: <strong>{rec.rekomendasiJumlah} tenaga</strong>
                          </p>
                        </div>
                        {!readOnly && !assignedUnit && (
                          <button
                            type="button"
                            onClick={() => onProposeSppt(rec)}
                            className="w-full py-1.5 rounded-md bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                          >
                            Buat Draf Usulan SPPT
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Belum ada unit surplus yang cocok dengan unit defisit untuk jabatan yang sama.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: BAGAN PETA JABATAN VISUAL (LAMPIRAN II) */}
      {activeSubTab === 'bagan' && (
        <PetaJabatanOrgChart
          allRows={computedRows}
          employees={employees}
          assignedUnit={assignedUnit}
          readOnly={readOnly}
          onOpenWorksheet={openWorksheet}
          onEditRow={!readOnly ? (row) => setEditingRow(row) : undefined}
          onToast={onToast}
        />
      )}

      {/* SUB-TAB 3: KATALOG DOKUMEN ANJAB-ABK (PER UNIT KERJA) */}
      {activeSubTab === 'katalog' && (
        <AnjabCatalogTab
          computedRows={computedRows}
          assignedUnit={assignedUnit}
          worksheetVersion={worksheetVersion}
          onOpenWorksheet={openWorksheet}
        />
      )}

      {/* Occupant Inspector Modal */}
      {inspectRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white max-w-lg w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{inspectRow.jabatan}</h3>
                <p className="text-xs text-slate-500">
                  {inspectRow.unitName} · KL {inspectRow.kelasJabatan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRowId(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Tutup inspeksi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
              <div>
                <p className="font-semibold text-teal-800 mb-2">
                  Pengisi Aktif (Terhitung di B: {inspectRow.occupants.length})
                </p>
                {inspectRow.occupants.length > 0 ? (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {inspectRow.occupants.map((o) => (
                      <li key={o.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{o.nama}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {o.nip} · Gol. {o.golRuang}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                            BUP {formatIndoDate(getBupDate(o))}
                          </span>
                          {onNavigate && (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectRowId(null);
                                onNavigate('pegawai', undefined, o.nama);
                              }}
                              className="px-2 py-1 rounded border border-teal-700 text-teal-800 text-[10px] font-semibold hover:bg-teal-50"
                            >
                              Master
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">Belum ada pengisi aktif pada jabatan ini.</p>
                )}
              </div>

              {inspectRow.tubelOccupants.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-800 mb-2">
                    Sedang Tugas Belajar (Dikecualikan dari B: {inspectRow.tubelOccupants.length})
                  </p>
                  <ul className="divide-y divide-amber-100 border border-amber-200 rounded-lg bg-amber-50/50">
                    {inspectRow.tubelOccupants.map((t) => (
                      <li key={t.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{t.nama}</p>
                          <p className="text-[11px] text-amber-900">
                            Tubel: {formatIndoDate(t.tubelMulai)} s.d.{' '}
                            {formatIndoDate(t.tubelSelesai)}
                          </p>
                        </div>
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectRowId(null);
                              onNavigate('pegawai', undefined, t.nama);
                            }}
                            className="px-2 py-1 rounded border border-amber-400 bg-white text-amber-900 text-[10px] font-semibold hover:bg-amber-100 shrink-0"
                          >
                            Master
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Formasi Jabatan Modal */}
      {showAddFormasiModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="formasi-modal-title"
        >
          <form
            onSubmit={handleSaveFormasi}
            className="bg-white max-w-lg w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-teal-900 text-white flex items-start justify-between gap-3">
              <div>
                <h3 id="formasi-modal-title" className="text-sm font-bold">
                  Tambah Formasi Jabatan Baru
                </h3>
                <p className="text-[11px] text-teal-100 mt-0.5">
                  Terhubung otomatis dengan Master Pegawai &amp; perhitungan Renbut SDMK.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddFormasiModal(false)}
                className="p-1 text-teal-100 hover:text-white rounded-lg hover:bg-white/10"
                aria-label="Tutup modal formasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit Kerja</label>
                {assignedUnit ? (
                  <input
                    type="text"
                    readOnly
                    value={formasiForm.unitName}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-700 font-medium"
                  />
                ) : (
                  <select
                    aria-label="Unit Kerja Formasi"
                    value={formasiForm.unitName}
                    onChange={(e) => setFormasiForm((f) => ({ ...f, unitName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <optgroup label="Dinas Kesehatan (Induk &amp; Pimpinan)">
                      {EXTRA_DINKES_UNIT_OPTIONS.map((u) => (
                        <option key={u.id} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Struktur 36 Unit Kerja Resmi">
                      {UNITS.map((u) => (
                        <option key={u.id} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                )}
              </div>

              <div>
                <label htmlFor="abk-jabatan-input" className="block font-semibold text-slate-700 mb-1">
                  Nama Jabatan *
                </label>
                <input
                  id="abk-jabatan-input"
                  required
                  type="text"
                  list="abk-jabatan-catalog-list"
                  placeholder="Pilih dari katalog / Master Data atau ketik jabatan baru..."
                  value={formasiForm.jabatan}
                  onChange={(e) => {
                    const nextJab = e.target.value;
                    setFormasiForm((f) => ({
                      ...f,
                      jabatan: nextJab,
                      kelasJabatan: resolveKelasJabatan(nextJab, f.unitName),
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
                />
                {(() => {
                  const official = findOfficialAnjabEntry(formasiForm.jabatan, formasiForm.unitName);
                  if (!official) return null;
                  return (
                    <p className="mt-1.5 text-[11px] text-teal-800">
                      Terhubung {OFFICIAL_ANJAB_DECREE_REF} · KL{' '}
                      {official.kelas_jabatan || formasiForm.kelasJabatan} ·{' '}
                      {official.tugas.length} uraian tugas · JAM 1.250
                    </p>
                  );
                })()}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="abk-kl-input" className="block font-semibold text-slate-700 mb-1">
                    Kelas Jabatan (KL)
                  </label>
                  <input
                    id="abk-kl-input"
                    type="number"
                    min={1}
                    max={20}
                    value={formasiForm.kelasJabatan}
                    onChange={(e) =>
                      setFormasiForm((f) => ({ ...f, kelasJabatan: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="abk-standar-input" className="block font-semibold text-slate-700 mb-1">
                    Standar ABK (K)
                  </label>
                  <input
                    id="abk-standar-input"
                    type="number"
                    min={0}
                    max={999}
                    value={formasiForm.standarAbk}
                    onChange={(e) =>
                      setFormasiForm((f) => ({ ...f, standarAbk: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="abk-kuota-input" className="block font-semibold text-slate-700 mb-1">
                    Kuota Kemenkes
                  </label>
                  <input
                    id="abk-kuota-input"
                    type="number"
                    min={0}
                    max={999}
                    value={formasiForm.kuotaKemenkes}
                    onChange={(e) =>
                      setFormasiForm((f) => ({ ...f, kuotaKemenkes: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddFormasiModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                Simpan Formasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lembar Kerja Digital Anjab-ABK (17 Butir Informasi Jabatan Resmi — PRESERVED) */}
      {worksheetRow && (
        <AnjabWorksheetModal
          row={worksheetRow}
          settings={settings}
          jabatanOptions={jabatanOptions}
          readOnly={readOnly}
          onClose={() => setWorksheetRow(null)}
          onToast={onToast}
          onApplyToMap={(payload) => {
            const ok = onUpdateAbk(
              payload.id,
              {
                jabatan: payload.jabatan,
                kelasJabatan: payload.kelasJabatan,
                standarAbk: payload.standarAbk,
                kuotaKemenkes: payload.kuotaKemenkes,
                usulanFormasi: payload.usulanFormasi,
              },
              {
                syncEmployees: payload.syncEmployees,
                basePosition: worksheetRow,
              }
            );
            if (ok === false) return;
            setWorksheetVersion((v) => v + 1);
            setWorksheetRow(null);
            if (normalizeJabatan(payload.jabatan) === normalizeJabatan(worksheetRow.jabatan)) {
              onToast(
                `Lembar Kerja 17 Butir disimpan. KL = ${payload.kelasJabatan}, ABK (K) = ${payload.standarAbk}, seluruh tabel & bagan diperbarui.`
              );
            }
          }}
        />
      )}

      <datalist id="abk-jabatan-catalog-list">
        {jabatanOptions.map((jab) => (
          <option key={jab} value={jab} />
        ))}
      </datalist>

      {/* Modal Pratinjau & Verifikasi Cerdas Impor Excel Peta Jabatan & Anjab-ABK */}
      {anjabPreview && (
        <AnjabImportPreviewModal
          items={anjabPreview.items}
          skippedSheets={anjabPreview.skippedSheets}
          failedFiles={anjabPreview.failedFiles}
          employees={employees}
          abkPositions={abkPositions}
          cutOffDate={cutOffDate}
          assignedUnit={assignedUnit}
          jabatanOptions={jabatanOptions}
          onClose={() => setAnjabPreview(null)}
          onConfirmSave={(verifiedItems) => {
            onMergeImportAbk(verifiedItems, anjabPreview.sourceSummary);
            setWorksheetVersion((v) => v + 1);
            setAnjabPreview(null);
          }}
        />
      )}
      {/* Modal Edit Cepat & Hapus Formasi Jabatan */}
      {editingRow && (
        <EditFormasiModal
          row={editingRow}
          jabatanOptions={jabatanOptions}
          assignedUnit={assignedUnit}
          readOnly={readOnly}
          onClose={() => setEditingRow(null)}
          onOpenWorksheet={(row) => {
            setEditingRow(null);
            openWorksheet(row);
          }}
          onSave={(id, patch, options) => {
            const ok = onUpdateAbk(id, patch, options);
            if (ok !== false) {
              setWorksheetVersion((v) => v + 1);
            }
            return ok;
          }}
          onDelete={
            onDeleteAbk
              ? (id, row) => {
                  const ok = onDeleteAbk(id, row);
                  if (ok !== false) {
                    setWorksheetVersion((v) => v + 1);
                  }
                  return ok;
                }
              : undefined
          }
        />
      )}
    </div>
  );
};

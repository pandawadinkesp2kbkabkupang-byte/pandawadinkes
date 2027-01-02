import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  OFFICIAL_ANJAB_DECREE_REF,
  REKAP_PETA_JABATAN_SHEETS,
  findOfficialAnjabEntry,
  isLikelyValidPendidikan,
} from '../../data/databaseAnjabAsli';
import { UNITS } from '../../data/units';
import {
  WORKSHEET_STORAGE_KEY,
  computeWorksheetTotals,
  getSavedWorksheet,
} from '../../utils/anjabWorksheet';
import { ComputedAbkRow } from '../../utils/calculations';

interface AnjabCatalogTabProps {
  computedRows: ComputedAbkRow[];
  assignedUnit?: string | null;
  worksheetVersion?: number;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
}

type CatalogSourceFilter = 'ALL' | 'resmi' | 'custom' | 'template';
type ClusterFilter = 'ALL' | 'DINKES' | 'LABKESDA' | 'PUSKESMAS';

const PAGE_SIZE = 24;

const UNIT_ORDER_INDEX = new Map<string, number>(
  UNITS.map((u, idx) => [u.name.trim().toLowerCase(), idx + 10])
);

const EXTRA_UNIT_ORDER: Record<string, number> = {
  'dinas kesehatan': 0,
  'dinas kesehatan pengendalian penduduk dan keluarga berencana': 1,
  'sekretaris dinas kesehatan': 2,
  'bidang pengendalian penduduk, penyuluhan dan penggerakan': 9,
};

function getUnitSortOrder(row: ComputedAbkRow): number {
  const key = row.unitName.trim().toLowerCase();
  if (EXTRA_UNIT_ORDER[key] !== undefined) return EXTRA_UNIT_ORDER[key];
  const idx = UNIT_ORDER_INDEX.get(key);
  if (idx !== undefined) return idx;
  if (row.cluster === 'DINKES') return 50;
  if (row.cluster === 'LABKESDA') return 100;
  return 200;
}

function getClusterLabel(cluster: ComputedAbkRow['cluster']): string {
  if (cluster === 'DINKES') return 'Dinkes Induk';
  if (cluster === 'LABKESDA') return 'Labkesda';
  return 'Puskesmas';
}

interface EnrichedCatalogItem {
  row: ComputedAbkRow;
  sourceKind: 'custom' | 'resmi' | 'template';
  sourceLabel: string;
  taskCount: number | null;
  totalDesimal: number | null;
  pendidikan: string;
  isOverriddenFromOfficial: boolean;
  officialKl: number | null;
}

export const AnjabCatalogTab: React.FC<AnjabCatalogTabProps> = ({
  computedRows,
  assignedUnit = null,
  worksheetVersion = 0,
  onOpenWorksheet,
}) => {
  const [search, setSearch] = useState('');
  const [filterCluster, setFilterCluster] = useState<ClusterFilter>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>(assignedUnit || 'ALL');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [filterSource, setFilterSource] = useState<CatalogSourceFilter>('ALL');
  const [page, setPage] = useState(1);
  const [externalWsTick, setExternalWsTick] = useState(0);

  useEffect(() => {
    setFilterUnit(assignedUnit || 'ALL');
    setFilterCluster('ALL');
    setPage(1);
  }, [assignedUnit]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === WORKSHEET_STORAGE_KEY || e.key === null) {
        setExternalWsTick((t) => t + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Bangun daftar seluruh formasi aktif per unit kerja (tidak menggabungkan 26 Puskesmas jadi satu)
  const enrichedItems = useMemo<EnrichedCatalogItem[]>(() => {
    // Dependensi eksplisit agar refresh instan saat lembar kerja 17 butir disimpan lokal / lintas tab
    const _versionGuard = worksheetVersion + externalWsTick;
    void _versionGuard;

    const list = computedRows.map((row) => {
      const savedWs = getSavedWorksheet(row);
      const official = findOfficialAnjabEntry(row.jabatan, row.unitName, row.kelasJabatan);
      const officialKl = official ? parseInt(official.kelas_jabatan, 10) || null : null;

      if (savedWs) {
        const totals = computeWorksheetTotals(savedWs.tugasPokok, savedWs.timeUnitMode);
        const pendidikan = isLikelyValidPendidikan(savedWs.kualifikasiJabatan?.pendidikanFormal)
          ? savedWs.kualifikasiJabatan.pendidikanFormal.trim()
          : '';
        return {
          row,
          sourceKind: 'custom' as const,
          sourceLabel: '17 Butir Disesuaikan',
          taskCount: savedWs.tugasPokok.length,
          totalDesimal: totals.totalDesimal,
          pendidikan,
          isOverriddenFromOfficial: Boolean(
            official &&
              (row.kelasJabatan !== officialKl || row.standarAbk !== official.abk_bulat)
          ),
          officialKl,
        };
      }

      if (official) {
        const pendidikan = isLikelyValidPendidikan(official.pendidikan)
          ? official.pendidikan.trim()
          : '';
        return {
          row,
          sourceKind: 'resmi' as const,
          sourceLabel: 'Anjab Resmi Kepbup',
          taskCount: official.tugas.length,
          totalDesimal: Number(official.total_desimal || 0),
          pendidikan,
          isOverriddenFromOfficial:
            row.kelasJabatan !== officialKl || row.standarAbk !== official.abk_bulat,
          officialKl,
        };
      }

      return {
        row,
        sourceKind: 'template' as const,
        sourceLabel: 'Template Standar',
        taskCount: null,
        totalDesimal: null,
        pendidikan: '',
        isOverriddenFromOfficial: false,
        officialKl: null,
      };
    });

    list.sort((a, b) => {
      const orderA = getUnitSortOrder(a.row);
      const orderB = getUnitSortOrder(b.row);
      if (orderA !== orderB) return orderA - orderB;
      const unitCmp = a.row.unitName.localeCompare(b.row.unitName, 'id');
      if (unitCmp !== 0) return unitCmp;
      if (b.row.kelasJabatan !== a.row.kelasJabatan) return b.row.kelasJabatan - a.row.kelasJabatan;
      return a.row.jabatan.localeCompare(b.row.jabatan, 'id');
    });

    return list;
  }, [computedRows, worksheetVersion, externalWsTick]);

  // Hitung unit kerja secara terpisah (masing-masing Puskesmas berdiri sendiri)
  const groupedUnitOptions = useMemo(() => {
    const counts = new Map<string, { name: string; cluster: ComputedAbkRow['cluster']; count: number; order: number }>();
    for (const item of enrichedItems) {
      if (filterCluster !== 'ALL' && item.row.cluster !== filterCluster) continue;
      const key = item.row.unitName;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          name: item.row.unitName,
          cluster: item.row.cluster,
          count: 1,
          order: getUnitSortOrder(item.row),
        });
      }
    }
    const all = Array.from(counts.values());
    const sortFn = (
      a: { name: string; order: number },
      b: { name: string; order: number }
    ) => (a.order !== b.order ? a.order - b.order : a.name.localeCompare(b.name, 'id'));

    return {
      totalUnits: all.length,
      dinkes: all.filter((u) => u.cluster === 'DINKES').sort(sortFn),
      labkesda: all.filter((u) => u.cluster === 'LABKESDA').sort(sortFn),
      puskesmas: all
        .filter((u) => u.cluster === 'PUSKESMAS')
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    };
  }, [enrichedItems, filterCluster]);

  const effectiveFilterUnit = useMemo(() => {
    if (assignedUnit) return assignedUnit;
    if (filterUnit === 'ALL') return 'ALL';
    const existsInCluster = enrichedItems.some(
      (it) =>
        it.row.unitName === filterUnit &&
        (filterCluster === 'ALL' || it.row.cluster === filterCluster)
    );
    return existsInCluster ? filterUnit : 'ALL';
  }, [assignedUnit, filterUnit, filterCluster, enrichedItems]);

  const kelasOptions = useMemo(() => {
    const set = new Set<number>();
    for (const item of enrichedItems) {
      if (filterCluster !== 'ALL' && item.row.cluster !== filterCluster) continue;
      if (effectiveFilterUnit !== 'ALL' && item.row.unitName !== effectiveFilterUnit) continue;
      set.add(item.row.kelasJabatan);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [enrichedItems, filterCluster, effectiveFilterUnit]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter(({ row, sourceKind, pendidikan }) => {
      if (filterCluster !== 'ALL' && row.cluster !== filterCluster) return false;
      if (effectiveFilterUnit !== 'ALL' && row.unitName !== effectiveFilterUnit) return false;
      if (filterKelas !== 'ALL' && String(row.kelasJabatan) !== filterKelas) return false;
      if (filterSource !== 'ALL' && sourceKind !== filterSource) return false;
      if (!q) return true;
      return (
        row.jabatan.toLowerCase().includes(q) ||
        row.unitName.toLowerCase().includes(q) ||
        pendidikan.toLowerCase().includes(q)
      );
    });
  }, [enrichedItems, search, filterCluster, effectiveFilterUnit, filterKelas, filterSource]);

  const summary = useMemo(() => {
    const units = new Set<string>();
    let connected = 0;
    let totalAbk = 0;
    let totalAktif = 0;
    for (const item of filtered) {
      units.add(item.row.unitName);
      if (item.sourceKind === 'resmi' || item.sourceKind === 'custom') connected += 1;
      totalAbk += item.row.standarAbk;
      totalAktif += item.row.eksistingAktif;
    }
    return {
      unitCount: units.size,
      connected,
      totalAbk,
      totalAktif,
    };
  }, [filtered]);

  const hasActiveFilter = Boolean(
    search ||
      filterCluster !== 'ALL' ||
      (!assignedUnit && effectiveFilterUnit !== 'ALL') ||
      filterKelas !== 'ALL' ||
      filterSource !== 'ALL'
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  return (
    <div className="space-y-4">
      {/* Catalog Filter Bar (Per Unit Kerja) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Katalog Dokumen Anjab-ABK (Per Unit Kerja)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {effectiveFilterUnit !== 'ALL'
                ? `${effectiveFilterUnit} · ${summary.connected} dari ${filtered.length} formasi terhubung ke Anjab resmi / 17 butir.`
                : `Tersinkron langsung per unit kerja dengan Peta Jabatan (${OFFICIAL_ANJAB_DECREE_REF} · ${REKAP_PETA_JABATAN_SHEETS.length} sheet).`}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold tabular-nums">
            {filtered.length} / {enrichedItems.length} Formasi
          </span>
        </div>

        {/* Summary Metrics for Active Unit/Filter */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
            <p className="text-[10px] font-medium text-slate-500">Unit Kerja</p>
            <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
              {summary.unitCount}
            </p>
          </div>
          <div className="rounded-lg bg-teal-50/60 border border-teal-200/70 px-3 py-2">
            <p className="text-[10px] font-medium text-teal-800">Resmi / Disesuaikan</p>
            <p className="text-sm font-bold font-mono tabular-nums text-teal-950">
              {summary.connected}
              <span className="text-xs font-normal text-teal-700"> / {filtered.length}</span>
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
            <p className="text-[10px] font-medium text-slate-500">ABK (K) / Aktif (B)</p>
            <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
              {summary.totalAbk}
              <span className="text-xs font-normal text-slate-400"> / </span>
              <span className="text-teal-800">{summary.totalAktif}</span>
            </p>
          </div>
        </div>

        {/* Per-Unit Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Cari jabatan, nama unit, pendidikan..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>

          {!assignedUnit && (
            <select
              aria-label="Filter klaster katalog Anjab"
              value={filterCluster}
              onChange={(e) => {
                setFilterCluster(e.target.value as ClusterFilter);
                setFilterUnit('ALL');
                setPage(1);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Semua Klaster</option>
              <option value="DINKES">Dinas Kesehatan Induk</option>
              <option value="LABKESDA">UPTD Labkesda</option>
              <option value="PUSKESMAS">UPTD Puskesmas (26)</option>
            </select>
          )}

          <select
            aria-label="Filter unit kerja katalog Anjab"
            value={effectiveFilterUnit}
            disabled={Boolean(assignedUnit)}
            onChange={(e) => {
              setFilterUnit(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[300px] disabled:bg-slate-100 disabled:text-slate-600"
          >
            {!assignedUnit && (
              <option value="ALL">
                Semua Unit Kerja ({groupedUnitOptions.totalUnits})
              </option>
            )}
            {groupedUnitOptions.dinkes.length > 0 && (
              <optgroup label="Dinas Kesehatan Induk">
                {groupedUnitOptions.dinkes.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name} ({u.count})
                  </option>
                ))}
              </optgroup>
            )}
            {groupedUnitOptions.labkesda.length > 0 && (
              <optgroup label="UPTD Labkesda">
                {groupedUnitOptions.labkesda.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name} ({u.count})
                  </option>
                ))}
              </optgroup>
            )}
            {groupedUnitOptions.puskesmas.length > 0 && (
              <optgroup label={`UPTD Puskesmas (${groupedUnitOptions.puskesmas.length})`}>
                {groupedUnitOptions.puskesmas.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name} ({u.count})
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <select
            aria-label="Filter kelas jabatan katalog Anjab"
            value={filterKelas}
            onChange={(e) => {
              setFilterKelas(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kelas (KL)</option>
            {kelasOptions.map((kl) => (
              <option key={kl} value={String(kl)}>
                Kelas {kl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter sumber Anjab"
            value={filterSource}
            onChange={(e) => {
              setFilterSource(e.target.value as CatalogSourceFilter);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Sumber</option>
            <option value="resmi">Anjab Resmi Kepbup</option>
            <option value="custom">17 Butir Disesuaikan</option>
            <option value="template">Template Standar</option>
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterCluster('ALL');
                setFilterUnit(assignedUnit || 'ALL');
                setFilterKelas('ALL');
                setFilterSource('ALL');
                setPage(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Cards Grid */}
      {pageItems.length > 0 ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {pageItems.map((item) => {
            const { row, sourceKind, sourceLabel, taskCount, totalDesimal, isOverriddenFromOfficial, officialKl } = item;
            return (
              <article
                key={row.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-teal-400 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    <span className="inline-flex items-center gap-1 text-teal-800 truncate">
                      <Building2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">{row.unitName}</span>
                    </span>
                    <span className="text-slate-400 shrink-0">{getClusterLabel(row.cluster)}</span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">
                      {row.jabatan}
                    </h4>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums border ${
                        isOverriddenFromOfficial && officialKl && row.kelasJabatan !== officialKl
                          ? 'bg-sky-50 text-sky-900 border-sky-300'
                          : 'bg-teal-50 text-teal-900 border-teal-200'
                      }`}
                    >
                      KL {row.kelasJabatan}
                    </span>
                  </div>

                  <p
                    className={`text-[11px] font-medium ${
                      sourceKind === 'custom'
                        ? 'text-sky-800'
                        : sourceKind === 'resmi'
                          ? 'text-emerald-800'
                          : 'text-slate-500'
                    }`}
                  >
                    {sourceLabel}
                    {isOverriddenFromOfficial && officialKl && row.kelasJabatan !== officialKl
                      ? ` · SK awal KL ${officialKl}`
                      : ''}
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-slate-100 text-center">
                  <div>
                    <p className="text-[10px] text-slate-500">Tugas</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {taskCount !== null ? taskCount : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Desimal</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-700">
                      {totalDesimal !== null ? totalDesimal.toFixed(2) : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">ABK (K)</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-teal-800">
                      {row.standarAbk}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Aktif (B)</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {row.eksistingAktif}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenWorksheet(row)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 text-teal-900 bg-teal-50/50 hover:bg-teal-700 hover:text-white text-xs font-semibold transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Buka Lembar Kerja 17 Butir
                </button>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl py-12 text-center text-xs text-slate-500">
          Tidak ada formasi yang cocok dengan pencarian atau filter unit kerja Anda.
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs">
          <span className="text-slate-600 tabular-nums">
            Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong> ({filtered.length} formasi)
          </span>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

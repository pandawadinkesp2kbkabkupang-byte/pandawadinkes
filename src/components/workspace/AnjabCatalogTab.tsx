import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  DATABASE_ANJAB_ASLI_ENTRIES,
  OFFICIAL_ANJAB_DECREE_REF,
  OfficialAnjabEntry,
  REKAP_PETA_JABATAN_SHEETS,
} from '../../data/databaseAnjabAsli';
import { ALL_ABK_UNIT_OPTIONS } from '../../data/units';
import {
  buildAutoAbkId,
  ComputedAbkRow,
  computeUsulanFormasi,
  normalizeJabatan,
} from '../../utils/calculations';

interface AnjabCatalogTabProps {
  computedRows: ComputedAbkRow[];
  onOpenWorksheet: (row: ComputedAbkRow) => void;
}

const PAGE_SIZE = 24;

function guessUnitFromSumber(unitSumber: string): {
  id: string;
  name: string;
  cluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS';
} {
  const lower = (unitSumber || '').toLowerCase();
  if (lower.includes('laboratorium') || lower.includes('labkesda')) {
    const lab = ALL_ABK_UNIT_OPTIONS.find((u) => u.cluster === 'LABKESDA');
    if (lab) return lab;
  }
  if (lower.includes('puskesmas')) {
    const pkm = ALL_ABK_UNIT_OPTIONS.find(
      (u) => u.cluster === 'PUSKESMAS' && lower.includes(u.name.replace(/^puskesmas\s+/i, '').toLowerCase())
    );
    if (pkm) return pkm;
    const firstPkm = ALL_ABK_UNIT_OPTIONS.find((u) => u.cluster === 'PUSKESMAS');
    if (firstPkm) return firstPkm;
  }
  const keywordMap: Array<[string, string]> = [
    ['keuangan', 'keuangan'],
    ['umum dan kepegawaian', 'umum dan kepegawaian'],
    ['kesehatan masyarakat', 'kesehatan masyarakat'],
    ['pencegahan', 'p2p'],
    ['pelayanan', 'pelayanan kesehatan'],
    ['ketahanan', 'kb'],
    ['pengendalian penduduk', 'pengendalian'],
    ['sekretariat', 'sekretaris'],
  ];
  for (const [kw, match] of keywordMap) {
    if (lower.includes(kw)) {
      const found = ALL_ABK_UNIT_OPTIONS.find((u) => u.name.toLowerCase().includes(match));
      if (found) return found;
    }
  }
  return ALL_ABK_UNIT_OPTIONS[0];
}

function entryToComputedRow(
  entry: OfficialAnjabEntry,
  liveRow: ComputedAbkRow | undefined
): ComputedAbkRow {
  if (liveRow) return liveRow;
  const unit = guessUnitFromSumber(entry.unit_sumber);
  const klNum = Math.max(1, Math.min(20, parseInt(entry.kelas_jabatan, 10) || 7));
  const abk = Math.max(0, Math.round(Number(entry.abk_bulat) || 0));
  const selisih = -abk;
  return {
    id: buildAutoAbkId(unit.name, entry.jabatan),
    unitId: unit.id,
    unitName: unit.name,
    cluster: unit.cluster,
    jabatan: entry.jabatan,
    kelasJabatan: klNum,
    standarAbk: abk,
    kuotaKemenkes: 0,
    usulanFormasi: computeUsulanFormasi(selisih, 0),
    eksistingAktif: 0,
    jumlahTubel: 0,
    selisih,
    fillRate: abk > 0 ? 0 : 100,
    akanPensiun1Tahun: 0,
    statusAbk: selisih < 0 ? 'Kurang' : 'Ideal',
    occupants: [],
    tubelOccupants: [],
  };
}

export const AnjabCatalogTab: React.FC<AnjabCatalogTabProps> = ({
  computedRows,
  onOpenWorksheet,
}) => {
  const [search, setSearch] = useState('');
  const [filterSumber, setFilterSumber] = useState('ALL');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [page, setPage] = useState(1);

  const liveByNormJab = useMemo(() => {
    const map = new Map<string, ComputedAbkRow[]>();
    for (const r of computedRows) {
      const k = normalizeJabatan(r.jabatan);
      const list = map.get(k);
      if (list) list.push(r);
      else map.set(k, [r]);
    }
    return map;
  }, [computedRows]);

  const sumberOptions = useMemo(() => {
    return Array.from(
      new Set(DATABASE_ANJAB_ASLI_ENTRIES.map((e) => e.unit_sumber).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'id'));
  }, []);

  const enrichedEntries = useMemo(() => {
    return DATABASE_ANJAB_ASLI_ENTRIES.map((entry) => {
      const matches = liveByNormJab.get(normalizeJabatan(entry.jabatan)) || [];
      const unitHint = guessUnitFromSumber(entry.unit_sumber);
      const liveRow =
        matches.find((m) => m.unitName.toLowerCase() === unitHint.name.toLowerCase()) ||
        matches.find((m) => m.cluster === unitHint.cluster) ||
        matches[0];
      const baseKl = parseInt(entry.kelas_jabatan, 10) || 7;
      const effectiveKl = liveRow?.kelasJabatan ?? baseKl;
      const effectiveAbk = liveRow?.standarAbk ?? Math.max(0, Math.round(Number(entry.abk_bulat) || 0));
      const isSyncedOverride =
        Boolean(liveRow) && (liveRow!.kelasJabatan !== baseKl || liveRow!.standarAbk !== entry.abk_bulat);
      return {
        entry,
        liveRow,
        baseKl,
        effectiveKl,
        effectiveAbk,
        isSyncedOverride,
      };
    });
  }, [liveByNormJab]);

  const kelasOptions = useMemo(() => {
    return Array.from(new Set(enrichedEntries.map((e) => e.effectiveKl))).sort((a, b) => b - a);
  }, [enrichedEntries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedEntries.filter(({ entry, effectiveKl }) => {
      if (filterSumber !== 'ALL' && entry.unit_sumber !== filterSumber) return false;
      if (filterKelas !== 'ALL' && String(effectiveKl) !== filterKelas) return false;
      if (!q) return true;
      return (
        entry.jabatan.toLowerCase().includes(q) ||
        entry.unit_sumber.toLowerCase().includes(q) ||
        (entry.pendidikan || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedEntries, search, filterSumber, filterKelas]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  return (
    <div className="space-y-4">
      {/* Catalog Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Katalog Dokumen Anjab-ABK ({DATABASE_ANJAB_ASLI_ENTRIES.length} Jabatan Resmi)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sumber resmi {OFFICIAL_ANJAB_DECREE_REF} · {REKAP_PETA_JABATAN_SHEETS.length} sheet rekap peta jabatan. Nilai KL &amp; ABK tersinkron otomatis.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold tabular-nums">
            Menampilkan {filtered.length} / {DATABASE_ANJAB_ASLI_ENTRIES.length} Formasi
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Cari nama jabatan, unit sumber, pendidikan..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <select
            aria-label="Filter unit sumber katalog Anjab"
            value={filterSumber}
            onChange={(e) => {
              setFilterSumber(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[300px]"
          >
            <option value="ALL">Semua Unit Sumber ({sumberOptions.length})</option>
            {sumberOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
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
          {(search || filterSumber !== 'ALL' || filterKelas !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterSumber('ALL');
                setFilterKelas('ALL');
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
          {pageItems.map(({ entry, liveRow, baseKl, effectiveKl, effectiveAbk, isSyncedOverride }) => (
            <article
              key={entry.key}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-teal-400 transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">
                    {entry.jabatan}
                  </h4>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums border ${
                      isSyncedOverride && effectiveKl !== baseKl
                        ? 'bg-sky-50 text-sky-900 border-sky-300'
                        : 'bg-teal-50 text-teal-900 border-teal-200'
                    }`}
                  >
                    KL {effectiveKl}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                  {entry.unit_sumber || 'Dinas Kesehatan Kab. Kupang'}
                </p>
                {isSyncedOverride && (
                  <p className="text-[10px] font-semibold text-sky-800">
                    Tersinkron dengan Peta Jabatan
                    {effectiveKl !== baseKl ? ` (SK awal KL ${baseKl})` : ''}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 text-center">
                <div>
                  <p className="text-[10px] text-slate-500">Tugas Pokok</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {entry.tugas.length}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Total Desimal</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-700">
                    {Number(entry.total_desimal || 0).toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">ABK (K)</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-teal-800">
                    {effectiveAbk}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenWorksheet(entryToComputedRow(entry, liveRow))}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 text-teal-900 bg-teal-50/50 hover:bg-teal-700 hover:text-white text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Buka Lembar Kerja 17 Butir
              </button>
            </article>
          ))}
        </section>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl py-12 text-center text-xs text-slate-500">
          Tidak ada formasi resmi yang cocok dengan pencarian atau filter Anda.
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

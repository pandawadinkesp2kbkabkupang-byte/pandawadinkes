import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Download,
  Printer,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AbkPosition, ClusterType, Employee } from '../../types';
import { JABATAN_CATALOG } from '../../data/jabatanCatalog';
import {
  ComputedAbkRow,
  computeAbkRows,
  computeFillRate,
  formatIndoDate,
  generateSpptRecommendations,
  getBupDate,
  normalizeJabatan,
  SpptRecommendation,
} from '../../utils/calculations';
import {
  downloadAbkExcelTemplate,
  exportAbkMultiSheet,
  exportAbkTemplateRoundTrip,
  importAbkFromExcel,
} from '../../utils/excel';

interface AbkRenbutViewProps {
  abkPositions: AbkPosition[];
  employees: Employee[];
  cutOffDate: string;
  readOnly?: boolean;
  assignedUnit?: string | null;
  onUpdateAbk: (id: string, patch: Partial<AbkPosition>) => void;
  onImportAbk: (positions: AbkPosition[], sheetName: string) => void;
  onProposeSppt: (rec: SpptRecommendation) => void;
  onToast: (msg: string) => void;
}

export const AbkRenbutView: React.FC<AbkRenbutViewProps> = ({
  abkPositions,
  employees,
  cutOffDate,
  readOnly = false,
  assignedUnit = null,
  onUpdateAbk,
  onImportAbk,
  onProposeSppt,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filterCluster, setFilterCluster] = useState<'ALL' | ClusterType>('ALL');
  const [filterJabatan, setFilterJabatan] = useState('ALL');
  const [search, setSearch] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [inspectRow, setInspectRow] = useState<ComputedAbkRow | null>(null);
  const [showSpptEngine, setShowSpptEngine] = useState(true);

  const computedRows = useMemo(
    () => computeAbkRows(abkPositions, employees, cutOffDate),
    [abkPositions, employees, cutOffDate]
  );

  const recommendations = useMemo(
    () => generateSpptRecommendations(computedRows),
    [computedRows]
  );

  const jabatanOptions = useMemo(() => {
    const merged = new Set<string>(JABATAN_CATALOG);
    abkPositions.forEach((p) => {
      if (p.jabatan?.trim()) merged.add(p.jabatan.trim());
    });
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [abkPositions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedRows.filter((r) => {
      if (filterCluster !== 'ALL' && r.cluster !== filterCluster) return false;
      if (filterJabatan !== 'ALL' && normalizeJabatan(r.jabatan) !== normalizeJabatan(filterJabatan)) return false;
      if (!q) return true;
      return r.unitName.toLowerCase().includes(q) || r.jabatan.toLowerCase().includes(q);
    });
  }, [computedRows, filterCluster, filterJabatan, search]);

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

  const fillRateTotal = useMemo(
    () => computeFillRate(totals.b, totals.k),
    [totals.b, totals.k]
  );

  const handleImportAbkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const res = await importAbkFromExcel(file);
      if (res.positions.length === 0) {
        setImportError('Tidak ada baris formasi valid ditemukan dalam berkas Excel ABK 6 kolom.');
        onToast('Tidak ada baris formasi ABK valid ditemukan.');
      } else {
        onImportAbk(res.positions, res.sheetName);
        onToast(`Berhasil mengimpor ${res.positions.length} formasi dari sheet "${res.sheetName}" (${res.skipped} dilewati).`);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membaca berkas Excel ABK. Pastikan menggunakan Template 6 Kolom resmi.';
      setImportError(msg);
      onToast('Impor ABK ditolak: format kolom tidak sesuai template 6 kolom.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Eksisting Aktif (B)</p>
          <p className="text-xl font-extrabold text-teal-800 tabular-nums mt-0.5">{totals.b}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Tubel Dikecualikan</p>
          <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">{totals.tubel}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Standar ABK (K)</p>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{totals.k}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Selisih (B - K)</p>
          <p className={`text-xl font-extrabold tabular-nums mt-0.5 ${totals.s < 0 ? 'text-red-700' : 'text-teal-800'}`}>
            {totals.s > 0 ? `+${totals.s}` : totals.s}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Fill Rate (B / K)</p>
          <p className={`text-xl font-extrabold tabular-nums mt-0.5 ${fillRateTotal < 80 ? 'text-amber-700' : 'text-teal-800'}`}>
            {fillRateTotal}%
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Kuota Kemenkes</p>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{totals.kuota}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 md:col-span-1">
          <p className="text-[11px] text-slate-500">Usulan Formasi Baru</p>
          <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">{totals.usulan}</p>
        </div>
      </section>

      {/* SPPT Redistribution Engine */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-teal-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-teal-800" />
            <h3 className="text-sm font-bold text-teal-950">
              Mesin Rekomendasi Redistribusi SPPT ({recommendations.length} Pasangan Unit)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowSpptEngine((v) => !v)}
            className="text-xs font-semibold text-teal-800 hover:underline"
          >
            {showSpptEngine ? 'Sembunyikan' : 'Tampilkan'}
          </button>
        </div>
        {showSpptEngine && (
          <div className="p-4">
            {recommendations.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {recommendations.slice(0, 6).map((rec, i) => (
                  <div key={i} className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2 bg-slate-50/50">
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
              <p className="text-xs text-slate-500">Belum ada unit surplus yang cocok dengan unit defisit untuk jabatan yang sama.</p>
            )}
          </div>
        )}
      </section>

      {/* Toolbar */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {assignedUnit ? (
              <span className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900">
                {assignedUnit}
              </span>
            ) : (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['ALL', 'DINKES', 'LABKESDA', 'PUSKESMAS'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterCluster(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                      filterCluster === key ? 'bg-white text-teal-800 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {key === 'ALL' ? 'Semua (36 Unit)' : key === 'DINKES' ? 'Dinkes Induk' : key === 'LABKESDA' ? 'Labkesda' : '26 Puskesmas'}
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Cari unit atau jabatan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-48"
              />
            </div>
            <select
              aria-label="Filter jabatan ABK"
              value={filterJabatan}
              onChange={(e) => setFilterJabatan(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[230px]"
            >
              <option value="ALL">Semua Jabatan ({jabatanOptions.length})</option>
              {jabatanOptions.map((jab) => (
                <option key={jab} value={jab}>{jab}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleImportAbkFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Impor ABK (6 Kolom)
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                exportAbkTemplateRoundTrip(filtered);
                onToast(`Diekspor ${filtered.length} formasi ke template 6 kolom standar (.xlsx).`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor 6 Kolom
            </button>
            <button
              type="button"
              onClick={downloadAbkExcelTemplate}
              className="text-xs font-medium text-teal-700 hover:underline px-1.5"
            >
              Template 6 Kolom
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Bagan Resmi
            </button>
            <button
              type="button"
              onClick={() => {
                exportAbkMultiSheet(computedRows, abkPositions);
                onToast('Berhasil mengekspor Peta Jabatan & ABK multi-sheet (.xlsx).');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Multi-Sheet
            </button>
          </div>
        </div>

        {/* Strict 6-Column Excel Validation Alert */}
        {importError && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Validasi Impor Excel ABK Ditolak</p>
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

      {/* Main ABK Matrix Table */}
      <section className="print-surface bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                <th className="py-3 px-3 font-semibold">Unit Kerja</th>
                <th className="py-3 px-3 font-semibold">Nama Jabatan</th>
                <th className="py-3 px-2 font-semibold text-center">KL</th>
                <th className="py-3 px-2 font-semibold text-center" title="Eksisting Aktif (tanpa Tubel aktif)">B</th>
                <th className="py-3 px-2 font-semibold text-center">Tubel</th>
                <th className="py-3 px-2 font-semibold text-center" title="Standar ABK">ABK (K)</th>
                <th className="py-3 px-2 font-semibold text-center" title="Selisih (B - K) & Fill Rate">Selisih (S)</th>
                <th className="py-3 px-2 font-semibold text-center" title="Akan Pensiun <= 1 Tahun">BUP ≤1T</th>
                <th className="py-3 px-2 font-semibold text-center" title="Rekomendasi / Kuota Kemenkes">Kuota</th>
                <th className="py-3 px-2 font-semibold text-center" title="Usulan Formasi Baru (Renbut CASN)">Usulan</th>
                <th className="no-print py-3 px-3 font-semibold text-right">Inspeksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 font-medium text-slate-800 max-w-[180px] leading-snug">{row.unitName}</td>
                  <td className="py-2.5 px-3 text-slate-900 max-w-[185px] leading-snug">{row.jabatan}</td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    KL {row.kelasJabatan}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono font-bold tabular-nums text-teal-800 whitespace-nowrap">
                    {row.eksistingAktif}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-amber-700 whitespace-nowrap">
                    {row.jumlahTubel > 0 ? row.jumlahTubel : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap">
                    {readOnly ? (
                      <span className="font-mono tabular-nums text-slate-700">{row.standarAbk}</span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={99}
                        aria-label={`Standar ABK ${row.jabatan} ${row.unitName}`}
                        value={row.standarAbk}
                        onChange={(e) => onUpdateAbk(row.id, { standarAbk: Math.max(0, Number(e.target.value)) })}
                        className="w-12 text-center px-1 py-1 border border-slate-300 rounded font-mono tabular-nums"
                      />
                    )}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-center font-mono font-bold tabular-nums whitespace-nowrap ${
                      row.selisih < 0 ? 'text-red-700' : row.selisih > 0 ? 'text-teal-700' : 'text-slate-600'
                    }`}
                  >
                    {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                    <span className="block text-[10px] font-sans font-normal text-slate-500 whitespace-nowrap">
                      {row.fillRate}% · {row.statusAbk}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {row.akanPensiun1Tahun > 0 ? row.akanPensiun1Tahun : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap">
                    {readOnly ? (
                      <span className="font-mono tabular-nums text-slate-700">{row.kuotaKemenkes}</span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={99}
                        aria-label={`Kuota Kemenkes ${row.jabatan} ${row.unitName}`}
                        value={row.kuotaKemenkes}
                        onChange={(e) => onUpdateAbk(row.id, { kuotaKemenkes: Math.max(0, Number(e.target.value)) })}
                        className="w-12 text-center px-1 py-1 border border-slate-300 rounded font-mono tabular-nums"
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
                    <button
                      type="button"
                      onClick={() => setInspectRow(row)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 text-[11px] font-medium"
                    >
                      <Users className="w-3 h-3" />
                      {row.occupants.length + row.tubelOccupants.length}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Occupant Inspector Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="bg-white max-w-lg w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{inspectRow.jabatan}</h3>
                <p className="text-xs text-slate-500">{inspectRow.unitName} · KL {inspectRow.kelasJabatan}</p>
              </div>
              <button type="button" onClick={() => setInspectRow(null)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Tutup inspeksi">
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
                        <div>
                          <p className="font-semibold text-slate-900">{o.nama}</p>
                          <p className="font-mono text-[11px] text-slate-500">{o.nip} · Gol. {o.golRuang}</p>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          BUP {formatIndoDate(getBupDate(o))}
                        </span>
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
                      <li key={t.id} className="p-2.5">
                        <p className="font-semibold text-slate-900">{t.nama}</p>
                        <p className="text-[11px] text-amber-900">
                          Tubel: {formatIndoDate(t.tubelMulai)} s.d. {formatIndoDate(t.tubelSelesai)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

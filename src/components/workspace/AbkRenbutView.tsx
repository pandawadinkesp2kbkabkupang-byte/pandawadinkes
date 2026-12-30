import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import { AbkPosition, ClusterType, Employee } from '../../types';
import {
  ComputedAbkRow,
  computeAbkRows,
  formatIndoDate,
  generateSpptRecommendations,
  getBupDate,
  SpptRecommendation,
} from '../../utils/calculations';
import { exportAbkMultiSheet } from '../../utils/excel';

interface AbkRenbutViewProps {
  abkPositions: AbkPosition[];
  employees: Employee[];
  cutOffDate: string;
  onUpdateAbk: (id: string, patch: Partial<AbkPosition>) => void;
  onProposeSppt: (rec: SpptRecommendation) => void;
  onToast: (msg: string) => void;
}

export const AbkRenbutView: React.FC<AbkRenbutViewProps> = ({
  abkPositions,
  employees,
  cutOffDate,
  onUpdateAbk,
  onProposeSppt,
  onToast,
}) => {
  const [filterCluster, setFilterCluster] = useState<'ALL' | ClusterType>('ALL');
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedRows.filter((r) => {
      if (filterCluster !== 'ALL' && r.cluster !== filterCluster) return false;
      if (!q) return true;
      return r.unitName.toLowerCase().includes(q) || r.jabatan.toLowerCase().includes(q);
    });
  }, [computedRows, filterCluster, search]);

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

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <section className="grid grid-cols-2 md:grid-cols-6 gap-3">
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
          <p className="text-[11px] text-slate-500">Kuota Kemenkes</p>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{totals.kuota}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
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
                    <button
                      type="button"
                      onClick={() => onProposeSppt(rec)}
                      className="w-full py-1.5 rounded-md bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                    >
                      Buat Draf Usulan SPPT
                    </button>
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
      <section className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Cari unit atau jabatan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-52"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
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
            Ekspor Excel Multi-Sheet
          </button>
        </div>
      </section>

      {/* Main ABK Matrix Table */}
      <section className="print-surface bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                <th className="py-3 px-4 font-semibold">Unit Kerja</th>
                <th className="py-3 px-4 font-semibold">Nama Jabatan</th>
                <th className="py-3 px-3 font-semibold text-center">KL</th>
                <th className="py-3 px-3 font-semibold text-center">Eksisting (B)</th>
                <th className="py-3 px-3 font-semibold text-center">Tubel</th>
                <th className="py-3 px-3 font-semibold text-center">Standar ABK (K)</th>
                <th className="py-3 px-3 font-semibold text-center">Selisih (S)</th>
                <th className="py-3 px-3 font-semibold text-center">Pensiun &le;1 Thn</th>
                <th className="py-3 px-3 font-semibold text-center">Kuota Kemenkes</th>
                <th className="py-3 px-3 font-semibold text-center">Usulan Formasi</th>
                <th className="no-print py-3 px-4 font-semibold text-right">Inspeksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">{row.unitName}</td>
                  <td className="py-2.5 px-4 text-slate-900">{row.jabatan}</td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600">
                    KL {row.kelasJabatan}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-teal-800">
                    {row.eksistingAktif}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-amber-700">
                    {row.jumlahTubel > 0 ? row.jumlahTubel : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="number"
                      min={0}
                      max={99}
                      aria-label={`Standar ABK ${row.jabatan} ${row.unitName}`}
                      value={row.standarAbk}
                      onChange={(e) => onUpdateAbk(row.id, { standarAbk: Math.max(0, Number(e.target.value)) })}
                      className="w-14 text-center px-1.5 py-1 border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </td>
                  <td
                    className={`py-2.5 px-3 text-center font-mono font-bold tabular-nums ${
                      row.selisih < 0 ? 'text-red-700' : row.selisih > 0 ? 'text-teal-700' : 'text-slate-600'
                    }`}
                  >
                    {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                    {row.akanPensiun1Tahun > 0 ? row.akanPensiun1Tahun : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                    {row.kuotaKemenkes}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="number"
                      min={0}
                      max={99}
                      aria-label={`Usulan formasi ${row.jabatan} ${row.unitName}`}
                      value={row.usulanFormasi}
                      onChange={(e) => onUpdateAbk(row.id, { usulanFormasi: Math.max(0, Number(e.target.value)) })}
                      className="w-14 text-center px-1.5 py-1 border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </td>
                  <td className="no-print py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setInspectRow(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-medium"
                    >
                      <Users className="w-3.5 h-3.5" />
                      {row.occupants.length + row.tubelOccupants.length} Pengisi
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

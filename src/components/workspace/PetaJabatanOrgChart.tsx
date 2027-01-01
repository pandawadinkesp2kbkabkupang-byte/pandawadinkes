import React, { useMemo, useState } from 'react';
import { Minus, Plus, Printer, RotateCcw, Building2, FileSpreadsheet } from 'lucide-react';
import { Employee } from '../../types';
import { PUSKESMAS_UNITS, ALL_ABK_UNIT_OPTIONS } from '../../data/units';
import {
  buildAutoAbkId,
  ComputedAbkRow,
  computeUsulanFormasi,
} from '../../utils/calculations';
import {
  buildDinkesIndukTree,
  buildUptdTree,
  computeKekuatanPegawaiSummary,
  computeKelasJabatanRecap,
  filterEmployeesForPetaUnit,
  filterRowsForPetaUnit,
  getPetaUnitLabel,
  OrgGroupCard,
  OrgNodeCard,
  PetaUnitSelection,
} from '../../utils/petaJabatanTree';

interface PetaJabatanOrgChartProps {
  allRows: ComputedAbkRow[];
  employees: Employee[];
  assignedUnit?: string | null;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
}

function buildRowFromNode(node: OrgNodeCard): ComputedAbkRow {
  if (node.row) return node.row;
  const unitMeta = ALL_ABK_UNIT_OPTIONS.find(
    (u) => u.name.toLowerCase() === node.fallbackUnitName.toLowerCase()
  );
  const selisih = node.eksisting - node.abk;
  return {
    id: buildAutoAbkId(node.fallbackUnitName, node.title),
    unitId: unitMeta?.id || 'unit-custom',
    unitName: unitMeta?.name || node.fallbackUnitName,
    cluster: unitMeta?.cluster || node.fallbackCluster,
    jabatan: node.title,
    kelasJabatan: node.kelasJabatan,
    standarAbk: node.abk,
    kuotaKemenkes: 0,
    usulanFormasi: computeUsulanFormasi(selisih, 0),
    eksistingAktif: node.eksisting,
    jumlahTubel: node.tubel,
    selisih,
    fillRate: node.abk > 0 ? Math.round((node.eksisting / node.abk) * 100) : 100,
    akanPensiun1Tahun: 0,
    statusAbk: selisih < 0 ? 'Kurang' : selisih > 0 ? 'Surplus' : 'Ideal',
    occupants: [],
    tubelOccupants: [],
  };
}

function selisihBadgeClass(selisih: number): string {
  if (selisih < 0) return 'text-red-700 font-bold';
  if (selisih > 0) return 'text-teal-700 font-bold';
  return 'text-slate-600 font-semibold';
}

const ACCENT_HEADER: Record<OrgGroupCard['accent'], string> = {
  teal: 'bg-teal-800 text-white border-teal-900',
  sky: 'bg-sky-800 text-white border-sky-900',
  amber: 'bg-amber-600 text-white border-amber-700',
  slate: 'bg-slate-700 text-white border-slate-800',
};

const StructuralNodeBox: React.FC<{
  node: OrgNodeCard;
  primary?: boolean;
  compact?: boolean;
  onClick: () => void;
}> = ({ node, primary = false, compact = false, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Klik untuk membuka Lembar Kerja 17 Butir: ${node.title}`}
      className={`group text-left rounded-lg border transition-colors cursor-pointer ${
        primary
          ? 'bg-teal-900 text-white border-teal-950 hover:bg-teal-800 shadow-sm min-w-[230px]'
          : 'bg-white text-slate-900 border-teal-700/60 hover:border-teal-700 hover:bg-teal-50/40 min-w-[195px]'
      } ${compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {node.subtitle && (
            <p
              className={`text-[9px] uppercase tracking-wider font-semibold leading-tight ${
                primary ? 'text-amber-300' : 'text-teal-800'
              }`}
            >
              {node.subtitle}
            </p>
          )}
          <p
            className={`font-bold leading-tight mt-0.5 ${
              compact ? 'text-[10.5px]' : 'text-[11.5px]'
            } ${primary ? 'text-white' : 'text-slate-900'}`}
          >
            {node.title}
          </p>
        </div>
        <span
          className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums border ${
            primary
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-teal-50 text-teal-900 border-teal-200'
          }`}
        >
          KL {node.kelasJabatan}
        </span>
      </div>
      <div
        className={`mt-1.5 pt-1.5 border-t flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
          primary ? 'border-white/20 text-teal-100' : 'border-slate-100 text-slate-600'
        }`}
      >
        <span>B: {node.eksisting}</span>
        <span>K: {node.abk}</span>
        <span
          className={
            primary
              ? node.selisih < 0
                ? 'text-amber-200 font-bold'
                : 'text-emerald-200 font-bold'
              : selisihBadgeClass(node.selisih)
          }
        >
          S: {node.selisih > 0 ? `+${node.selisih}` : node.selisih}
        </span>
      </div>
    </button>
  );
};

const JobGroupTableCard: React.FC<{
  group: OrgGroupCard;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
}> = ({ group, onOpenWorksheet }) => {
  const sumB = group.rows.reduce((s, r) => s + r.eksistingAktif, 0);
  const sumK = group.rows.reduce((s, r) => s + r.standarAbk, 0);
  const sumS = group.rows.reduce((s, r) => s + r.selisih, 0);

  return (
    <div className="bg-white border border-slate-300 rounded-lg overflow-hidden flex flex-col">
      {group.headNode && (
        <div className="p-2 bg-slate-50 border-b border-slate-200 flex justify-center">
          <StructuralNodeBox
            node={group.headNode}
            compact
            onClick={() => onOpenWorksheet(buildRowFromNode(group.headNode!))}
          />
        </div>
      )}
      <div className={`px-2.5 py-1.5 border-b ${ACCENT_HEADER[group.accent]}`}>
        <p className="text-[10.5px] font-bold uppercase tracking-wide leading-tight">
          {group.title}
        </p>
        {group.subtitle && (
          <p className="text-[9.5px] opacity-90 leading-tight mt-0.5">{group.subtitle}</p>
        )}
      </div>
      <div className="overflow-x-auto flex-1">
        <table className="w-full text-left border-collapse text-[10px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="py-1.5 px-2 font-semibold">Nama Jabatan</th>
              <th className="py-1.5 px-1 font-semibold text-center w-8">KL</th>
              <th className="py-1.5 px-1 font-semibold text-center w-7">B</th>
              <th className="py-1.5 px-1 font-semibold text-center w-7">K</th>
              <th className="py-1.5 px-1.5 font-semibold text-center w-8">S</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {group.rows.length > 0 ? (
              group.rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onOpenWorksheet(row)}
                  title="Klik untuk membuka Lembar Kerja Digital Anjab-ABK (17 Butir)"
                  className="hover:bg-teal-50/70 cursor-pointer transition-colors"
                >
                  <td className="py-1.5 px-2 text-slate-800 leading-snug font-medium">
                    {row.jabatan}
                  </td>
                  <td className="py-1.5 px-1 text-center font-mono tabular-nums text-slate-700 font-semibold">
                    {row.kelasJabatan}
                  </td>
                  <td className="py-1.5 px-1 text-center font-mono tabular-nums text-teal-800 font-semibold">
                    {row.eksistingAktif}
                  </td>
                  <td className="py-1.5 px-1 text-center font-mono tabular-nums text-slate-900 font-semibold">
                    {row.standarAbk}
                  </td>
                  <td className={`py-1.5 px-1.5 text-center font-mono tabular-nums ${selisihBadgeClass(row.selisih)}`}>
                    {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="py-3 px-2 text-center text-slate-400 italic">
                  Belum ada data formasi pada kelompok ini
                </td>
              </tr>
            )}
          </tbody>
          {group.rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 font-mono text-[10px] font-bold text-slate-800 tabular-nums">
                <td className="py-1.5 px-2 font-sans uppercase text-[9.5px] text-slate-600">
                  Subtotal ({group.rows.length})
                </td>
                <td className="py-1.5 px-1 text-center text-slate-400">-</td>
                <td className="py-1.5 px-1 text-center text-teal-800">{sumB}</td>
                <td className="py-1.5 px-1 text-center">{sumK}</td>
                <td className={`py-1.5 px-1.5 text-center ${selisihBadgeClass(sumS)}`}>
                  {sumS > 0 ? `+${sumS}` : sumS}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};

export const PetaJabatanOrgChart: React.FC<PetaJabatanOrgChartProps> = ({
  allRows,
  employees,
  assignedUnit = null,
  onOpenWorksheet,
}) => {
  const initialSelection: PetaUnitSelection = useMemo(() => {
    if (!assignedUnit) return 'DINKES_INDUK';
    const lower = assignedUnit.toLowerCase();
    if (lower.includes('labkesda')) return 'UPTD_LABKESDA';
    if (lower.includes('puskesmas')) return assignedUnit;
    return 'DINKES_INDUK';
  }, [assignedUnit]);

  const [selectedUnit, setSelectedUnit] = useState<PetaUnitSelection>(initialSelection);
  const [zoom, setZoom] = useState<number>(0.9);

  const unitRows = useMemo(
    () => filterRowsForPetaUnit(allRows, selectedUnit),
    [allRows, selectedUnit]
  );
  const unitEmployees = useMemo(
    () => filterEmployeesForPetaUnit(employees, selectedUnit),
    [employees, selectedUnit]
  );

  const kekuatan = useMemo(
    () => computeKekuatanPegawaiSummary(unitEmployees, unitRows),
    [unitEmployees, unitRows]
  );

  const kelasRecap = useMemo(() => computeKelasJabatanRecap(unitRows), [unitRows]);

  const dinkesTree = useMemo(
    () => (selectedUnit === 'DINKES_INDUK' ? buildDinkesIndukTree(allRows) : null),
    [allRows, selectedUnit]
  );

  const uptdTree = useMemo(
    () => (selectedUnit !== 'DINKES_INDUK' ? buildUptdTree(allRows, selectedUnit) : null),
    [allRows, selectedUnit]
  );

  const handlePrintLandscape = () => {
    document.body.classList.add('peta-printing');
    const cleanup = () => {
      document.body.classList.remove('peta-printing');
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  const clampZoom = (v: number) => Math.max(0.5, Math.min(1.4, Math.round(v * 10) / 10));

  return (
    <div className="space-y-4">
      {/* Contextual Toolbar */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Building2 className="w-4 h-4 text-teal-700" />
            <span>Pilih Unit Bagan:</span>
          </div>
          {assignedUnit ? (
            <span className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold">
              {getPetaUnitLabel(selectedUnit)}
            </span>
          ) : (
            <select
              aria-label="Pilih unit bagan peta jabatan"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-900 max-w-[320px]"
            >
              <option value="DINKES_INDUK">Dinas Kesehatan &amp; P2KB Induk</option>
              <option value="UPTD_LABKESDA">UPTD Labkesda Kabupaten Kupang</option>
              <optgroup label="26 UPTD Puskesmas">
                {PUSKESMAS_UNITS.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </optgroup>
            </select>
          )}
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500">
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
            Klik kotak/baris jabatan untuk membuka Lembar Kerja 17 Butir
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center border border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.1))}
              aria-label="Perkecil bagan"
              className="px-2 py-1.5 text-slate-700 hover:bg-slate-200/70"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 py-1 text-xs font-mono font-semibold text-slate-800 tabular-nums border-x border-slate-200 bg-white">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.1))}
              aria-label="Perbesar bagan"
              className="px-2 py-1.5 text-slate-700 hover:bg-slate-200/70"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(0.9)}
              aria-label="Reset zoom bagan"
              title="Reset zoom"
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-200/70 border-l border-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={handlePrintLandscape}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Bagan PDF (Landscape)
          </button>
        </div>
      </section>

      {/* Printable Official Lampiran II Canvas */}
      <section className="peta-print-root bg-white border border-slate-200 rounded-xl p-4 md:p-5 overflow-x-auto">
        {/* Official Header */}
        <div className="border-b-2 border-teal-900 pb-3 mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
              LAMPIRAN II KEPUTUSAN BUPATI KUPANG · NOMOR: 652/KEP/HK/2025
            </p>
            <h2 className="text-sm md:text-base font-extrabold text-slate-900 mt-0.5 leading-tight">
              PETA JABATAN {getPetaUnitLabel(selectedUnit)}
            </h2>
          </div>
          <div className="text-right text-[10px] text-slate-600 font-mono tabular-nums">
            <p>
              Formasi: <strong>{unitRows.length}</strong> jabatan
            </p>
            <p>
              B: <strong className="text-teal-800">{kelasRecap.totalB}</strong> · K:{' '}
              <strong>{kelasRecap.totalK}</strong> · S:{' '}
              <strong className={selisihBadgeClass(kelasRecap.totalS)}>
                {kelasRecap.totalS > 0 ? `+${kelasRecap.totalS}` : kelasRecap.totalS}
              </strong>
            </p>
          </div>
        </div>

        {/* Main 3-Column Lampiran II Layout */}
        <div
          className="peta-zoom-canvas origin-top-left transition-transform duration-150"
          style={{
            transform: `scale(${zoom})`,
            width: `${Math.round(100 / Math.min(1, zoom))}%`,
          }}
        >
          <div className="grid grid-cols-1 xl:grid-cols-[190px_1fr_205px] gap-4 items-start">
            {/* LEFT PANEL: KEKUATAN PEGAWAI */}
            <aside className="bg-slate-50 border border-slate-300 rounded-lg overflow-hidden text-[10px]">
              <div className="px-2.5 py-2 bg-slate-800 text-white font-bold uppercase tracking-wide text-[10px]">
                Kekuatan Pegawai
              </div>
              <div className="p-2.5 space-y-2.5">
                <div>
                  <p className="font-bold text-slate-700 border-b border-slate-200 pb-0.5 mb-1 flex justify-between">
                    <span>PNS (IV/e–I/a)</span>
                    <span className="font-mono tabular-nums text-teal-800">{kekuatan.pnsTotal}</span>
                  </p>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono tabular-nums">
                    {kekuatan.pnsRows.map((r) => (
                      <div key={r.label} className="flex justify-between text-slate-700">
                        <span className="text-slate-500">{r.label}</span>
                        <span className={r.count > 0 ? 'font-bold text-slate-900' : 'text-slate-400'}>
                          {r.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-700 border-b border-slate-200 pb-0.5 mb-1 flex justify-between">
                    <span>PPPK (X–III)</span>
                    <span className="font-mono tabular-nums text-teal-800">{kekuatan.pppkTotal}</span>
                  </p>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono tabular-nums">
                    {kekuatan.pppkRows.map((r) => (
                      <div key={r.label} className="flex justify-between text-slate-700">
                        <span className="text-slate-500">Gol. {r.label}</span>
                        <span className={r.count > 0 ? 'font-bold text-slate-900' : 'text-slate-400'}>
                          {r.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {kekuatan.nonAsnTotal > 0 && (
                  <div className="flex justify-between font-semibold text-slate-700 border-t border-slate-200 pt-1.5">
                    <span>Non-ASN / Kontrak</span>
                    <span className="font-mono tabular-nums">{kekuatan.nonAsnTotal}</span>
                  </div>
                )}

                <div>
                  <p className="font-bold text-slate-700 border-b border-slate-200 pb-0.5 mb-1">
                    Jenis Jabatan
                  </p>
                  <div className="space-y-0.5">
                    {kekuatan.jenisJabatan.map((j) => (
                      <div key={j.label} className="flex justify-between text-slate-700">
                        <span>{j.label}</span>
                        <span className="font-mono font-bold tabular-nums">{j.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-300 flex justify-between font-bold text-teal-900">
                  <span>TOTAL PEGAWAI</span>
                  <span className="font-mono tabular-nums">{kekuatan.totalPegawai}</span>
                </div>
              </div>
            </aside>

            {/* CENTER PANEL: HIERARCHICAL ORG TREE */}
            <div className="min-w-0">
              {selectedUnit === 'DINKES_INDUK' && dinkesTree && (
                <div className="flex flex-col items-center">
                  {/* Level 1: Kepala Dinas */}
                  <StructuralNodeBox
                    node={dinkesTree.kepalaDinas}
                    primary
                    onClick={() => onOpenWorksheet(buildRowFromNode(dinkesTree.kepalaDinas))}
                  />
                  {/* Connector down */}
                  <div className="w-px h-6 bg-slate-400" />

                  {/* Level 2: Sekretaris + JF Kadinkes */}
                  <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 items-start relative">
                    <div className="space-y-2">
                      <JobGroupTableCard
                        group={dinkesTree.jfKadinkes}
                        onOpenWorksheet={onOpenWorksheet}
                      />
                    </div>
                    <div className="flex flex-col items-center">
                      <StructuralNodeBox
                        node={dinkesTree.sekretaris}
                        primary
                        onClick={() => onOpenWorksheet(buildRowFromNode(dinkesTree.sekretaris))}
                      />
                      <div className="w-px h-4 bg-slate-400" />
                      <div className="w-[82%] h-px bg-slate-400 hidden md:block" />
                      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-3">
                        {dinkesTree.sekretariatGroups.map((grp) => (
                          <div key={grp.id} className="flex flex-col items-stretch">
                            <JobGroupTableCard group={grp} onOpenWorksheet={onOpenWorksheet} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Connector to 5 Bidang */}
                  <div className="w-px h-5 bg-slate-400 mt-1" />
                  <div className="w-[88%] h-px bg-slate-400 hidden xl:block" />
                  <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 mt-3">
                    {dinkesTree.bidangGroups.map((grp) => (
                      <JobGroupTableCard
                        key={grp.id}
                        group={grp}
                        onOpenWorksheet={onOpenWorksheet}
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedUnit !== 'DINKES_INDUK' && uptdTree && (
                <div className="flex flex-col items-center">
                  {/* Level 1: Kepala Dinas */}
                  <StructuralNodeBox
                    node={uptdTree.kepalaDinas}
                    primary
                    onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kepalaDinas))}
                  />
                  <div className="w-px h-5 bg-slate-400" />

                  {/* Level 2: Kepala UPTD Labkesda / Puskesmas */}
                  <StructuralNodeBox
                    node={uptdTree.kepalaUptd}
                    primary
                    onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kepalaUptd))}
                  />

                  <div className="w-px h-5 bg-slate-400" />

                  {/* Branch for Labkesda vs Puskesmas (Fatumonas pattern) */}
                  {selectedUnit === 'UPTD_LABKESDA' ? (
                    <>
                      <StructuralNodeBox
                        node={uptdTree.kasubagTu}
                        onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kasubagTu))}
                      />
                      <div className="w-px h-5 bg-slate-400" />
                      <div className="w-[60%] h-px bg-slate-400 hidden md:block" />
                      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 max-w-[900px]">
                        <JobGroupTableCard
                          group={uptdTree.fungsionalGroup}
                          onOpenWorksheet={onOpenWorksheet}
                        />
                        <JobGroupTableCard
                          group={uptdTree.pelaksanaGroup}
                          onOpenWorksheet={onOpenWorksheet}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="w-full grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-4 items-start mt-1 max-w-[980px]">
                      {/* Main Branch: Kelompok Jabatan Fungsional */}
                      <div className="flex flex-col items-stretch">
                        <JobGroupTableCard
                          group={uptdTree.fungsionalGroup}
                          onOpenWorksheet={onOpenWorksheet}
                        />
                      </div>
                      {/* Right Branch: Kasubag TU + Jabatan Pelaksana */}
                      <div className="flex flex-col items-center gap-2.5">
                        <StructuralNodeBox
                          node={uptdTree.kasubagTu}
                          onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kasubagTu))}
                        />
                        <div className="w-px h-4 bg-slate-400" />
                        <div className="w-full">
                          <JobGroupTableCard
                            group={uptdTree.pelaksanaGroup}
                            onOpenWorksheet={onOpenWorksheet}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT PANEL: REKAPITULASI KELAS JABATAN */}
            <aside className="bg-slate-50 border border-slate-300 rounded-lg overflow-hidden text-[10px]">
              <div className="px-2.5 py-2 bg-teal-900 text-white font-bold uppercase tracking-wide text-[10px]">
                Rekapitulasi Kelas Jabatan
              </div>
              <table className="w-full text-left border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="bg-white border-b border-slate-200 text-slate-600 font-sans">
                    <th className="py-1.5 px-2 font-semibold">Kelas</th>
                    <th className="py-1.5 px-1.5 font-semibold text-center">B</th>
                    <th className="py-1.5 px-1.5 font-semibold text-center">K</th>
                    <th className="py-1.5 px-2 font-semibold text-center">S</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 bg-white">
                  {kelasRecap.rows.map((r) => (
                    <tr key={r.kelas} className={r.k > 0 || r.b > 0 ? '' : 'text-slate-400'}>
                      <td className="py-1.5 px-2 font-sans font-semibold text-slate-800">
                        {r.label}
                      </td>
                      <td className="py-1.5 px-1.5 text-center text-teal-800 font-semibold">
                        {r.b}
                      </td>
                      <td className="py-1.5 px-1.5 text-center font-semibold text-slate-900">
                        {r.k}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-center ${
                          r.k === 0 && r.b === 0 ? 'text-slate-400' : selisihBadgeClass(r.s)
                        }`}
                      >
                        {r.s > 0 ? `+${r.s}` : r.s}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-teal-50 border-t-2 border-teal-800 font-bold text-slate-900">
                    <td className="py-2 px-2 font-sans uppercase text-[10px]">Total</td>
                    <td className="py-2 px-1.5 text-center text-teal-900">{kelasRecap.totalB}</td>
                    <td className="py-2 px-1.5 text-center">{kelasRecap.totalK}</td>
                    <td className={`py-2 px-2 text-center ${selisihBadgeClass(kelasRecap.totalS)}`}>
                      {kelasRecap.totalS > 0 ? `+${kelasRecap.totalS}` : kelasRecap.totalS}
                    </td>
                  </tr>
                </tfoot>
              </table>
              <p className="px-2.5 py-2 text-[9px] text-slate-500 leading-snug border-t border-slate-200 bg-slate-50">
                Terhitung ulang otomatis saat nilai KL atau ABK (K) berubah di tabel maupun impor Excel.
              </p>
            </aside>
          </div>

          {/* Official Signature Block */}
          <div className="mt-8 pt-4 border-t border-slate-200 flex justify-end">
            <div className="text-center min-w-[220px] text-[11px] text-slate-800">
              <p className="font-bold uppercase tracking-wide">Bupati Kupang,</p>
              <div className="h-14" />
              <p className="font-extrabold uppercase underline decoration-1 underline-offset-4">
                Yosef Lede
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

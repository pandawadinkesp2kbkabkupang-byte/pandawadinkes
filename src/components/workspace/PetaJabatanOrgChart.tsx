import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Download,
  FileSpreadsheet,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { Employee } from '../../types';
import { PUSKESMAS_UNITS, ALL_ABK_UNIT_OPTIONS } from '../../data/units';
import { OfficialKopSurat } from '../common/OfficialKopSurat';
import { exportPetaJabatanPdf } from '../../utils/petaPdfExport';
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
  KekuatanPegawaiSummary,
  KelasJabatanRecap,
  OrgGroupCard,
  OrgNodeCard,
  PetaUnitSelection,
} from '../../utils/petaJabatanTree';

interface PetaJabatanOrgChartProps {
  allRows: ComputedAbkRow[];
  employees: Employee[];
  assignedUnit?: string | null;
  readOnly?: boolean;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
  onEditRow?: (row: ComputedAbkRow) => void;
  onToast?: (msg: string) => void;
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

function selisihTextClass(selisih: number): string {
  if (selisih < 0) return 'text-red-700 font-bold';
  if (selisih > 0) return 'text-teal-700 font-bold';
  return 'text-slate-600 font-semibold';
}

type TableVariant = 'teal' | 'sky' | 'amber' | 'slate';

const TABLE_HEADER_STYLES: Record<TableVariant, string> = {
  teal: 'bg-teal-800 text-white border-teal-900',
  sky: 'bg-sky-800 text-white border-sky-900',
  amber: 'bg-amber-600 text-white border-amber-700',
  slate: 'bg-slate-700 text-white border-slate-800',
};

/** Top-level regional leadership box with refined government slate styling */
const ExecutiveBox: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div className="w-[245px] px-3.5 py-2 text-center bg-slate-800 text-white border border-slate-900 rounded-lg shadow-xs">
    {subtitle && (
      <p className="text-[9px] uppercase tracking-wider text-amber-300 font-semibold leading-tight">
        {subtitle}
      </p>
    )}
    <p className="text-[11px] font-bold uppercase tracking-wide leading-tight">{title}</p>
  </div>
);

/** Rich teal/white node card with signature amber KL badge, quick Edit button & B/K/S strip */
const StructuralNodeBox: React.FC<{
  node: OrgNodeCard;
  primary?: boolean;
  widthClass?: string;
  onClick: () => void;
  onEdit?: () => void;
}> = ({ node, primary = false, widthClass = 'w-full max-w-[245px]', onClick, onEdit }) => (
  <div
    role="button"
    tabIndex={0}
    onClick={onClick}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    }}
    title={`Klik untuk membuka Lembar Kerja 17 Butir: ${node.title}`}
    className={`${widthClass} text-left rounded-lg border transition-colors cursor-pointer overflow-hidden px-3 py-2 ${
      primary
        ? 'bg-teal-900 text-white border-teal-950 hover:bg-teal-800 shadow-sm'
        : 'bg-white text-slate-900 border-teal-700/70 hover:border-teal-800 hover:bg-teal-50/60'
    }`}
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
          className={`text-[10.5px] font-bold uppercase leading-tight mt-0.5 ${
            primary ? 'text-white' : 'text-slate-900'
          }`}
        >
          {node.title}
        </p>
      </div>
      <div className="shrink-0 flex items-center gap-1">
        <span
          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums border ${
            primary
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-teal-50 text-teal-900 border-teal-300'
          }`}
        >
          KL {node.kelasJabatan}
        </span>
        {onEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            aria-label={`Edit formasi ${node.title}`}
            title={`Edit cepat: ${node.title} (Nama / Unit / KL / ABK / Hapus)`}
            className={`no-print p-1 rounded border transition-colors ${
              primary
                ? 'bg-white/10 text-teal-50 border-white/25 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-300'
                : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-teal-700 hover:text-white hover:border-teal-800'
            }`}
          >
            <Pencil className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    </div>
    <div
      className={`mt-1.5 pt-1 border-t flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums ${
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
            : selisihTextClass(node.selisih)
        }
      >
        S: {node.selisih > 0 ? `+${node.selisih}` : node.selisih}
      </span>
    </div>
  </div>
);

/** Rich colored Lampiran II formation table: optional No | NAMA JABATAN | KL | B | K | S + Edit + Subtotal */
const ColoredFormationTable: React.FC<{
  title: string;
  subtitle?: string;
  rows: ComputedAbkRow[];
  variant: TableVariant;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
  onEditRow?: (row: ComputedAbkRow) => void;
  showEmpty?: boolean;
  numberOffset?: number;
}> = ({
  title,
  subtitle,
  rows,
  variant,
  onOpenWorksheet,
  onEditRow,
  showEmpty = true,
  numberOffset,
}) => {
  if (rows.length === 0 && !showEmpty) return null;
  const hasNo = typeof numberOffset === 'number';
  const sumB = rows.reduce((s, r) => s + r.eksistingAktif, 0);
  const sumK = rows.reduce((s, r) => s + r.standarAbk, 0);
  const sumS = rows.reduce((s, r) => s + r.selisih, 0);
  const totalCols = 5 + (hasNo ? 1 : 0) + (onEditRow ? 1 : 0);

  return (
    <div className="w-full bg-white border border-slate-300 rounded-lg overflow-hidden shadow-2xs">
      <div className={`px-2.5 py-1.5 border-b ${TABLE_HEADER_STYLES[variant]}`}>
        <p className="text-[10px] font-bold uppercase tracking-wide leading-tight">{title}</p>
        {subtitle && <p className="text-[9px] opacity-90 leading-tight mt-0.5">{subtitle}</p>}
      </div>
      <table className="w-full text-left border-collapse text-[9.5px]">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
            {hasNo && <th className="py-1.5 px-1 font-semibold text-center w-7">No</th>}
            <th className="py-1.5 px-2 font-semibold">Nama Jabatan</th>
            <th className="py-1.5 px-1 font-semibold text-center w-7">KL</th>
            <th className="py-1.5 px-1 font-semibold text-center w-7">B</th>
            <th className="py-1.5 px-1 font-semibold text-center w-7">K</th>
            <th className="py-1.5 px-1.5 font-semibold text-center w-8">S</th>
            {onEditRow && (
              <th className="no-print py-1.5 px-1 font-semibold text-center w-6" aria-label="Edit" />
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length > 0 ? (
            rows.map((row, idx) => (
              <tr
                key={row.id}
                onClick={() => onOpenWorksheet(row)}
                title="Klik untuk membuka Lembar Kerja Digital Anjab-ABK (17 Butir)"
                className={`cursor-pointer transition-colors hover:bg-teal-50/80 ${
                  idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                }`}
              >
                {hasNo && (
                  <td className="py-1 px-1 text-center font-mono tabular-nums text-slate-500">
                    {numberOffset + idx}
                  </td>
                )}
                <td className="py-1 px-2 text-slate-800 leading-snug font-medium">
                  {row.jabatan}
                </td>
                <td className="py-1 px-1 text-center font-mono tabular-nums font-bold text-slate-700">
                  {row.kelasJabatan}
                </td>
                <td className="py-1 px-1 text-center font-mono tabular-nums font-semibold text-teal-800">
                  {row.eksistingAktif}
                </td>
                <td className="py-1 px-1 text-center font-mono tabular-nums font-semibold text-slate-900">
                  {row.standarAbk}
                </td>
                <td
                  className={`py-1 px-1.5 text-center font-mono tabular-nums ${selisihTextClass(
                    row.selisih
                  )}`}
                >
                  {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                </td>
                {onEditRow && (
                  <td className="no-print py-0.5 px-1 text-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditRow(row);
                      }}
                      aria-label={`Edit formasi ${row.jabatan}`}
                      title="Edit cepat Nama Jabatan / Unit / KL / ABK / Hapus"
                      className="p-1 rounded text-slate-400 hover:text-teal-900 hover:bg-teal-100 transition-colors"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={totalCols} className="py-2.5 px-2 text-center text-slate-400 italic">
                Belum ada data formasi
              </td>
            </tr>
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="bg-slate-100/80 border-t border-slate-200 font-mono text-[9.5px] font-bold text-slate-800 tabular-nums">
              {hasNo && <td className="py-1 px-1" />}
              <td className="py-1 px-2 font-sans uppercase text-[9px] text-slate-600">
                Subtotal ({rows.length})
              </td>
              <td className="py-1 px-1 text-center text-slate-400">-</td>
              <td className="py-1 px-1 text-center text-teal-800">{sumB}</td>
              <td className="py-1 px-1 text-center">{sumK}</td>
              <td className={`py-1 px-1.5 text-center ${selisihTextClass(sumS)}`}>
                {sumS > 0 ? `+${sumS}` : sumS}
              </td>
              {onEditRow && <td className="no-print" />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
};

/** Colored Kelas Jabatan Recap Card matching previous teal/amber design */
const ColoredKelasRecapTable: React.FC<{
  title: string;
  recap: KelasJabatanRecap;
  className?: string;
  accent?: 'teal' | 'sky';
}> = ({ title, recap, className = 'w-[215px]', accent = 'teal' }) => (
  <div className={`${className} bg-white border border-slate-300 rounded-lg overflow-hidden text-[10px] shadow-2xs`}>
    <div
      className={`px-2.5 py-1.5 text-white font-bold uppercase tracking-wide text-[9.5px] ${
        accent === 'sky' ? 'bg-sky-900' : 'bg-teal-900'
      }`}
    >
      {title}
    </div>
    <table className="w-full text-left border-collapse font-mono tabular-nums">
      <thead>
        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-sans">
          <th className="py-1 px-2 font-semibold">Kelas</th>
          <th className="py-1 px-1.5 font-semibold text-center w-9">B</th>
          <th className="py-1 px-1.5 font-semibold text-center w-9">K</th>
          <th className="py-1 px-2 font-semibold text-center w-10">S</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {recap.rows.map((r, idx) => (
          <tr key={r.kelas} className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
            <td className="py-1 px-2 font-sans font-semibold text-slate-800">{r.label}</td>
            <td className="py-1 px-1.5 text-center text-teal-800 font-semibold">{r.b}</td>
            <td className="py-1 px-1.5 text-center font-semibold text-slate-900">{r.k}</td>
            <td className={`py-1 px-2 text-center ${selisihTextClass(r.s)}`}>
              {r.s > 0 ? `+${r.s}` : r.s}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="bg-amber-50 border-t-2 border-teal-800 font-bold text-slate-900">
          <td className="py-1.5 px-2 font-sans uppercase text-[9.5px]">Jumlah</td>
          <td className="py-1.5 px-1.5 text-center text-teal-900">{recap.totalB}</td>
          <td className="py-1.5 px-1.5 text-center">{recap.totalK}</td>
          <td className={`py-1.5 px-2 text-center ${selisihTextClass(recap.totalS)}`}>
            {recap.totalS > 0 ? `+${recap.totalS}` : recap.totalS}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>
);

/** Stacked column: Kepala Bidang (teal) -> Kelompok JF (teal/sky) -> Jabatan Pelaksana (amber) */
const BidangStackedColumn: React.FC<{
  group: OrgGroupCard;
  jfVariant: TableVariant;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
  onEditRow?: (row: ComputedAbkRow) => void;
}> = ({ group, jfVariant, onOpenWorksheet, onEditRow }) => {
  const jfRows = group.fungsionalRows ?? group.rows;
  const jpRows = group.pelaksanaRows ?? [];

  return (
    <div className="flex flex-col items-center min-w-0">
      {group.headNode && (
        <>
          <StructuralNodeBox
            node={group.headNode}
            primary
            widthClass="w-full"
            onClick={() => onOpenWorksheet(buildRowFromNode(group.headNode!))}
            onEdit={onEditRow ? () => onEditRow(buildRowFromNode(group.headNode!)) : undefined}
          />
          <div className="w-px h-3.5 bg-teal-700/60" />
        </>
      )}
      <ColoredFormationTable
        title="Kelompok Jabatan Fungsional"
        rows={jfRows}
        variant={jfVariant}
        onOpenWorksheet={onOpenWorksheet}
        onEditRow={onEditRow}
        showEmpty={jpRows.length === 0}
      />
      {jpRows.length > 0 && (
        <>
          <div className="w-px h-3 bg-teal-700/60" />
          <ColoredFormationTable
            title="Jabatan Pelaksana"
            rows={jpRows}
            variant="amber"
            onOpenWorksheet={onOpenWorksheet}
            onEditRow={onEditRow}
          />
        </>
      )}
    </div>
  );
};

/** Top-left Kekuatan Pegawai card (Model 1) */
const KekuatanPegawaiCard: React.FC<{ kekuatan: KekuatanPegawaiSummary; className?: string }> = ({
  kekuatan,
  className = 'w-full',
}) => (
  <aside
    className={`${className} bg-slate-50 border border-slate-300 rounded-lg overflow-hidden text-[9.5px] shadow-2xs`}
  >
    <div className="px-2.5 py-1.5 bg-slate-800 text-white font-bold uppercase tracking-wide text-[9.5px]">
      Kekuatan Pegawai
    </div>
    <div className="p-2.5 space-y-2">
      <div>
        <p className="font-bold text-slate-800 border-b border-slate-200 pb-0.5 mb-1 flex justify-between">
          <span>PNS (IV/e–I/a)</span>
          <span className="font-mono tabular-nums text-teal-800">{kekuatan.pnsTotal}</span>
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono tabular-nums">
          {kekuatan.pnsRows.map((r) => (
            <div key={r.label} className="flex justify-between">
              <span className="text-slate-500">{r.label}</span>
              <span className={r.count > 0 ? 'font-bold text-slate-900' : 'text-slate-400'}>
                {r.count}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="font-bold text-slate-800 border-b border-slate-200 pb-0.5 mb-1 flex justify-between">
          <span>PPPK (X–III)</span>
          <span className="font-mono tabular-nums text-teal-800">{kekuatan.pppkTotal}</span>
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono tabular-nums">
          {kekuatan.pppkRows.map((r) => (
            <div key={r.label} className="flex justify-between">
              <span className="text-slate-500">Gol. {r.label}</span>
              <span className={r.count > 0 ? 'font-bold text-slate-900' : 'text-slate-400'}>
                {r.count}
              </span>
            </div>
          ))}
        </div>
      </div>
      {kekuatan.nonAsnTotal > 0 && (
        <div className="flex justify-between font-semibold border-t border-slate-200 pt-1">
          <span>Non-ASN</span>
          <span className="font-mono tabular-nums">{kekuatan.nonAsnTotal}</span>
        </div>
      )}
      <div>
        <p className="font-bold text-slate-800 border-b border-slate-200 pb-0.5 mb-1">
          Jenis Jabatan
        </p>
        {kekuatan.jenisJabatan.map((j) => (
          <div key={j.label} className="flex justify-between text-slate-700">
            <span>{j.label}</span>
            <span className="font-mono font-bold tabular-nums">{j.count}</span>
          </div>
        ))}
      </div>
      <div className="pt-1.5 border-t border-slate-300 flex justify-between font-bold text-teal-900">
        <span>TOTAL PEGAWAI</span>
        <span className="font-mono tabular-nums">{kekuatan.totalPegawai}</span>
      </div>
    </div>
  </aside>
);

type BebanKerjaScope = 'DINKES' | 'LABKESDA' | 'PUSKESMAS';

const BEBAN_KERJA_ITEMS: Record<BebanKerjaScope, string[]> = {
  DINKES: [
    'Pelayanan kesehatan primer & rujukan',
    'Pengendalian penyakit & surveilans epidemiologi',
    'Kesehatan masyarakat, gizi & pencegahan stunting',
    'Kefarmasian, alat kesehatan & SDMK',
    'Pengendalian penduduk, penyuluhan & program KB/ketahanan keluarga',
    'Pembinaan & akreditasi 26 Puskesmas serta UPTD Labkesda',
  ],
  LABKESDA: [
    'Pemeriksaan laboratorium klinik & mikrobiologi',
    'Pengujian kualitas air, makanan & lingkungan',
    'Pemeliharaan kalibrasi & mutu laboratorium daerah',
  ],
  PUSKESMAS: [
    'Upaya Kesehatan Masyarakat (UKM) esensial & pengembangan',
    'Upaya Kesehatan Perseorangan (UKP) tingkat pertama',
    'Pelayanan KIA, KB, imunisasi, gizi & sanitasi lingkungan',
    'Kefarmasian, laboratorium sederhana & pencatatan pelaporan',
  ],
};

/** Top-right Beban Kerja summary card (Model 1, health-sector duties only) */
const BebanKerjaCard: React.FC<{ scope: BebanKerjaScope; className?: string }> = ({
  scope,
  className = 'w-full',
}) => (
  <aside
    className={`${className} bg-white border border-slate-300 rounded-lg overflow-hidden text-[9.5px] shadow-2xs`}
  >
    <div className="px-2.5 py-1.5 bg-sky-900 text-white font-bold uppercase tracking-wide text-[9.5px]">
      Beban Kerja
    </div>
    <ul className="p-2.5 space-y-1.5 text-slate-700 leading-snug">
      {BEBAN_KERJA_ITEMS[scope].map((item, idx) => (
        <li key={item} className="flex items-start gap-1.5">
          <span className="font-mono font-bold text-teal-800 shrink-0">{idx + 1}.</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  </aside>
);

/** Bottom-left Legend card ("Catatan:") */
const OfficialLegendFooter: React.FC = () => (
  <div className="text-[9.5px] text-slate-700 leading-snug bg-slate-50 border border-slate-200 rounded-lg p-3 max-w-[440px]">
    <p className="font-bold text-slate-900 mb-1">Catatan:</p>
    <table className="border-collapse">
      <tbody>
        <tr>
          <td className="pr-1.5 font-mono font-bold text-teal-800">KL</td>
          <td className="pr-1.5">=</td>
          <td>Kelas Jabatan</td>
        </tr>
        <tr>
          <td className="pr-1.5 font-mono font-bold text-teal-800">B</td>
          <td className="pr-1.5">=</td>
          <td>Jumlah Pegawai Yang Ada</td>
        </tr>
        <tr>
          <td className="pr-1.5 font-mono font-bold text-teal-800">K</td>
          <td className="pr-1.5">=</td>
          <td>Jumlah kebutuhan sesuai hasil Analisis Jabatan (Anjab)</td>
        </tr>
        <tr>
          <td className="pr-1.5 font-mono font-bold text-teal-800">S</td>
          <td className="pr-1.5">=</td>
          <td>Selisih jumlah antara jumlah pegawai yang ada dengan jumlah kebutuhan sesuai anjab (B-K)</td>
        </tr>
      </tbody>
    </table>
  </div>
);

/** Bottom-right official signature block (NO personal name) */
const OfficialSignatureFooter: React.FC = () => (
  <div className="flex flex-col items-center justify-center text-center text-[11px] text-slate-900 min-w-[210px]">
    <p className="font-bold uppercase tracking-wide">BUPATI KUPANG</p>
    <div className="h-14" />
    <div className="w-44 border-b border-dotted border-slate-400" />
  </div>
);

export const PetaJabatanOrgChart: React.FC<PetaJabatanOrgChartProps> = ({
  allRows,
  employees,
  assignedUnit = null,
  readOnly = false,
  onOpenWorksheet,
  onEditRow,
  onToast,
}) => {
  const editHandler = !readOnly && onEditRow ? onEditRow : undefined;
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const initialSelection: PetaUnitSelection = useMemo(() => {
    if (!assignedUnit) return 'DINKES_INDUK';
    const lower = assignedUnit.toLowerCase();
    if (lower.includes('labkesda')) return 'UPTD_LABKESDA';
    if (lower.includes('puskesmas')) return assignedUnit;
    return 'DINKES_INDUK';
  }, [assignedUnit]);

  const [selectedUnit, setSelectedUnit] = useState<PetaUnitSelection>(initialSelection);
  const [zoom, setZoom] = useState<number>(0.85);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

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

  const dinkesTree = useMemo(
    () =>
      selectedUnit === 'DINKES_INDUK'
        ? buildDinkesIndukTree(allRows, { includeOfficialBaseline: true })
        : null,
    [allRows, selectedUnit]
  );

  const uptdTree = useMemo(
    () =>
      selectedUnit !== 'DINKES_INDUK'
        ? buildUptdTree(allRows, selectedUnit, { includeOfficialBaseline: true })
        : null,
    [allRows, selectedUnit]
  );

  const standaloneRecap = useMemo(() => {
    if (selectedUnit === 'DINKES_INDUK' || !uptdTree) return null;
    if (selectedUnit === 'UPTD_LABKESDA') {
      const merged = [
        ...uptdTree.fungsionalGroup.rows,
        ...uptdTree.pelaksanaGroup.rows,
      ];
      return computeKelasJabatanRecap(merged, { minKelas: 5, maxKelas: 9 });
    }
    const pkmAllRows: ComputedAbkRow[] = [
      ...(uptdTree.kepalaUptd.row ? [uptdTree.kepalaUptd.row] : [buildRowFromNode(uptdTree.kepalaUptd)]),
      ...(uptdTree.kasubagTu.row ? [uptdTree.kasubagTu.row] : [buildRowFromNode(uptdTree.kasubagTu)]),
      ...(uptdTree.fungsionalMadyaGroup?.rows ?? []),
      ...uptdTree.fungsionalGroup.rows,
      ...uptdTree.pelaksanaGroup.rows,
    ];
    return computeKelasJabatanRecap(pkmAllRows, {
      minKelas: 5,
      maxKelas: 12,
      hideEmptyAboveKelas: 9,
    });
  }, [selectedUnit, uptdTree]);

  const handlePrintLandscape = () => {
    const styleId = 'pandawa-peta-print-page';
    let pageStyle = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!pageStyle) {
      pageStyle = document.createElement('style');
      pageStyle.id = styleId;
      document.head.appendChild(pageStyle);
    }
    pageStyle.textContent = '@media print { @page { size: A4 landscape; margin: 6mm; } }';
    document.body.classList.add('peta-printing');

    const cleanup = () => {
      document.body.classList.remove('peta-printing');
      pageStyle?.remove();
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    // Panggil sinkron agar transient user activation tidak hilang di browser/iframe
    window.print();
    window.setTimeout(cleanup, 3000);
  };

  const handleDownloadPdf = async () => {
    if (!canvasRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const unitLabel = getPetaUnitLabel(selectedUnit);
      const filename = await exportPetaJabatanPdf(canvasRef.current, unitLabel);
      onToast?.(`Bagan PDF Landscape "${filename}" berhasil dibuat dan diunduh.`);
    } catch {
      onToast?.('Gagal membuat berkas PDF langsung; membuka dialog cetak browser...');
      handlePrintLandscape();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const clampZoom = (v: number) => Math.max(0.5, Math.min(1.4, Math.round(v * 10) / 10));

  const sekPep = dinkesTree?.sekretariatGroups[0];
  const sekKeu = dinkesTree?.sekretariatGroups[1];
  const sekUmpeg = dinkesTree?.sekretariatGroups[2];

  const bidangVariants: TableVariant[] = ['teal', 'sky', 'teal', 'slate', 'sky'];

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
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-900 max-w-[350px]"
            >
              <option value="DINKES_INDUK">
                Dinas Kesehatan, P2KB Induk (+ UPTD Labkesda)
              </option>
              <option value="UPTD_LABKESDA">UPTD Labkesda Kabupaten Kupang (Terpisah)</option>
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
            Seluruh jabatan &amp; KL lengkap · Klik untuk membuka Lembar Kerja 17 Butir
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
              onClick={() => setZoom(0.85)}
              aria-label="Reset zoom bagan"
              title="Reset zoom"
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-200/70 border-l border-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {isExportingPdf ? 'Menyiapkan PDF...' : 'Cetak Bagan PDF (Landscape)'}
          </button>
          <button
            type="button"
            onClick={handlePrintLandscape}
            title="Buka dialog cetak printer browser dalam orientasi A4 Landscape"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Printer
          </button>
        </div>
      </section>

      {/* Printable Official Lampiran II Canvas */}
      <section className="peta-print-root bg-white border border-slate-200 rounded-xl p-4 md:p-6 overflow-x-auto">
        <div
          ref={canvasRef}
          className="peta-zoom-canvas origin-top-left transition-transform duration-150"
          style={{
            transform: `scale(${zoom})`,
            width: selectedUnit === 'DINKES_INDUK' ? '1380px' : '1280px',
            minWidth: selectedUnit === 'DINKES_INDUK' ? '1300px' : '1240px',
          }}
        >
          {/* ================= DINKES INDUK + EMBEDDED UPTD LABKESDA ================= */}
          {selectedUnit === 'DINKES_INDUK' && dinkesTree && (
            <div className="space-y-4">
              {/* Top Header Row: Title + 3-col combined Model 1 & Model 2 Header */}
              <div className="flex flex-col items-center">
                <OfficialKopSurat size="md" className="w-full mb-3" />
                <div className="text-center mb-3 border-b-2 border-teal-900 pb-2 w-full">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
                    LAMPIRAN II KEPUTUSAN BUPATI KUPANG · NOMOR: 652/KEP/HK/2025
                  </p>
                  <h2 className="text-sm md:text-base font-extrabold uppercase tracking-wide text-slate-900 mt-0.5">
                    PETA JABATAN DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA
                  </h2>
                </div>

                <div className="grid grid-cols-[205px_1fr_415px] gap-4 items-start w-full">
                  {/* Top-Left: Kekuatan Pegawai (Model 1) */}
                  <KekuatanPegawaiCard kekuatan={kekuatan} />

                  {/* Center: Executive Chain Bupati -> Wakil Bupati -> Sekda -> Kepala Dinas (KL 14) */}
                  <div className="flex flex-col items-center pt-1">
                    <ExecutiveBox title="Bupati Kupang" subtitle="Pimpinan Daerah" />
                    <div className="w-px h-3.5 bg-teal-700/70" />
                    <ExecutiveBox title="Wakil Bupati Kupang" subtitle="Pimpinan Daerah" />
                    <div className="w-px h-3.5 bg-teal-700/70" />
                    <ExecutiveBox title="Sekretaris Daerah" subtitle="Pembina ASN" />
                    <div className="w-px h-3.5 bg-teal-700/70" />
                    <StructuralNodeBox
                      node={dinkesTree.kepalaDinas}
                      primary
                      widthClass="w-[245px]"
                      onClick={() => onOpenWorksheet(buildRowFromNode(dinkesTree.kepalaDinas))}
                      onEdit={
                        editHandler
                          ? () => editHandler(buildRowFromNode(dinkesTree.kepalaDinas))
                          : undefined
                      }
                    />
                  </div>

                  {/* Top-Right: Rekapitulasi Kelas Jabatan (Model 2) + Beban Kerja (Model 1) */}
                  <div className="grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2.5 items-start">
                    <div>
                      <ColoredKelasRecapTable
                        title="Rekapitulasi Kelas Jabatan"
                        recap={dinkesTree.dinkesRecap}
                        className="w-full"
                      />
                      <p className="mt-1 px-0.5 text-[9px] leading-tight text-slate-500 text-right">
                        Ref. Lampiran II: B=128, K=198, S=-70.
                      </p>
                    </div>
                    <BebanKerjaCard scope="DINKES" />
                  </div>
                </div>
              </div>

              {/* Level below Kepala Dinas: Left JF Kadinkes + Right Sekretaris & 3 Columns */}
              <div className="relative">
                <div className="flex justify-center">
                  <div className="w-px h-5 bg-teal-700/70" />
                </div>

                <div className="grid grid-cols-[310px_1fr] gap-5 items-start">
                  {/* Left: JF di bawah Kepala Dinas */}
                  <div className="relative flex flex-col items-center pt-4">
                    <div className="absolute top-0 left-1/2 right-[-10px] h-px bg-teal-700/70" />
                    <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                    <ColoredFormationTable
                      title="Kelompok Jabatan Fungsional"
                      subtitle="Di bawah Kepala Dinas"
                      rows={dinkesTree.jfKadinkes.rows}
                      variant="teal"
                      onOpenWorksheet={onOpenWorksheet}
                      onEditRow={editHandler}
                    />
                  </div>

                  {/* Right: Sekretaris (KL 12) -> 3 parallel columns */}
                  <div className="relative flex flex-col items-center pt-4">
                    <div className="absolute top-0 left-[-10px] right-1/2 h-px bg-teal-700/70" />
                    <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />

                    <StructuralNodeBox
                      node={dinkesTree.sekretaris}
                      primary
                      widthClass="w-[250px]"
                      onClick={() => onOpenWorksheet(buildRowFromNode(dinkesTree.sekretaris))}
                      onEdit={
                        editHandler
                          ? () => editHandler(buildRowFromNode(dinkesTree.sekretaris))
                          : undefined
                      }
                    />

                    <div className="w-px h-4 bg-teal-700/70" />

                    <div className="w-full grid grid-cols-3 gap-3 items-start">
                      {[sekPep, sekKeu, sekUmpeg].map((grp, idx) => {
                        if (!grp) return null;
                        const isFirst = idx === 0;
                        const isLast = idx === 2;
                        const jfRows = grp.fungsionalRows ?? [];
                        const jpRows = grp.pelaksanaRows ?? grp.rows;
                        return (
                          <div key={grp.id} className="relative flex flex-col items-center pt-4">
                            <div
                              className={`absolute top-0 h-px bg-teal-700/70 ${
                                isFirst
                                  ? 'left-1/2 right-[-6px]'
                                  : isLast
                                    ? 'left-[-6px] right-1/2'
                                    : 'left-[-6px] right-[-6px]'
                              }`}
                            />
                            <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />

                            {grp.headNode && (
                              <>
                                <StructuralNodeBox
                                  node={grp.headNode}
                                  widthClass="w-full"
                                  onClick={() => onOpenWorksheet(buildRowFromNode(grp.headNode!))}
                                  onEdit={
                                    editHandler
                                      ? () => editHandler(buildRowFromNode(grp.headNode!))
                                      : undefined
                                  }
                                />
                                <div className="w-px h-3.5 bg-teal-700/60" />
                              </>
                            )}

                            {jfRows.length > 0 && (
                              <>
                                <ColoredFormationTable
                                  title="Kelompok Jabatan Fungsional"
                                  subtitle="Sekretariat"
                                  rows={jfRows}
                                  variant="sky"
                                  onOpenWorksheet={onOpenWorksheet}
                                  onEditRow={editHandler}
                                />
                                {jpRows.length > 0 && <div className="w-px h-3 bg-teal-700/60" />}
                              </>
                            )}

                            <ColoredFormationTable
                              title="Jabatan Pelaksana"
                              rows={jpRows}
                              variant="amber"
                              onOpenWorksheet={onOpenWorksheet}
                              onEditRow={editHandler}
                              showEmpty={jfRows.length === 0}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Vertical trunk connecting down to 5 Bidang bus bar */}
              <div className="flex flex-col items-center pt-2">
                <div className="w-px h-6 bg-teal-700/70" />
                <div className="w-full grid grid-cols-5 gap-3 items-start">
                  {dinkesTree.bidangGroups.map((grp, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === dinkesTree.bidangGroups.length - 1;
                    return (
                      <div key={grp.id} className="relative flex flex-col items-stretch pt-4 min-w-0">
                        <div
                          className={`absolute top-0 h-px bg-teal-700/70 ${
                            isFirst
                              ? 'left-1/2 right-[-6px]'
                              : isLast
                                ? 'left-[-6px] right-1/2'
                                : 'left-[-6px] right-[-6px]'
                          }`}
                        />
                        <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                        <BidangStackedColumn
                          group={grp}
                          jfVariant={bidangVariants[idx] ?? 'teal'}
                          onOpenWorksheet={onOpenWorksheet}
                          onEditRow={editHandler}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Embedded UPTD. LABKESDA directly below the 5 Bidang */}
              <div className="pt-6 flex flex-col items-center border-t-2 border-dashed border-slate-300 mt-5">
                <ColoredKelasRecapTable
                  title="UPTD. Labkesda (Kelas 9–5)"
                  recap={dinkesTree.labkesdaRecap}
                  className="w-[235px]"
                  accent="sky"
                />
                <div className="w-px h-4 bg-teal-700/70" />
                <StructuralNodeBox
                  node={dinkesTree.uptdLabkesda.kepalaUptd}
                  primary
                  widthClass="w-[250px]"
                  onClick={() =>
                    onOpenWorksheet(buildRowFromNode(dinkesTree.uptdLabkesda.kepalaUptd))
                  }
                  onEdit={
                    editHandler
                      ? () => editHandler(buildRowFromNode(dinkesTree.uptdLabkesda.kepalaUptd))
                      : undefined
                  }
                />
                <div className="w-px h-3.5 bg-teal-700/70" />
                <StructuralNodeBox
                  node={dinkesTree.uptdLabkesda.kasubagTu}
                  widthClass="w-[250px]"
                  onClick={() =>
                    onOpenWorksheet(buildRowFromNode(dinkesTree.uptdLabkesda.kasubagTu))
                  }
                  onEdit={
                    editHandler
                      ? () => editHandler(buildRowFromNode(dinkesTree.uptdLabkesda.kasubagTu))
                      : undefined
                  }
                />
                <div className="w-px h-4 bg-teal-700/70" />
                <div className="w-full max-w-[820px] grid grid-cols-2 gap-6 items-start">
                  <div className="relative pt-4">
                    <div className="absolute top-0 left-1/2 right-[-12px] h-px bg-teal-700/70" />
                    <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                    <ColoredFormationTable
                      title="Kelompok Jabatan Fungsional"
                      subtitle="UPTD Labkesda"
                      rows={dinkesTree.uptdLabkesda.fungsionalGroup.rows}
                      variant="teal"
                      onOpenWorksheet={onOpenWorksheet}
                      onEditRow={editHandler}
                    />
                  </div>
                  <div className="relative pt-4">
                    <div className="absolute top-0 left-[-12px] right-1/2 h-px bg-teal-700/70" />
                    <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                    <ColoredFormationTable
                      title="Jabatan Pelaksana"
                      subtitle="UPTD Labkesda"
                      rows={dinkesTree.uptdLabkesda.pelaksanaGroup.rows}
                      variant="amber"
                      onOpenWorksheet={onOpenWorksheet}
                      onEditRow={editHandler}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Footer: Left Legend (Model 2) + Right Signature (Bupati Kupang, tanpa nama pribadi) */}
              <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 items-end gap-4">
                <OfficialLegendFooter />
                <div className="justify-self-center md:justify-self-end">
                  <OfficialSignatureFooter />
                </div>
              </div>
            </div>
          )}

          {/* ================= STANDALONE UPTD LABKESDA & 26 PUSKESMAS ================= */}
          {selectedUnit !== 'DINKES_INDUK' && uptdTree && standaloneRecap && (
            <div className="space-y-4">
              <OfficialKopSurat size="md" className="w-full" />
              <div className="text-center border-b-2 border-teal-900 pb-2.5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
                  LAMPIRAN II KEPUTUSAN BUPATI KUPANG · NOMOR: 652/KEP/HK/2025
                </p>
                <h2 className="text-sm md:text-base font-extrabold uppercase text-slate-900 mt-0.5">
                  PETA JABATAN {getPetaUnitLabel(selectedUnit)}
                </h2>
              </div>

              <div className="grid grid-cols-[195px_1fr_395px] gap-4 items-start">
                {/* Left: Kekuatan Pegawai (Model 1) */}
                <KekuatanPegawaiCard kekuatan={kekuatan} />

                {/* Center Tree */}
                <div className="flex flex-col items-center min-w-0">
                  <StructuralNodeBox
                    node={uptdTree.kepalaDinas}
                    primary
                    widthClass="w-[245px]"
                    onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kepalaDinas))}
                    onEdit={
                      editHandler
                        ? () => editHandler(buildRowFromNode(uptdTree.kepalaDinas))
                        : undefined
                    }
                  />
                  <div className="w-px h-4 bg-teal-700/70" />
                  <StructuralNodeBox
                    node={uptdTree.kepalaUptd}
                    primary
                    widthClass="w-[245px]"
                    onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kepalaUptd))}
                    onEdit={
                      editHandler
                        ? () => editHandler(buildRowFromNode(uptdTree.kepalaUptd))
                        : undefined
                    }
                  />
                  <div className="w-px h-4 bg-teal-700/70" />

                  {selectedUnit === 'UPTD_LABKESDA' ? (
                    <>
                      <StructuralNodeBox
                        node={uptdTree.kasubagTu}
                        widthClass="w-[245px]"
                        onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kasubagTu))}
                        onEdit={
                          editHandler
                            ? () => editHandler(buildRowFromNode(uptdTree.kasubagTu))
                            : undefined
                        }
                      />
                      <div className="w-px h-4 bg-teal-700/70" />
                      <div className="w-full max-w-[780px] grid grid-cols-2 gap-4 items-start">
                        <div className="relative pt-4">
                          <div className="absolute top-0 left-1/2 right-[-8px] h-px bg-teal-700/70" />
                          <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                          <ColoredFormationTable
                            title="Kelompok Jabatan Fungsional"
                            rows={uptdTree.fungsionalGroup.rows}
                            variant="teal"
                            onOpenWorksheet={onOpenWorksheet}
                            onEditRow={editHandler}
                          />
                        </div>
                        <div className="relative pt-4">
                          <div className="absolute top-0 left-[-8px] right-1/2 h-px bg-teal-700/70" />
                          <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                          <ColoredFormationTable
                            title="Jabatan Pelaksana"
                            rows={uptdTree.pelaksanaGroup.rows}
                            variant="amber"
                            onOpenWorksheet={onOpenWorksheet}
                            onEditRow={editHandler}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="w-full grid grid-cols-[1.35fr_0.95fr] gap-4 items-start max-w-[960px]">
                      <div className="relative pt-4 flex flex-col gap-3.5">
                        <div className="absolute top-0 left-1/2 right-[-8px] h-px bg-teal-700/70" />
                        <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                        {uptdTree.fungsionalMadyaGroup &&
                          uptdTree.fungsionalMadyaGroup.rows.length > 0 && (
                            <ColoredFormationTable
                              title="Kelompok Jabatan Fungsional Ahli Madya"
                              subtitle={`${uptdTree.fungsionalMadyaGroup.rows.length} jabatan (KL 11–12)`}
                              rows={uptdTree.fungsionalMadyaGroup.rows}
                              variant="sky"
                              onOpenWorksheet={onOpenWorksheet}
                              onEditRow={editHandler}
                            />
                          )}
                        <ColoredFormationTable
                          title="Kelompok Jabatan Fungsional Utama"
                          subtitle={`${uptdTree.fungsionalGroup.rows.length} jabatan standar (No. 3–${2 + uptdTree.fungsionalGroup.rows.length})`}
                          rows={uptdTree.fungsionalGroup.rows}
                          variant="teal"
                          numberOffset={3}
                          onOpenWorksheet={onOpenWorksheet}
                          onEditRow={editHandler}
                        />
                      </div>
                      <div className="relative pt-4 flex flex-col items-center">
                        <div className="absolute top-0 left-[-8px] right-1/2 h-px bg-teal-700/70" />
                        <div className="absolute top-0 left-1/2 w-px h-4 bg-teal-700/70" />
                        <StructuralNodeBox
                          node={uptdTree.kasubagTu}
                          widthClass="w-full"
                          onClick={() => onOpenWorksheet(buildRowFromNode(uptdTree.kasubagTu))}
                          onEdit={
                            editHandler
                              ? () => editHandler(buildRowFromNode(uptdTree.kasubagTu))
                              : undefined
                          }
                        />
                        <div className="w-px h-3.5 bg-teal-700/60" />
                        <ColoredFormationTable
                          title="Jabatan Pelaksana"
                          subtitle={`${uptdTree.pelaksanaGroup.rows.length} jabatan di bawah Kasubag TU`}
                          rows={uptdTree.pelaksanaGroup.rows}
                          variant="amber"
                          onOpenWorksheet={onOpenWorksheet}
                          onEditRow={editHandler}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Rekapitulasi Kelas Jabatan (Model 2) + Beban Kerja (Model 1) */}
                <div className="grid grid-cols-[190px_1fr] gap-2.5 items-start w-full">
                  <div>
                    <ColoredKelasRecapTable
                      title="Rekapitulasi Kelas Jabatan"
                      recap={standaloneRecap}
                      className="w-full"
                    />
                    {selectedUnit !== 'UPTD_LABKESDA' && (
                      <p className="mt-1 px-0.5 text-[9px] leading-tight text-slate-500 text-right">
                        Menampilkan Kelas 9–5; Kelas 10–12 tampil otomatis bila K &gt; 0 atau B &gt; 0.
                      </p>
                    )}
                  </div>
                  <BebanKerjaCard
                    scope={selectedUnit === 'UPTD_LABKESDA' ? 'LABKESDA' : 'PUSKESMAS'}
                  />
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 items-end gap-4">
                <OfficialLegendFooter />
                <div className="justify-self-center md:justify-self-end">
                  <OfficialSignatureFooter />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

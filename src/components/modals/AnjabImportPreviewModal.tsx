import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FolderOpen,
  Layers,
  Search,
  X,
} from 'lucide-react';
import { AbkPosition, Employee } from '../../types';
import { EXTRA_DINKES_UNIT_OPTIONS, UNITS } from '../../data/units';
import {
  AnjabPreviewItem,
  computePreviewReconciliation,
  FailedAnjabFile,
} from '../../utils/anjabParser';

interface AnjabImportPreviewModalProps {
  items: AnjabPreviewItem[];
  skippedSheets: number;
  failedFiles?: FailedAnjabFile[];
  employees: Employee[];
  abkPositions: AbkPosition[];
  cutOffDate: string;
  assignedUnit?: string | null;
  jabatanOptions: string[];
  onClose: () => void;
  onConfirmSave: (verifiedItems: AnjabPreviewItem[]) => void;
}

interface DraftMeta {
  unitEdited?: boolean;
  jabatanEdited?: boolean;
  kelasEdited?: boolean;
}

const PAGE_SIZE = 50;

function getEffectiveWarnings(item: AnjabPreviewItem, meta?: DraftMeta): string[] {
  const warnings = item.warnings.filter((w) => {
    if (
      (item.unitName.trim() !== '' || meta?.unitEdited) &&
      (w.includes('Unit Kerja') || w.includes('Unit "'))
    ) {
      return false;
    }
    if (meta?.jabatanEdited && item.namaJabatan.trim() !== '' && w.includes('NAMA JABATAN')) {
      return false;
    }
    if (meta?.kelasEdited && w.includes('KELAS JABATAN')) {
      return false;
    }
    return true;
  });

  if (!item.namaJabatan.trim() && !warnings.some((w) => w.includes('Nama Jabatan wajib'))) {
    warnings.unshift('Nama Jabatan wajib diisi sebelum disimpan.');
  }
  if (!item.unitName.trim() && !warnings.some((w) => w.includes('Unit Kerja'))) {
    warnings.unshift('Unit Kerja wajib dipilih dari dropdown sebelum disimpan.');
  }
  return warnings;
}

function formatTimeUnitBadge(item: AnjabPreviewItem): {
  label: string;
  className: string;
} {
  if (item.mode === 'peta_jabatan' || item.timeUnit === 'PETA_JABATAN') {
    return {
      label: 'Peta Jabatan',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (item.abkSource === 'rekap_baris') {
    return {
      label: 'Rekap ABK',
      className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    };
  }
  if (item.timeUnit === 'JAM') {
    return {
      label: 'JAM (/1.250)',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (item.timeUnit === 'TEMPLATE_6KOLOM') {
    return {
      label: 'Template 6 Kolom',
      className: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  return {
    label: 'MENIT (/75.000)',
    className: 'bg-teal-50 text-teal-800 border-teal-200',
  };
}

export const AnjabImportPreviewModal: React.FC<AnjabImportPreviewModalProps> = ({
  items,
  skippedSheets,
  failedFiles = [],
  employees,
  abkPositions,
  cutOffDate,
  assignedUnit = null,
  jabatanOptions,
  onClose,
  onConfirmSave,
}) => {
  const [drafts, setDrafts] = useState<AnjabPreviewItem[]>(() =>
    items.map((it) => ({
      ...it,
      unitName: assignedUnit || it.unitName,
    }))
  );
  const [editedMeta, setEditedMeta] = useState<Record<string, DraftMeta>>({});
  const [bulkUnit, setBulkUnit] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'valid' | 'warning'>('ALL');
  const [page, setPage] = useState(1);
  const [showFailedDetails, setShowFailedDetails] = useState(false);
  const [validationAlert, setValidationAlert] = useState<string | null>(null);

  const enrichedDrafts = useMemo(() => {
    return drafts.map((item) => {
      const effectiveWarnings = getEffectiveWarnings(item, editedMeta[item.previewId]);
      const effectiveStatus: 'valid' | 'warning' =
        effectiveWarnings.length > 0 ? 'warning' : 'valid';
      const reconciliation = computePreviewReconciliation(
        item,
        employees,
        abkPositions,
        cutOffDate
      );
      return {
        item,
        effectiveWarnings,
        effectiveStatus,
        reconciliation,
      };
    });
  }, [drafts, editedMeta, employees, abkPositions, cutOffDate]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedDrafts.filter(({ item, effectiveStatus }) => {
      if (statusFilter !== 'ALL' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.sourceFileName.toLowerCase().includes(q) ||
        (item.sourceFolder || '').toLowerCase().includes(q) ||
        item.sheetName.toLowerCase().includes(q) ||
        (item.detectedSection || '').toLowerCase().includes(q) ||
        item.namaJabatan.toLowerCase().includes(q) ||
        item.unitName.toLowerCase().includes(q)
      );
    });
  }, [enrichedDrafts, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDrafts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedDrafts = useMemo(
    () => filteredDrafts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredDrafts, safePage]
  );

  const summary = useMemo(() => {
    const included = enrichedDrafts.filter((d) => d.item.include);
    const validCount = included.filter((d) => d.effectiveStatus === 'valid').length;
    const warningCount = included.filter((d) => d.effectiveStatus === 'warning').length;
    const changedCount = included.filter((d) => d.reconciliation.changeStatus === 'berubah').length;
    const newCount = included.filter((d) => d.reconciliation.changeStatus === 'baru').length;
    const totalUsulanRenbut = included.reduce((acc, d) => acc + d.reconciliation.usulanRenbut, 0);
    return {
      total: enrichedDrafts.length,
      includedCount: included.length,
      validCount,
      warningCount,
      changedCount,
      newCount,
      totalUsulanRenbut,
    };
  }, [enrichedDrafts]);

  const updateRow = (
    previewId: string,
    patch: Partial<AnjabPreviewItem>,
    metaPatch?: DraftMeta
  ) => {
    setValidationAlert(null);
    setDrafts((prev) =>
      prev.map((row) => (row.previewId === previewId ? { ...row, ...patch } : row))
    );
    if (metaPatch) {
      setEditedMeta((prev) => ({
        ...prev,
        [previewId]: { ...prev[previewId], ...metaPatch },
      }));
    }
  };

  const handleApplyBulkUnit = (unitName: string) => {
    setBulkUnit(unitName);
    if (!unitName || assignedUnit) return;
    setValidationAlert(null);
    const visibleIds = new Set(filteredDrafts.map((d) => d.item.previewId));
    setDrafts((prev) =>
      prev.map((row) => (visibleIds.has(row.previewId) ? { ...row, unitName } : row))
    );
    setEditedMeta((prev) => {
      const next = { ...prev };
      visibleIds.forEach((id) => {
        next[id] = { ...next[id], unitEdited: true };
      });
      return next;
    });
  };

  const handleToggleAll = (checked: boolean) => {
    setValidationAlert(null);
    const visibleIds = new Set(filteredDrafts.map((d) => d.item.previewId));
    setDrafts((prev) =>
      prev.map((row) => (visibleIds.has(row.previewId) ? { ...row, include: checked } : row))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const included = drafts.filter((d) => d.include);
    if (included.length === 0) {
      setValidationAlert('Pilih minimal 1 baris jabatan yang akan disimpan ke Peta Jabatan.');
      return;
    }
    const incomplete = included.filter(
      (d) => !d.unitName.trim() || !d.namaJabatan.trim()
    );
    if (incomplete.length > 0) {
      setValidationAlert(
        `${incomplete.length} baris yang dicentang masih belum memiliki Unit Kerja atau Nama Jabatan. Gunakan filter Kuning atau Set Semua Unit untuk melengkapi.`
      );
      return;
    }
    onConfirmSave(included);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anjab-preview-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full max-w-[1400px] max-h-[94vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-teal-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white/10 shrink-0 mt-0.5">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 id="anjab-preview-modal-title" className="text-sm md:text-base font-bold">
                Pratinjau &amp; Verifikasi Cerdas Impor Anjab-ABK (Batch Real-Time)
              </h3>
              <p className="text-[11px] md:text-xs text-teal-100 mt-0.5">
                Rekonsiliasi otomatis dengan Master Pegawai aktif (tanpa Tubel) &amp; Usulan Renbut sebelum disinkronkan ke Peta Jabatan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau impor Anjab-ABK"
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & Controls */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5 shrink-0 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                <Layers className="w-3.5 h-3.5 text-teal-700" />
                {summary.total} Sheet Terbaca ({summary.includedCount} dipilih)
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {summary.validCount} Hijau
              </span>
              {summary.warningCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {summary.warningCount} Kuning
                </span>
              )}
              {summary.changedCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 font-semibold tabular-nums">
                  {summary.changedCount} Berubah KL/ABK
                </span>
              )}
              {summary.newCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-900 font-semibold tabular-nums">
                  {summary.newCount} Baru
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold tabular-nums">
                Total Usulan Renbut: {summary.totalUsulanRenbut}
              </span>
              {skippedSheets > 0 && (
                <span className="text-[11px] text-slate-500">
                  · {skippedSheets} sheet kosong dilewati
                </span>
              )}
            </div>

            {failedFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setShowFailedDetails((v) => !v)}
                className="text-[11px] font-semibold text-red-700 hover:underline"
              >
                {failedFiles.length} berkas gagal dibaca ({showFailedDetails ? 'Sembunyikan' : 'Lihat'})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Cari file, folder, unit, jabatan..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-56"
                />
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                {(
                  [
                    ['ALL', 'Semua'],
                    ['valid', 'Hijau'],
                    ['warning', 'Kuning'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(key);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      statusFilter === key
                        ? 'bg-white text-teal-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!assignedUnit && drafts.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="bulk-unit-anjab" className="text-[11px] text-slate-600 font-medium">
                    Set Unit ({filteredDrafts.length} tampil):
                  </label>
                  <select
                    id="bulk-unit-anjab"
                    value={bulkUnit}
                    onChange={(e) => handleApplyBulkUnit(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[230px]"
                  >
                    <option value="">-- Terapkan ke Baris Tampil --</option>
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
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  handleToggleAll(
                    filteredDrafts.some((d) => !d.item.include)
                  )
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-medium text-[11px]"
              >
                {filteredDrafts.some((d) => !d.item.include)
                  ? 'Pilih Semua'
                  : 'Kosongkan'}
              </button>
            </div>
          </div>
        </div>

        {/* Failed Files Expandable Notice */}
        {showFailedDetails && failedFiles.length > 0 && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-900 max-h-28 overflow-y-auto shrink-0">
            <p className="font-bold mb-1">Berkas yang tidak dapat dibaca (berkas lain tetap aman):</p>
            <ul className="list-disc list-inside space-y-0.5">
              {failedFiles.map((ff, idx) => (
                <li key={idx}>
                  <span className="font-semibold">{ff.fileName}:</span> {ff.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Validation Alert */}
        {validationAlert && (
          <div
            role="alert"
            className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2 shrink-0"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{validationAlert}</span>
          </div>
        )}

        {/* Table Body */}
        <div className="flex-1 overflow-auto p-4 md:px-5 md:py-3">
          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                  <th className="py-2.5 px-2.5 text-center w-9">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua baris tampil"
                      checked={
                        filteredDrafts.length > 0 &&
                        filteredDrafts.every((d) => d.item.include)
                      }
                      onChange={(e) => handleToggleAll(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold">File / Sheet</th>
                  <th className="py-2.5 px-2.5 font-semibold">Unit Kerja</th>
                  <th className="py-2.5 px-2.5 font-semibold">Nama Jabatan</th>
                  <th className="py-2.5 px-2 font-semibold text-center">KL</th>
                  <th className="py-2.5 px-2.5 font-semibold text-center">Hasil Hitung ABK</th>
                  <th className="py-2.5 px-2.5 font-semibold text-center" title="Eksisting Aktif Master Pegawai (tanpa Tubel) dikurangi ABK">
                    Selisih (B - K)
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold text-center">Usulan Renbut</th>
                  <th className="py-2.5 px-2.5 font-semibold">Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedDrafts.map(
                  ({ item, effectiveWarnings, effectiveStatus, reconciliation }) => {
                    const unitMissing = item.include && !item.unitName.trim();
                    const jabMissing = item.include && !item.namaJabatan.trim();
                    const unitBadge = formatTimeUnitBadge(item);

                    return (
                      <tr
                        key={item.previewId}
                        className={`${
                          !item.include
                            ? 'opacity-50 bg-slate-50/70'
                            : effectiveStatus === 'warning'
                              ? 'bg-amber-50/30'
                              : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 px-2.5 text-center align-top pt-3">
                          <input
                            type="checkbox"
                            aria-label={`Sertakan ${item.namaJabatan || item.sheetName}`}
                            checked={item.include}
                            onChange={(e) =>
                              updateRow(item.previewId, { include: e.target.checked })
                            }
                            className="rounded border-slate-300 text-teal-700"
                          />
                        </td>
                        <td className="py-2.5 px-2.5 align-top min-w-[170px] max-w-[230px]">
                          <p className="font-semibold text-slate-800 break-words leading-snug">
                            {item.sourceFileName}
                          </p>
                          {item.sourceFolder && (
                            <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5 truncate" title={item.sourceFolder}>
                              <FolderOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate">{item.sourceFolder}</span>
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            Sheet: <span className="font-medium text-slate-700">{item.sheetName}</span>
                          </p>
                          {item.detectedSection && (
                            <p className="text-[10px] text-sky-800 font-medium mt-0.5 leading-snug">
                              Blok: {item.detectedSection}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-medium ${unitBadge.className}`}
                            >
                              {unitBadge.label}
                            </span>
                            {item.mode === 'anjab' && item.taskCount > 0 && (
                              <span className="text-[10px] text-slate-500">
                                · {item.taskCount} tugas
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 align-top min-w-[205px]">
                          {assignedUnit ? (
                            <input
                              type="text"
                              readOnly
                              aria-label={`Unit Kerja ${item.sheetName}`}
                              value={assignedUnit}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 text-xs font-medium"
                            />
                          ) : (
                            <select
                              aria-label={`Unit Kerja ${item.sheetName}`}
                              value={item.unitName}
                              onChange={(e) =>
                                updateRow(
                                  item.previewId,
                                  { unitName: e.target.value },
                                  { unitEdited: true }
                                )
                              }
                              className={`w-full px-2 py-1.5 rounded-lg border text-xs bg-white ${
                                unitMissing
                                  ? 'border-amber-500 ring-1 ring-amber-300 font-semibold text-amber-950'
                                  : 'border-slate-300 text-slate-800'
                              }`}
                            >
                              <option value="">-- Pilih Unit Kerja --</option>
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
                        </td>
                        <td className="py-2.5 px-2.5 align-top min-w-[215px]">
                          <input
                            type="text"
                            list="anjab-preview-jabatan-list"
                            aria-label={`Nama Jabatan ${item.sheetName}`}
                            value={item.namaJabatan}
                            onChange={(e) =>
                              updateRow(
                                item.previewId,
                                { namaJabatan: e.target.value },
                                { jabatanEdited: true }
                              )
                            }
                            placeholder="Ketik / koreksi nama jabatan..."
                            className={`w-full px-2 py-1.5 rounded-lg border text-xs bg-white font-medium ${
                              jabMissing ? 'border-amber-500 bg-amber-50/40' : 'border-slate-300'
                            }`}
                          />
                          {reconciliation.isUpdate && (
                            <span className="inline-block mt-1 text-[10px] font-medium text-teal-700">
                              Memperbarui formasi eksisting
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 align-top text-center">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            aria-label={`Kelas Jabatan ${item.sheetName}`}
                            value={item.kelasJabatan}
                            onChange={(e) =>
                              updateRow(
                                item.previewId,
                                {
                                  kelasJabatan: Math.max(
                                    1,
                                    Math.min(20, Number(e.target.value) || 7)
                                  ),
                                },
                                { kelasEdited: true }
                              )
                            }
                            className={`w-12 text-center px-1 py-1.5 rounded-lg border font-mono tabular-nums bg-white ${
                              reconciliation.isUpdate &&
                              reconciliation.oldKelas !== undefined &&
                              reconciliation.oldKelas !== item.kelasJabatan
                                ? 'border-sky-500 text-sky-900 font-bold ring-1 ring-sky-200'
                                : 'border-slate-300'
                            }`}
                          />
                          {reconciliation.isUpdate &&
                            reconciliation.oldKelas !== undefined &&
                            reconciliation.oldKelas !== item.kelasJabatan && (
                              <span className="block text-[10px] font-mono text-sky-700 font-semibold mt-0.5 whitespace-nowrap">
                                {reconciliation.oldKelas} → {item.kelasJabatan}
                              </span>
                            )}
                        </td>
                        <td className="py-2.5 px-2.5 align-top text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={1000}
                              aria-label={`Pembulatan ABK ${item.sheetName}`}
                              value={item.pembulatanAbk}
                              onChange={(e) =>
                                updateRow(item.previewId, {
                                  pembulatanAbk: Math.max(
                                    0,
                                    Math.min(1000, Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className={`w-14 text-center px-1 py-1.5 rounded-lg border font-mono font-bold tabular-nums bg-white ${
                                reconciliation.isUpdate &&
                                reconciliation.oldAbk !== undefined &&
                                reconciliation.oldAbk !== item.pembulatanAbk
                                  ? 'border-sky-500 text-sky-900 ring-1 ring-sky-200'
                                  : 'border-slate-300 text-teal-900'
                              }`}
                            />
                          </div>
                          {reconciliation.isUpdate &&
                            reconciliation.oldAbk !== undefined &&
                            reconciliation.oldAbk !== item.pembulatanAbk && (
                              <span className="block text-[10px] font-mono text-sky-700 font-semibold mt-0.5 whitespace-nowrap">
                                ABK: {reconciliation.oldAbk} → {item.pembulatanAbk}
                              </span>
                            )}
                          {item.mode !== 'peta_jabatan' && (
                            <span className="block text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                              Desimal: {item.totalDesimal.toFixed(4)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 align-top text-center whitespace-nowrap pt-3">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              reconciliation.selisih < 0
                                ? 'text-red-700'
                                : reconciliation.selisih > 0
                                  ? 'text-teal-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {reconciliation.selisih > 0
                              ? `+${reconciliation.selisih}`
                              : reconciliation.selisih}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            Aktif B: {reconciliation.eksistingAktif}
                            {reconciliation.jumlahTubel > 0
                              ? ` · Tubel ${reconciliation.jumlahTubel}`
                              : ''}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 align-top text-center whitespace-nowrap pt-3">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              reconciliation.usulanRenbut > 0
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {reconciliation.usulanRenbut}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            Kuota: {reconciliation.effectiveKuota}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 align-top min-w-[185px]">
                          <div className="flex flex-wrap items-center gap-1 mb-1">
                            {reconciliation.changeStatus === 'baru' ? (
                              <span className="inline-block px-1.5 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-900 text-[10px] font-semibold">
                                Baru
                              </span>
                            ) : reconciliation.changeStatus === 'berubah' ? (
                              <span className="inline-block px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 text-sky-900 text-[10px] font-semibold">
                                Berubah KL/ABK
                              </span>
                            ) : (
                              <span className="inline-block px-1.5 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600 text-[10px] font-medium">
                                Sama
                              </span>
                            )}
                          </div>
                          {effectiveStatus === 'valid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Hijau · Siap
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-semibold">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                                Kuning · Cek
                              </span>
                              <ul className="text-[10px] text-amber-900 leading-snug space-y-0.5 list-disc list-inside">
                                {effectiveWarnings.map((w, wi) => (
                                  <li key={wi}>{w}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  }
                )}
                {paginatedDrafts.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      Tidak ada baris yang cocok dengan pencarian / filter saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer & Pagination */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            {totalPages > 1 ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-semibold tabular-nums">
                  Hal. {safePage} / {totalPages} ({filteredDrafts.length} baris)
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span>
                Sinkronisasi menggabungkan formasi cocok &amp; menambah yang baru tanpa menghapus unit kerja lainnya.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-200/70"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={summary.includedCount === 0}
              className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              Terapkan &amp; Sinkronkan Semua Tabel ({summary.includedCount})
            </button>
          </div>
        </div>
      </form>

      <datalist id="anjab-preview-jabatan-list">
        {jabatanOptions.map((jab) => (
          <option key={jab} value={jab} />
        ))}
      </datalist>
    </div>
  );
};

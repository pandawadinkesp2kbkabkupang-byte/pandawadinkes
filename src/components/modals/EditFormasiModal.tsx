import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Trash2, X } from 'lucide-react';
import { AbkPosition } from '../../types';
import { ALL_ABK_UNIT_OPTIONS, EXTRA_DINKES_UNIT_OPTIONS, UNITS } from '../../data/units';
import {
  ComputedAbkRow,
  computeUsulanFormasi,
  normalizeJabatan,
} from '../../utils/calculations';

interface EditFormasiModalProps {
  row: ComputedAbkRow;
  jabatanOptions: string[];
  assignedUnit?: string | null;
  readOnly?: boolean;
  onClose: () => void;
  onOpenWorksheet: (row: ComputedAbkRow) => void;
  onSave: (
    id: string,
    patch: Partial<AbkPosition>,
    options: { syncEmployees: boolean; basePosition: AbkPosition }
  ) => boolean | void;
  onDelete?: (id: string, row: ComputedAbkRow) => boolean | void;
}

export const EditFormasiModal: React.FC<EditFormasiModalProps> = ({
  row,
  jabatanOptions,
  assignedUnit = null,
  readOnly = false,
  onClose,
  onOpenWorksheet,
  onSave,
  onDelete,
}) => {
  const [unitName, setUnitName] = useState(row.unitName);
  const [jabatan, setJabatan] = useState(row.jabatan);
  const [kelasJabatan, setKelasJabatan] = useState(row.kelasJabatan);
  const [standarAbk, setStandarAbk] = useState(row.standarAbk);
  const [kuotaKemenkes, setKuotaKemenkes] = useState(row.kuotaKemenkes);
  const [syncEmployees, setSyncEmployees] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const jabatanChanged = useMemo(
    () => normalizeJabatan(jabatan) !== normalizeJabatan(row.jabatan),
    [jabatan, row.jabatan]
  );

  const previewSelisih = row.eksistingAktif - Math.max(0, Number(standarAbk) || 0);
  const previewUsulan = computeUsulanFormasi(
    previewSelisih,
    Math.max(0, Number(kuotaKemenkes) || 0)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onClose();
      return;
    }
    const cleanJabatan = jabatan.trim();
    if (!cleanJabatan) return;
    const kl = Math.max(1, Math.min(20, Math.round(Number(kelasJabatan) || 7)));
    const standar = Math.max(0, Math.min(999, Math.round(Number(standarAbk) || 0)));
    const kuota = Math.max(0, Math.min(999, Math.round(Number(kuotaKemenkes) || 0)));

    const targetUnit = assignedUnit || unitName;
    const matchedUnit =
      ALL_ABK_UNIT_OPTIONS.find(
        (u) => u.name.toLowerCase() === targetUnit.trim().toLowerCase()
      ) || {
        id: row.unitId,
        name: row.unitName,
        cluster: row.cluster,
      };

    const nextSelisih = row.eksistingAktif - standar;
    const ok = onSave(
      row.id,
      {
        unitId: matchedUnit.id,
        unitName: matchedUnit.name,
        cluster: matchedUnit.cluster,
        jabatan: cleanJabatan,
        kelasJabatan: kl,
        standarAbk: standar,
        kuotaKemenkes: kuota,
        usulanFormasi: computeUsulanFormasi(nextSelisih, kuota),
      },
      {
        syncEmployees: jabatanChanged && syncEmployees,
        basePosition: row,
      }
    );
    if (ok !== false) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-formasi-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white max-w-lg w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-teal-900 text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="edit-formasi-modal-title" className="text-sm font-bold">
              Edit Formasi Jabatan
            </h3>
            <p className="text-[11px] text-teal-100 mt-0.5 truncate">
              {row.unitName} · Tersinkron otomatis ke Tabel Rekap, Bagan Visual &amp; 17 Butir.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-teal-100 hover:text-white rounded-lg hover:bg-white/10 shrink-0"
            aria-label="Tutup modal edit formasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label htmlFor="edit-abk-unit" className="block font-semibold text-slate-700 mb-1">
              Unit Kerja
            </label>
            {assignedUnit || readOnly ? (
              <input
                id="edit-abk-unit"
                type="text"
                readOnly
                value={assignedUnit || unitName}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-700 font-medium"
              />
            ) : (
              <select
                id="edit-abk-unit"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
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
            <label htmlFor="edit-abk-jabatan" className="block font-semibold text-slate-700 mb-1">
              Nama Jabatan *
            </label>
            <input
              id="edit-abk-jabatan"
              required
              readOnly={readOnly}
              type="text"
              list="edit-abk-jabatan-catalog-list"
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium read-only:bg-slate-100"
            />
            <datalist id="edit-abk-jabatan-catalog-list">
              {jabatanOptions.map((jab) => (
                <option key={jab} value={jab} />
              ))}
            </datalist>
            {!readOnly && jabatanChanged && (
              <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncEmployees}
                  onChange={(e) => setSyncEmployees(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Sinkronkan perubahan nama jabatan ke pegawai aktif di unit ini</span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="edit-abk-kl" className="block font-semibold text-slate-700 mb-1">
                Kelas (KL)
              </label>
              <input
                id="edit-abk-kl"
                type="number"
                min={1}
                max={20}
                readOnly={readOnly}
                value={kelasJabatan}
                onChange={(e) => setKelasJabatan(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums read-only:bg-slate-100"
              />
            </div>
            <div>
              <label htmlFor="edit-abk-k" className="block font-semibold text-slate-700 mb-1">
                ABK (K)
              </label>
              <input
                id="edit-abk-k"
                type="number"
                min={0}
                max={999}
                readOnly={readOnly}
                value={standarAbk}
                onChange={(e) => setStandarAbk(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums read-only:bg-slate-100"
              />
            </div>
            <div>
              <label htmlFor="edit-abk-kuota" className="block font-semibold text-slate-700 mb-1">
                Kuota Kemenkes
              </label>
              <input
                id="edit-abk-kuota"
                type="number"
                min={0}
                max={999}
                readOnly={readOnly}
                value={kuotaKemenkes}
                onChange={(e) => setKuotaKemenkes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums read-only:bg-slate-100"
              />
            </div>
          </div>

          {/* Live Calculation Preview */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span>
                <span className="font-sans text-slate-500">Eksisting (B):</span>{' '}
                <strong className="text-teal-800">{row.eksistingAktif}</strong>
              </span>
              <span>
                <span className="font-sans text-slate-500">Selisih (S):</span>{' '}
                <strong
                  className={
                    previewSelisih < 0
                      ? 'text-red-700'
                      : previewSelisih > 0
                        ? 'text-sky-800'
                        : 'text-slate-700'
                  }
                >
                  {previewSelisih > 0 ? `+${previewSelisih}` : previewSelisih}
                </strong>
              </span>
              <span>
                <span className="font-sans text-slate-500">Usulan:</span>{' '}
                <strong className="text-amber-800">{previewUsulan}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWorksheet(row);
              }}
              className="inline-flex items-center gap-1 text-teal-800 font-semibold hover:underline whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              17 Butir
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            {!readOnly && onDelete && (
              confirmDelete ? (
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-red-700">Yakin hapus?</span>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = onDelete(row.id, row);
                      if (ok !== false) onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-slate-200/70"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 bg-white hover:bg-red-50 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Formasi
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg"
            >
              Batal
            </button>
            {!readOnly && (
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                Simpan Perubahan
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

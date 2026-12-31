import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnjabTaskRow,
  AnjabTimeUnitMode,
  AnjabWorksheetData,
  AppSettings,
} from '../../types';
import {
  ComputedAbkRow,
  computeUsulanFormasi,
  formatIndoDate,
  normalizeJabatan,
} from '../../utils/calculations';
import {
  buildDefaultWorksheet,
  buildHasilKerjaSummary,
  computeWorksheetTotals,
  convertWorksheetTimeUnit,
  exportAnjab17ButirExcel,
  resolveWorksheetForPosition,
  saveWorksheetForPosition,
} from '../../utils/anjabWorksheet';
import {
  OFFICIAL_ANJAB_DECREE_REF,
  OFFICIAL_ANJAB_JABATAN_NAMES,
  OFFICIAL_ANJAB_SOURCE_FILE,
} from '../../data/databaseAnjabAsli';
import { KupangCrestLogo } from '../common/BrandLogos';

interface AnjabWorksheetModalProps {
  row: ComputedAbkRow;
  settings?: Partial<AppSettings>;
  jabatanOptions: string[];
  readOnly?: boolean;
  onClose: () => void;
  onApplyToMap: (payload: {
    id: string;
    jabatan: string;
    kelasJabatan: number;
    standarAbk: number;
    kuotaKemenkes: number;
    usulanFormasi: number;
    syncEmployees: boolean;
    worksheet: AnjabWorksheetData;
  }) => void;
  onToast: (msg: string) => void;
}

type WorksheetTab = 'semua' | 'identitas' | 'tugas' | 'lengkap';

export const AnjabWorksheetModal: React.FC<AnjabWorksheetModalProps> = ({
  row,
  settings,
  jabatanOptions,
  readOnly = false,
  onClose,
  onApplyToMap,
  onToast,
}) => {
  const [draft, setDraft] = useState<AnjabWorksheetData>(() =>
    resolveWorksheetForPosition(row)
  );
  const [kuotaKemenkes, setKuotaKemenkes] = useState<number>(row.kuotaKemenkes);
  const [syncEmployees, setSyncEmployees] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<WorksheetTab>('semua');
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const totals = useMemo(
    () => computeWorksheetTotals(draft.tugasPokok, draft.timeUnitMode),
    [draft.tugasPokok, draft.timeUnitMode]
  );

  const liveSelisih = row.eksistingAktif - totals.pembulatanAbk;
  const liveUsulan = computeUsulanFormasi(liveSelisih, kuotaKemenkes);
  const occupantTotal = row.occupants.length + row.tubelOccupants.length;
  const isRenamed =
    normalizeJabatan(draft.namaJabatan || '') !== normalizeJabatan(row.jabatan);

  const handleUnitSwitch = (nextUnit: AnjabTimeUnitMode) => {
    if (readOnly || nextUnit === draft.timeUnitMode) return;
    setDraft((prev) => convertWorksheetTimeUnit(prev, nextUnit));
  };

  const handleUpdateTask = (taskId: string, patch: Partial<AnjabTaskRow>) => {
    setDraft((prev) => {
      const nextTasks = prev.tugasPokok.map((t) =>
        t.id === taskId ? { ...t, ...patch } : t
      );
      return {
        ...prev,
        tugasPokok: nextTasks,
        hasilKerjaRingkasan:
          patch.hasilKerja !== undefined
            ? buildHasilKerjaSummary(nextTasks)
            : prev.hasilKerjaRingkasan,
      };
    });
  };

  const handleAddTask = () => {
    const newTask: AnjabTaskRow = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uraian: '',
      hasilKerja: 'Dokumen/Layanan',
      jumlahHasil: 12,
      waktuPenyelesaian: draft.timeUnitMode === 'JAM' ? 4 : 60,
    };
    setDraft((prev) => ({
      ...prev,
      tugasPokok: [...prev.tugasPokok, newTask],
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    setDraft((prev) => {
      const nextTasks = prev.tugasPokok.filter((t) => t.id !== taskId);
      return {
        ...prev,
        tugasPokok: nextTasks,
        hasilKerjaRingkasan: buildHasilKerjaSummary(nextTasks),
      };
    });
  };

  const handleResetTemplate = () => {
    const fresh = buildDefaultWorksheet({
      ...row,
      jabatan: draft.namaJabatan.trim() || row.jabatan,
      kelasJabatan: draft.kelasJabatan || row.kelasJabatan,
    });
    setDraft(fresh);
    onToast(
      fresh.sourceKind === 'json_resmi'
        ? `Lembar kerja dipulihkan dari data asli ${OFFICIAL_ANJAB_SOURCE_FILE} (${fresh.tugasPokok.length} tugas · JAM 1.250).`
        : 'Lembar kerja dipulihkan ke template standar 17 butir jabatan (JAM 1.250).'
    );
  };

  const handleDownloadExcel = () => {
    exportAnjab17ButirExcel(draft, {
      unitName: row.unitName,
      eksistingAktif: row.eksistingAktif,
      kuotaKemenkes,
      selisih: liveSelisih,
      usulanFormasi: liveUsulan,
      settings,
    });
    onToast(
      `Lembar Kerja 17 Butir "${draft.namaJabatan}" berhasil diunduh (.xlsx).`
    );
  };

  const handlePrint = () => {
    document.body.classList.add('anjab-printing');
    const cleanup = () => {
      document.body.classList.remove('anjab-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Cadangan untuk browser yang tidak memicu afterprint secara otomatis
    window.setTimeout(() => {
      document.body.classList.remove('anjab-printing');
    }, 1500);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanJabatan = draft.namaJabatan.trim();
    if (!cleanJabatan) {
      onToast('Butir 1.0 Nama Jabatan wajib diisi.');
      return;
    }
    const cleanKelas = Math.max(1, Math.min(20, Number(draft.kelasJabatan) || 7));
    const cleanKuota = Math.max(0, Math.min(1000, Number(kuotaKemenkes) || 0));
    const finalWorksheet = saveWorksheetForPosition(row, {
      ...draft,
      namaJabatan: cleanJabatan,
      kelasJabatan: cleanKelas,
      wke: totals.wke,
    });
    const selisih = row.eksistingAktif - totals.pembulatanAbk;
    const usulan = computeUsulanFormasi(selisih, cleanKuota);

    onApplyToMap({
      id: row.id,
      jabatan: cleanJabatan,
      kelasJabatan: cleanKelas,
      standarAbk: totals.pembulatanAbk,
      kuotaKemenkes: cleanKuota,
      usulanFormasi: usulan,
      syncEmployees,
      worksheet: finalWorksheet,
    });
  };

  const jumpToSection = (tab: WorksheetTab, anchorId?: string) => {
    setActiveTab(tab);
    if (anchorId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(anchorId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  };

  const showIdentitas = activeTab === 'semua' || activeTab === 'identitas';
  const showTugas = activeTab === 'semua' || activeTab === 'tugas';
  const showLengkap = activeTab === 'semua' || activeTab === 'lengkap';
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anjab-worksheet-title"
    >
      <form
        onSubmit={handleSave}
        className="anjab-print-root bg-white w-full max-w-[1280px] max-h-[95vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Screen Header */}
        <div className="no-print px-5 py-3.5 bg-teal-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-white/10 shrink-0 mt-0.5">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="anjab-worksheet-title"
                className="text-sm md:text-base font-bold truncate"
              >
                Lembar Kerja Digital Anjab-ABK (17 Butir Informasi Jabatan)
              </h2>
              <p className="text-[11px] md:text-xs text-teal-100 mt-0.5 truncate">
                {row.unitName} · {draft.namaJabatan || row.jabatan} · KL{' '}
                {draft.kelasJabatan}
                {draft.sourceKind === 'json_resmi'
                  ? ` · Data Asli JSON Resmi (${draft.tugasPokok.length} tugas · ${OFFICIAL_ANJAB_DECREE_REF})`
                  : draft.sourceKind === 'excel_impor' && draft.sourceFileName
                    ? ` · Sumber Excel: ${draft.sourceFileName}`
                    : draft.sourceKind === 'template_standar'
                      ? ` · Template Standar (belum ada di 191 formasi ${OFFICIAL_ANJAB_SOURCE_FILE})`
                      : draft.sourceFileName
                        ? ` · Sumber: ${draft.sourceFileName}`
                        : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup lembar kerja 17 butir"
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Toolbar: Navigation Tabs & Time Unit / Export Controls */}
        <div className="no-print px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {(
              [
                ['semua', 'Semua (1–17)'],
                ['identitas', '1.0–5.0 Identitas'],
                ['tugas', '6.0 Tugas Pokok & ABK'],
                ['lengkap', '7.0–17.0 Info Jabatan'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  jumpToSection(
                    key,
                    key === 'identitas'
                      ? 'anjab-sec-identitas'
                      : key === 'tugas'
                        ? 'anjab-sec-tugas'
                        : key === 'lengkap'
                          ? 'anjab-sec-lengkap'
                          : undefined
                  )
                }
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  activeTab === key
                    ? 'bg-white text-teal-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* WKE Time Unit Toggle */}
            <div className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-0.5">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => handleUnitSwitch('JAM')}
                className={`px-2 py-1 rounded text-[11px] font-semibold tabular-nums transition-colors ${
                  draft.timeUnitMode === 'JAM'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                JAM (1.250)
              </button>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => handleUnitSwitch('MENIT')}
                className={`px-2 py-1 rounded text-[11px] font-semibold tabular-nums transition-colors ${
                  draft.timeUnitMode === 'MENIT'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                MENIT (75.000)
              </button>
            </div>

            {!readOnly && (
              <button
                type="button"
                onClick={handleResetTemplate}
                title="Isi ulang dari template standar 17 butir sesuai nama jabatan"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-[11px] font-medium hover:bg-slate-100"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Standar
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Official Form Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 text-xs print:overflow-visible print:p-0"
        >
          {/* Kop Surat Resmi (tampil di cetakan A4) */}
          <div className="hidden print:block pb-3 mb-4 border-b-4 border-double border-slate-900">
            <div className="flex items-center gap-4">
              <KupangCrestLogo className="w-14 h-14 shrink-0" />
              <div className="flex-1 text-center">
                <p className="text-[11px] font-semibold tracking-wider">
                  PEMERINTAH KABUPATEN KUPANG
                </p>
                <p className="text-sm font-extrabold uppercase leading-tight">
                  {settings?.namaInstansi ||
                    'DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA'}
                </p>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  {settings?.alamatInstansi ||
                    'Jl. Timor Raya Km. 36 Oelamasi, Kabupaten Kupang, NTT'}
                </p>
              </div>
            </div>
            <div className="text-center mt-3">
              <h3 className="text-xs font-extrabold underline underline-offset-4 uppercase">
                FORMULIR INFORMASI JABATAN &amp; ANALISIS BEBAN KERJA (17 BUTIR RESMI)
              </h3>
              <p className="text-[10px] text-slate-700 mt-0.5">
                Acuan: PermenPAN-RB Nomor 1 Tahun 2020 · Unit Kerja: {row.unitName}
              </p>
            </div>
          </div>

          {/* SECTION 1.0 - 5.0: IDENTITAS & KUALIFIKASI */}
          {showIdentitas && (
            <section
              id="anjab-sec-identitas"
              className="border border-slate-300 rounded-xl overflow-hidden print:rounded-none"
            >
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-300 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
                  Bagian A · Identitas, Unit Kerja, Ikhtisar &amp; Kualifikasi (Butir 1.0 – 5.0)
                </h3>
                <span className="text-[10px] font-mono text-slate-600">
                  WKE: {totals.wke.toLocaleString('id-ID')} {draft.timeUnitMode}
                </span>
              </div>
              <div className="divide-y divide-slate-200 bg-white">
                {/* 1.0 & 2.0 */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    1.0 Nama Jabatan *
                  </div>
                  <div className="md:col-span-5 px-4 py-2 border-b md:border-b-0 md:border-r border-slate-200">
                    <input
                      type="text"
                      required
                      disabled={readOnly}
                      list="anjab-ws-jabatan-list"
                      aria-label="1.0 Nama Jabatan"
                      value={draft.namaJabatan}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          namaJabatan: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-900 disabled:bg-slate-50 print:border-0 print:px-0"
                    />
                    {!readOnly && occupantTotal > 0 && isRenamed && (
                      <label className="no-print flex items-center gap-2 mt-1.5 text-[11px] text-teal-900 bg-teal-50 border border-teal-200 rounded px-2 py-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syncEmployees}
                          onChange={(e) => setSyncEmployees(e.target.checked)}
                          className="rounded border-teal-400 text-teal-700"
                        />
                        Perbarui nama jabatan pada{' '}
                        <strong>{occupantTotal} pegawai pengisi</strong> di Master Data
                      </label>
                    )}
                  </div>
                  <div className="md:col-span-2 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    2.0 Kode Jabatan
                  </div>
                  <div className="md:col-span-2 px-4 py-2">
                    <input
                      type="text"
                      disabled={readOnly}
                      aria-label="2.0 Kode Jabatan"
                      value={draft.kodeJabatan}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          kodeJabatan: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-slate-800 disabled:bg-slate-50 print:border-0 print:px-0"
                    />
                  </div>
                </div>

                {/* Kelas Jabatan (Synced with 17.0) & Kuota Kemenkes */}
                <div className="no-print grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    Kelas Jabatan (Sinkron 17.0)
                  </div>
                  <div className="md:col-span-3 px-4 py-2 border-b md:border-b-0 md:border-r border-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-600">KL</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        disabled={readOnly}
                        aria-label="Kelas Jabatan"
                        value={draft.kelasJabatan}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            kelasJabatan: Math.max(
                              1,
                              Math.min(20, Number(e.target.value) || 7)
                            ),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums font-bold disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    Kuota / Rekom. Kemenkes
                  </div>
                  <div className="md:col-span-3 px-4 py-2">
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      disabled={readOnly}
                      aria-label="Kuota Kemenkes"
                      value={kuotaKemenkes}
                      onChange={(e) =>
                        setKuotaKemenkes(
                          Math.max(0, Math.min(1000, Number(e.target.value) || 0))
                        )
                      }
                      className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums font-bold disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* 3.0 Unit Kerja */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    3.0 Unit Kerja
                  </div>
                  <div className="md:col-span-9 px-4 py-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        ['jptPratama', '3.c JPT Pratama'],
                        ['administrator', '3.d Administrator'],
                        ['pengawas', '3.e Pengawas / UPTD'],
                        ['pelaksana', '3.f Pelaksana / Unit Kerja'],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className={`block space-y-1 ${field === 'jptPratama' || field === 'pelaksana' ? 'sm:col-span-2' : ''}`}
                      >
                        <span className="text-[10px] font-semibold text-slate-500">
                          {label}
                        </span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={draft.unitKerja[field]}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              unitKerja: {
                                ...prev.unitKerja,
                                [field]: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1 border border-slate-300 rounded-md text-slate-800 disabled:bg-slate-50 print:border-0 print:px-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* 4.0 Ikhtisar Jabatan */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    4.0 Ikhtisar Jabatan
                  </div>
                  <div className="md:col-span-9 px-4 py-2">
                    <textarea
                      rows={2}
                      disabled={readOnly}
                      aria-label="4.0 Ikhtisar Jabatan"
                      value={draft.ikhtisarJabatan}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ikhtisarJabatan: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-800 leading-relaxed disabled:bg-slate-50 print:border-0 print:px-0 print:resize-none"
                    />
                  </div>
                </div>

                {/* 5.0 Kualifikasi Jabatan */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    5.0 Kualifikasi Jabatan
                  </div>
                  <div className="md:col-span-9 px-4 py-2.5 space-y-2">
                    {(
                      [
                        ['pendidikanFormal', '5.a Pendidikan Formal'],
                        ['pendidikanPelatihan', '5.b Pendidikan & Pelatihan'],
                        ['pengalamanKerja', '5.c Pengalaman Kerja'],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-500">
                          {label}
                        </span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={draft.kualifikasiJabatan[field]}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              kualifikasiJabatan: {
                                ...prev.kualifikasiJabatan,
                                [field]: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1 border border-slate-300 rounded-md text-slate-800 disabled:bg-slate-50 print:border-0 print:px-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 6.0: TUGAS POKOK & KALKULATOR ABK INTERAKTIF */}
          {showTugas && (
            <section
              id="anjab-sec-tugas"
              className="border border-slate-300 rounded-xl overflow-hidden print:rounded-none"
            >
              <div className="bg-teal-50 px-4 py-2.5 border-b border-teal-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-teal-950 uppercase tracking-wide text-[11px]">
                    6.0 Tugas Pokok &amp; Analisis Beban Kerja (Interaktif)
                  </h3>
                  <p className="text-[11px] text-teal-800 mt-0.5">
                    Rumus: Kebutuhan Pegawai = (Jumlah Hasil × Waktu Penyelesaian) ÷{' '}
                    <strong className="font-mono">
                      {totals.wke.toLocaleString('id-ID')} {draft.timeUnitMode}
                    </strong>
                  </p>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleAddTask}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold hover:bg-teal-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris Tugas
                  </button>
                )}
              </div>

              <div className="overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700">
                      <th className="py-2.5 px-2.5 font-semibold text-center w-9">No</th>
                      <th className="py-2.5 px-3 font-semibold min-w-[240px]">
                        Uraian Tugas
                      </th>
                      <th className="py-2.5 px-2.5 font-semibold min-w-[130px]">
                        Hasil Kerja
                      </th>
                      <th className="py-2.5 px-2 font-semibold text-center w-24">
                        Jumlah Hasil
                      </th>
                      <th className="py-2.5 px-2 font-semibold text-center w-28">
                        Waktu ({draft.timeUnitMode})
                      </th>
                      <th className="py-2.5 px-2 font-semibold text-center w-24">
                        WKE ({draft.timeUnitMode})
                      </th>
                      <th className="py-2.5 px-2.5 font-semibold text-right w-28">
                        Kebutuhan Pegawai
                      </th>
                      {!readOnly && (
                        <th className="no-print py-2.5 px-2 font-semibold text-center w-10">
                          Aksi
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {draft.tugasPokok.map((task, idx) => (
                      <tr key={task.id} className="hover:bg-slate-50/70 align-top">
                        <td className="py-2 px-2.5 text-center font-mono text-slate-500 pt-3">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5">
                          <textarea
                            rows={2}
                            disabled={readOnly}
                            aria-label={`Uraian tugas baris ${idx + 1}`}
                            placeholder="Ketik uraian tugas pokok..."
                            value={task.uraian}
                            onChange={(e) =>
                              handleUpdateTask(task.id, { uraian: e.target.value })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-slate-900 leading-snug disabled:bg-slate-50 print:border-0 print:px-0 print:resize-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            disabled={readOnly}
                            aria-label={`Hasil kerja baris ${idx + 1}`}
                            placeholder="Pasien / Dokumen"
                            value={task.hasilKerja}
                            onChange={(e) =>
                              handleUpdateTask(task.id, {
                                hasilKerja: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-slate-800 disabled:bg-slate-50 print:border-0 print:px-0"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            disabled={readOnly}
                            aria-label={`Jumlah hasil baris ${idx + 1}`}
                            value={task.jumlahHasil}
                            onChange={(e) =>
                              handleUpdateTask(task.id, {
                                jumlahHasil: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono tabular-nums disabled:bg-slate-50 print:border-0 print:px-0"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            disabled={readOnly}
                            aria-label={`Waktu penyelesaian baris ${idx + 1}`}
                            value={task.waktuPenyelesaian}
                            onChange={(e) =>
                              handleUpdateTask(task.id, {
                                waktuPenyelesaian: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono tabular-nums disabled:bg-slate-50 print:border-0 print:px-0"
                          />
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-500 pt-3">
                          {totals.wke.toLocaleString('id-ID')}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold tabular-nums text-teal-800 pt-3">
                          {totals.rowResults[idx].toFixed(4)}
                        </td>
                        {!readOnly && (
                          <td className="no-print py-2 px-2 text-center pt-2.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id)}
                              aria-label={`Hapus baris tugas ${idx + 1}`}
                              title="Hapus baris tugas"
                              className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                    {draft.tugasPokok.length === 0 && (
                      <tr>
                        <td
                          colSpan={readOnly ? 7 : 8}
                          className="py-6 text-center text-slate-500"
                        >
                          Belum ada baris tugas pokok. Klik &ldquo;Tambah Baris Tugas&rdquo; untuk menambahkan rincian beban kerja.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                      <td colSpan={3} className="py-2.5 px-3 text-right">
                        Total Desimal Beban Kerja
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {totals.totalJumlahHasil.toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[10px] font-normal text-slate-500">
                        {draft.timeUnitMode}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600">
                        {totals.wke.toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-teal-900">
                        {totals.totalDesimal.toFixed(4)}
                      </td>
                      {!readOnly && <td className="no-print" />}
                    </tr>
                    <tr className="bg-teal-50/90 border-t border-teal-200 font-extrabold text-teal-950">
                      <td colSpan={6} className="py-2.5 px-3 text-right">
                        Pembulatan ABK / Standar Kebutuhan Pegawai (K)
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono text-sm tabular-nums text-teal-900">
                        {totals.pembulatanAbk}
                      </td>
                      {!readOnly && <td className="no-print" />}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {/* SECTION 7.0 - 17.0: INFORMASI JABATAN LENGKAP */}
          {showLengkap && (
            <section
              id="anjab-sec-lengkap"
              className="border border-slate-300 rounded-xl overflow-hidden print:rounded-none"
            >
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-300">
                <h3 className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
                  Bagian C · Informasi Jabatan Lengkap (Butir 7.0 – 17.0)
                </h3>
              </div>
              <div className="divide-y divide-slate-200 bg-white">
                {(
                  [
                    ['7.0 Hasil Kerja', 'hasilKerjaRingkasan', 4],
                    ['8.0 Bahan Kerja', 'bahanKerja', 2],
                    ['9.0 Perangkat Kerja', 'perangkatKerja', 2],
                    ['10.0 Tanggung Jawab', 'tanggungJawab', 2],
                    ['11.0 Wewenang', 'wewenang', 2],
                    ['12.0 Korelasi Jabatan', 'korelasiJabatan', 2],
                    ['13.0 Kondisi Lingkungan Kerja', 'kondisiLingkunganKerja', 2],
                    ['14.0 Risiko Bahaya', 'risikoBahaya', 2],
                  ] as const
                ).map(([label, field, rows]) => (
                  <div key={field} className="grid grid-cols-1 md:grid-cols-12">
                    <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                      {label}
                    </div>
                    <div className="md:col-span-9 px-4 py-2">
                      <textarea
                        rows={rows}
                        disabled={readOnly}
                        aria-label={label}
                        value={draft[field]}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            [field]: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-800 leading-relaxed disabled:bg-slate-50 print:border-0 print:px-0 print:resize-none"
                      />
                    </div>
                  </div>
                ))}

                {/* 15.0 Syarat Jabatan */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    15.0 Syarat Jabatan
                  </div>
                  <div className="md:col-span-9 px-4 py-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        ['keterampilanKerja', '15.a Keterampilan Kerja'],
                        ['bakatKerja', '15.b Bakat Kerja'],
                        ['temperamenKerja', '15.c Temperamen Kerja'],
                        ['minatKerja', '15.d Minat Kerja'],
                        ['upayaFisik', '15.e Upaya Fisik'],
                        ['kondisiFisik', '15.f Kondisi Fisik'],
                        ['fungsiPekerjaan', '15.g Fungsi Pekerjaan'],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className={`block space-y-1 ${field === 'keterampilanKerja' ? 'sm:col-span-2' : ''}`}
                      >
                        <span className="text-[10px] font-semibold text-slate-500">
                          {label}
                        </span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={draft.syaratJabatan[field]}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              syaratJabatan: {
                                ...prev.syaratJabatan,
                                [field]: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1 border border-slate-300 rounded-md text-slate-800 disabled:bg-slate-50 print:border-0 print:px-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* 16.0 Prestasi Kerja */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    16.0 Prestasi Kerja yang Diharapkan
                  </div>
                  <div className="md:col-span-9 px-4 py-2">
                    <textarea
                      rows={2}
                      disabled={readOnly}
                      aria-label="16.0 Prestasi Kerja yang Diharapkan"
                      value={draft.prestasiKerja}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          prestasiKerja: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-800 leading-relaxed disabled:bg-slate-50 print:border-0 print:px-0 print:resize-none"
                    />
                  </div>
                </div>

                {/* 17.0 Kelas Jabatan */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-3 px-4 py-2.5 bg-slate-50/70 font-semibold text-slate-700 border-b md:border-b-0 md:border-r border-slate-200">
                    17.0 Kelas Jabatan
                  </div>
                  <div className="md:col-span-9 px-4 py-2 flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-700">KL</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      disabled={readOnly}
                      aria-label="17.0 Kelas Jabatan"
                      value={draft.kelasJabatan}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          kelasJabatan: Math.max(
                            1,
                            Math.min(20, Number(e.target.value) || 7)
                          ),
                        }))
                      }
                      className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono font-bold tabular-nums disabled:bg-slate-50 print:border-0 print:px-0"
                    />
                    <span className="text-[11px] text-slate-500">
                      (Terintegrasi langsung dengan kolom KL pada Peta Jabatan &amp; Renbut)
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Print Signature Block */}
          <div className="hidden print:grid grid-cols-2 gap-10 pt-8 text-[11px] text-slate-900">
            <div>
              <p className="text-slate-600">Mengetahui,</p>
              <p className="font-semibold">Kasubag Umum dan Kepegawaian</p>
              <div className="h-14" />
              <p className="font-bold underline">
                {settings?.namaKasubag || '................................'}
              </p>
              <p className="font-mono text-[10px]">
                NIP. {settings?.nipKasubag || '-'}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Oelamasi, {formatIndoDate(todayIso)}</p>
              <p className="font-semibold">Kepala Dinas Kesehatan, P2KB</p>
              <div className="h-14" />
              <p className="font-bold underline">
                {settings?.namaKadis || '................................'}
              </p>
              <p className="font-mono text-[10px]">
                NIP. {settings?.nipKadis || '-'}
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div className="no-print px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <div>
              <span className="text-[10px] text-slate-500 block">ABK (K)</span>
              <span className="font-mono font-extrabold text-slate-900">
                {totals.pembulatanAbk}{' '}
                <span className="font-normal text-[10px] text-slate-500">
                  ({totals.totalDesimal.toFixed(4)})
                </span>
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Eksisting (B)</span>
              <span className="font-mono font-extrabold text-teal-800">
                {row.eksistingAktif}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Selisih (S)</span>
              <span
                className={`font-mono font-extrabold ${
                  liveSelisih < 0
                    ? 'text-red-700'
                    : liveSelisih > 0
                      ? 'text-teal-700'
                      : 'text-slate-700'
                }`}
              >
                {liveSelisih > 0 ? `+${liveSelisih}` : liveSelisih}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Usulan Formasi</span>
              <span
                className={`font-mono font-extrabold ${
                  liveUsulan > 0 ? 'text-amber-700' : 'text-slate-600'
                }`}
              >
                {liveUsulan}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 bg-white text-teal-800 text-xs font-semibold hover:bg-teal-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Lembar Kerja (.XLSX)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Formulir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              {readOnly ? 'Tutup' : 'Batal'}
            </button>
            {!readOnly && (
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                Simpan &amp; Terapkan ke Peta Jabatan
              </button>
            )}
          </div>
        </div>
      </form>

      <datalist id="anjab-ws-jabatan-list">
        {Array.from(new Set([...OFFICIAL_ANJAB_JABATAN_NAMES, ...jabatanOptions])).map((jab) => (
          <option key={jab} value={jab} />
        ))}
      </datalist>
    </div>
  );
};

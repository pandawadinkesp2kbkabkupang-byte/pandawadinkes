import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Database,
  Download,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppState,
  ArticleItem,
  GalleryItem,
  UserAccount,
  UserRole,
} from '../../types';
import { ASSETS } from '../../data/seed';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from '../../data/units';
import {
  DATABASE_ANJAB_ASLI_ENTRIES,
  OFFICIAL_ANJAB_DECREE_REF,
  REKAP_PETA_JABATAN_SHEETS,
} from '../../data/databaseAnjabAsli';
import { formatIndoDate } from '../../utils/calculations';
import { exportCsvFile } from '../../utils/csvExport';
import { exportJsonBackup, parseJsonBackup } from '../../utils/storage';

import { Cloud, UploadCloud } from 'lucide-react';
import { StaffAccessRecord } from '../../firebase/sync';

interface PengaturanCmsViewProps {
  state: AppState;
  currentUser: UserAccount;
  cloudMode?: boolean;
  cloudInitialized?: boolean | null;
  cloudMigrating?: boolean;
  staffAccessList?: StaffAccessRecord[];
  onAddStaffAccess?: (input: {
    email: string;
    nama: string;
    jabatan: string;
    nip: string;
    role: UserRole;
    aktif: boolean;
    assignedUnit?: string;
  }) => Promise<void>;
  onToggleStaffAccess?: (rec: StaffAccessRecord) => Promise<void>;
  onDeleteStaffAccess?: (id: string) => Promise<void>;
  onPushLocalToCloud?: () => Promise<void>;
  onConnectGoogleCloud?: () => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddUser: (user: UserAccount) => void;
  onUpdateUserUnit?: (id: string, assignedUnit?: string) => void;
  onToggleUser: (id: string) => void;
  onDeleteUser: (id: string) => void;
  onAddArticle: (art: ArticleItem) => void;
  onDeleteArticle: (id: string) => void;
  onAddGallery: (item: GalleryItem) => void;
  onDeleteGallery: (id: string) => void;
  onRestoreState: (next: AppState) => void;
  onResetState: () => void;
  onToast: (msg: string) => void;
}

type AdminTab = 'log' | 'backup' | 'users' | 'cms' | 'instansi';

export const PengaturanCmsView: React.FC<PengaturanCmsViewProps> = ({
  state,
  currentUser,
  cloudMode = false,
  cloudInitialized = null,
  cloudMigrating = false,
  staffAccessList = [],
  onAddStaffAccess,
  onToggleStaffAccess,
  onDeleteStaffAccess,
  onPushLocalToCloud,
  onConnectGoogleCloud,
  onUpdateSettings,
  onAddUser,
  onUpdateUserUnit,
  onToggleUser,
  onDeleteUser,
  onAddArticle,
  onDeleteArticle,
  onAddGallery,
  onDeleteGallery,
  onRestoreState,
  onResetState,
  onToast,
}) => {
  const [tab, setTab] = useState<AdminTab>('log');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // User creation form
  const [uName, setUName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uPass, setUPass] = useState('');
  const [uRole, setURole] = useState<UserRole>('admin_kepegawaian');
  const [uJabatan, setUJabatan] = useState('Staf Kepegawaian');
  const [uUnit, setUUnit] = useState('ALL');
  // Cloud Google email access form
  const [gEmail, setGEmail] = useState('');
  const [gName, setGName] = useState('');
  const [gJabatan, setGJabatan] = useState('Operator Kepegawaian');
  const [gRole, setGRole] = useState<UserRole>('admin_kepegawaian');
  const [gUnit, setGUnit] = useState('ALL');
  const [migrating, setMigrating] = useState(false);

  // CMS Article form
  const [artTitle, setArtTitle] = useState('');
  const [artCat, setArtCat] = useState('Informasi ASN');
  const [artSummary, setArtSummary] = useState('');

  // CMS Gallery form
  const [galTitle, setGalTitle] = useState('');
  const [galLoc, setGalLoc] = useState('Oelamasi, Kabupaten Kupang');

  // Audit Log search & filters
  const [logSearch, setLogSearch] = useState('');
  const [logModule, setLogModule] = useState('ALL');
  const [logRole, setLogRole] = useState<'ALL' | UserRole>('ALL');

  // Guarded Reset Modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Settings form draft
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>(state.settings);

  const uniqueLogModules = useMemo(
    () => Array.from(new Set(state.activityLogs.map((l) => l.modul))).sort(),
    [state.activityLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return state.activityLogs.filter((log) => {
      if (logModule !== 'ALL' && log.modul !== logModule) return false;
      if (logRole !== 'ALL' && log.role !== logRole) return false;
      if (!q) return true;
      return (
        log.modul.toLowerCase().includes(q) ||
        log.aksi.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.pengguna.toLowerCase().includes(q)
      );
    });
  }, [state.activityLogs, logSearch, logModule, logRole]);

  const handleExportLogCsv = () => {
    exportCsvFile(
      `Log_Audit_PANDAWA_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Waktu (ISO)', 'Pengguna', 'Peran', 'Modul', 'Aksi', 'Rincian'],
      filteredLogs.map((l) => [l.waktu, l.pengguna, l.role, l.modul, l.aksi, l.detail])
    );
    onToast(`Log audit (${filteredLogs.length} baris) berhasil diekspor.`);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const next = await parseJsonBackup(file);
      onRestoreState(next);
      onToast(`Database berhasil dipulihkan (${next.employees.length} pegawai).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memulihkan JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full">
        {(
          [
            ['log', 'Log Aktivitas', Activity],
            ['backup', 'Backup & Restore', Database],
            ['users', 'Manajemen Akun', UserCog],
            ['cms', 'CMS Halaman Depan', Newspaper],
            ['instansi', 'Penandatangan & Ticker', RotateCcw],
          ] as [AdminTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === id ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* LOG AKTIVITAS */}
      {tab === 'log' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pusat Pemberitahuan &amp; Log Aktivitas Lintas-Menu ({filteredLogs.length}/{state.activityLogs.length})
              </h3>
              <p className="text-xs text-slate-500">Rekam jejak otomatis hingga 500 aktivitas perubahan data pegawai, SK, cuti, ABK, dan KGB.</p>
            </div>
            <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Cari pengguna, aksi..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-44 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <select
                aria-label="Filter modul log"
                value={logModule}
                onChange={(e) => setLogModule(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="ALL">Semua Modul</option>
                {uniqueLogModules.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <select
                aria-label="Filter peran log"
                value={logRole}
                onChange={(e) => setLogRole(e.target.value as 'ALL' | UserRole)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="ALL">Semua Peran</option>
                <option value="super_admin">Super Admin</option>
                <option value="admin_kepegawaian">Admin Kepegawaian</option>
                <option value="keuangan">Sub Bag Keuangan</option>
                <option value="pimpinan">Pimpinan</option>
              </select>
              <button
                type="button"
                onClick={handleExportLogCsv}
                disabled={filteredLogs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor (.CSV)
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {filteredLogs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/60">
                <div>
                  <p className="font-semibold text-slate-900">
                    {log.modul} · <span className="text-teal-800">{log.aksi}</span>
                  </p>
                  <p className="text-slate-600 mt-0.5">{log.detail}</p>
                </div>
                <div className="text-left sm:text-right text-[11px] text-slate-500 shrink-0">
                  <p className="font-medium text-slate-700">{log.pengguna}</p>
                  <p className="font-mono tabular-nums">{log.waktu.replace('T', ' ').slice(0, 16)}</p>
                </div>
              </div>
            ))}
            {filteredLogs.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                Tidak ada log aktivitas yang sesuai dengan filter pencarian.
              </div>
            )}
          </div>
        </section>
      )}

      {/* BACKUP & RESTORE JSON */}
      {tab === 'backup' && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Unduh Backup Database JSON</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mengekspor seluruh Master Pegawai ({state.employees.length}), Peta Jabatan ABK ({state.abkPositions.length}),
              Cuti, Mutasi, KGB, Artikel, dan Log dalam satu berkas JSON utuh. Acuan resmi bawaan:{' '}
              {DATABASE_ANJAB_ASLI_ENTRIES.length} formasi Anjab-ABK &amp; {REKAP_PETA_JABATAN_SHEETS.length} sheet rekap ({OFFICIAL_ANJAB_DECREE_REF}).
            </p>
            <button
              type="button"
              onClick={() => {
                exportJsonBackup(state);
                onToast('Berkas backup JSON berhasil diunduh.');
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Download className="w-4 h-4" />
              Unduh Backup (.JSON)
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Pulihkan (Restore) dari JSON</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Unggah berkas cadangan JSON PANDAWA-DINKESP2KB untuk memulihkan basis data saat ini secara aman.
            </p>
            <input ref={restoreInputRef} type="file" accept=".json" className="hidden" onChange={handleRestoreFile} />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50"
            >
              <Upload className="w-4 h-4" />
              Unggah Berkas JSON
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Pulihkan Data Acuan</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Kembalikan basis data 36 unit kerja Kabupaten Kupang ke data acuan instansi{cloudMode ? ' (perangkat & cloud)' : ''}.
            </p>
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setShowResetModal(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
            >
              <RotateCcw className="w-4 h-4" />
              Pulihkan Data Acuan
            </button>
          </div>

          <div className="md:col-span-3 bg-teal-950 text-white rounded-xl p-6 space-y-4 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-teal-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-teal-800 text-amber-300 flex items-center justify-center font-bold">
                  ☁️
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Panduan Sinkronisasi Real-Time Lintas Perangkat</h3>
                  <p className="text-xs text-teal-200">Teknologi Google Cloud Firestore Live `onSnapshot`</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${cloudMode ? 'bg-teal-800 text-amber-300 border border-teal-600' : 'bg-amber-950 text-amber-300 border border-amber-800'}`}>
                <span className={`w-2 h-2 rounded-full ${cloudMode ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                {cloudMode ? 'Cloud Realtime Aktif (Multi-Perangkat)' : 'Mode Lokal (Belum Terhubung Cloud)'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-teal-100 leading-relaxed">
              <div className="bg-teal-900/60 p-4 rounded-lg border border-teal-800/80 space-y-1.5">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <span>1.</span> Masuk dengan Akun Google
                </p>
                <p className="text-teal-200">
                  Gunakan tombol <strong className="text-white">Masuk Ruang Kerja</strong> dan pilih akun Google yang telah didaftarkan oleh Super Admin di menu Manajemen Akun.
                </p>
              </div>
              <div className="bg-teal-900/60 p-4 rounded-lg border border-teal-800/80 space-y-1.5">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <span>2.</span> Perubahan Langsung Seragam
                </p>
                <p className="text-teal-200">
                  Setiap pembaruan data pegawai, formasi ABK, cuti, mutasi, atau KGB di satu komputer akan langsung tampil di semua perangkat (Dinas, Labkesda, Puskesmas) seketika.
                </p>
              </div>
              <div className="bg-teal-900/60 p-4 rounded-lg border border-teal-800/80 space-y-1.5">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <span>3.</span> Tanpa Tombol Refresh Manual
                </p>
                <p className="text-teal-200">
                  Berkat kanal komunikasi real-time, layar perangkat lain otomatis memperbarui data tanpa operator perlu melakukan muat ulang halaman.
                </p>
              </div>
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('pandawa_dinkesp2kb_state_v2');
                    sessionStorage.clear();
                  } catch (e) {}
                  window.location.reload();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-800 hover:bg-teal-700 text-amber-300 border border-teal-600 text-xs font-bold transition-colors"
              >
                🔄 Sinkronisasi Paksa / Bersihkan Cache Perangkat Ini
              </button>
            </div>
          </div>

          {currentUser.role === 'super_admin' && (
            <div className={`md:col-span-3 border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cloudMode ? 'bg-teal-50/70 border-teal-200' : 'bg-amber-50/80 border-amber-300'}`}>
              <div className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 ${cloudMode ? 'bg-teal-700' : 'bg-amber-600'}`}>
                  <Cloud className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-950">
                    {!cloudMode
                      ? 'Sinkronisasi Penuh ke Server Cloud (Belum Terhubung)'
                      : cloudInitialized === true
                        ? 'Sinkronisasi Penuh ke Server Cloud (Aktif)'
                        : 'Sinkronisasi Data ke Server Cloud Siap Dijalankan'}
                  </h4>
                  <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                    {!cloudMode
                      ? 'Hubungkan akun Google Super Admin (pandawadinkesp2kbkabkupang@gmail.com) agar seluruh basis data terhubung dan tersinkronisasi secara permanen ke server cloud.'
                      : cloudInitialized === true
                        ? `Basis data cloud sudah terhubung dan tersinkron lintas perangkat (${state.employees.length} pegawai, ${state.abkPositions.length} formasi ABK). Anda dapat menyinkronkan ulang seluruh data kapan saja bila diperlukan.`
                        : `Unggah seluruh basis data saat ini (${state.employees.length} pegawai, ${state.abkPositions.length} formasi ABK, artikel, galeri, dan pengaturan) ke server cloud agar otomatis tampil seragam di semua perangkat Dinas Kesehatan & 26 Puskesmas.`}
                  </p>
                </div>
              </div>
              {cloudMode && onPushLocalToCloud ? (
                <button
                  type="button"
                  disabled={migrating || cloudMigrating}
                  onClick={async () => {
                    setMigrating(true);
                    try {
                      await onPushLocalToCloud();
                    } finally {
                      setMigrating(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <UploadCloud className="w-4 h-4" />
                  {migrating || cloudMigrating ? 'Mengunggah...' : 'Unggah & Sinkronkan ke Cloud'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onConnectGoogleCloud?.()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  <Cloud className="w-4 h-4" />
                  Hubungkan Google (Cloud)
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* MANAJEMEN AKUN */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Daftar Pengguna Multi-Role ({state.users.length})</h3>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {state.users.map((u) => {
                const unitLabel =
                  u.role === 'super_admin' || !u.assignedUnit || u.assignedUnit === 'ALL'
                    ? 'Semua 36 Unit'
                    : u.assignedUnit;
                return (
                  <div key={u.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{u.nama}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {u.username} · {u.role} · {u.jabatan}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${
                            unitLabel === 'Semua 36 Unit'
                              ? 'border-slate-200 bg-slate-50 text-slate-600'
                              : 'border-teal-200 bg-teal-50 text-teal-800'
                          }`}
                        >
                          Cakupan: {unitLabel}
                        </span>
                        {u.role !== 'super_admin' && onUpdateUserUnit && (
                          <select
                            aria-label={`Atur cakupan unit untuk ${u.username}`}
                            value={u.assignedUnit || 'ALL'}
                            onChange={(e) =>
                              onUpdateUserUnit(
                                u.id,
                                e.target.value === 'ALL' ? undefined : e.target.value
                              )
                            }
                            className="px-2 py-0.5 border border-slate-300 rounded text-[11px] bg-white text-slate-700 max-w-[220px]"
                          >
                            <option value="ALL">Akses Semua 36 Unit</option>
                            <optgroup label="Dinas Kesehatan Induk (9 Unit)">
                              {DINKES_UNITS.map((unit) => (
                                <option key={unit.id} value={unit.name}>{unit.name}</option>
                              ))}
                            </optgroup>
                            <optgroup label="UPTD Labkesda">
                              {UNITS.filter((unit) => unit.cluster === 'LABKESDA').map((unit) => (
                                <option key={unit.id} value={unit.name}>{unit.name}</option>
                              ))}
                            </optgroup>
                            <optgroup label="26 UPTD Puskesmas">
                              {PUSKESMAS_UNITS.map((unit) => (
                                <option key={unit.id} value={unit.name}>{unit.name}</option>
                              ))}
                            </optgroup>
                          </select>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={u.id === currentUser.id}
                        onClick={() => onToggleUser(u.id)}
                        title={u.id === currentUser.id ? 'Anda tidak dapat menonaktifkan akun yang sedang dipakai' : undefined}
                        className={`px-3 py-1 rounded-md border text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed ${
                          u.aktif ? 'border-teal-300 bg-teal-50 text-teal-800' : 'border-slate-300 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.id === currentUser.id ? 'Sedang Aktif' : u.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(u.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                          aria-label={`Hapus akun ${u.username}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!uName.trim() || !uUsername.trim()) return;
              const scopedUnit = uRole === 'super_admin' || uUnit === 'ALL' ? undefined : uUnit;
              onAddUser({
                id: `usr-${Date.now()}`,
                nama: uName.trim(),
                username: uUsername.trim().toLowerCase(),
                password: uPass || '123',
                nip: '-',
                jabatan: uJabatan,
                role: uRole,
                aktif: true,
                assignedUnit: scopedUnit,
              });
              setUName('');
              setUUsername('');
              setUUnit('ALL');
            }}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
          >
            <h4 className="text-sm font-bold text-slate-900">Tambah Akun Baru</h4>
            <input type="text" required placeholder="Nama Lengkap" value={uName} onChange={(e) => setUName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" required placeholder="Username" value={uUsername} onChange={(e) => setUUsername(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            <input type="text" required placeholder="Kata Sandi" value={uPass} onChange={(e) => setUPass(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Jabatan" value={uJabatan} onChange={(e) => setUJabatan(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Peran Akses</label>
              <select
                value={uRole}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setURole(nextRole);
                  if (nextRole === 'super_admin') setUUnit('ALL');
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="super_admin">Super Admin</option>
                <option value="admin_kepegawaian">Admin Kepegawaian</option>
                <option value="keuangan">Sub Bag Keuangan</option>
                <option value="pimpinan">Pimpinan</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cakupan Unit Kerja / Instansi
              </label>
              <select
                aria-label="Cakupan unit kerja akun"
                disabled={uRole === 'super_admin'}
                value={uRole === 'super_admin' ? 'ALL' : uUnit}
                onChange={(e) => setUUnit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="ALL">Akses Semua 36 Unit (Dinas &amp; Puskesmas)</option>
                <optgroup label="Dinas Kesehatan Induk (9 Unit)">
                  {DINKES_UNITS.map((unit) => (
                    <option key={unit.id} value={unit.name}>{unit.name}</option>
                  ))}
                </optgroup>
                <optgroup label="UPTD Labkesda">
                  {UNITS.filter((unit) => unit.cluster === 'LABKESDA').map((unit) => (
                    <option key={unit.id} value={unit.name}>{unit.name}</option>
                  ))}
                </optgroup>
                <optgroup label="26 UPTD Puskesmas">
                  {PUSKESMAS_UNITS.map((unit) => (
                    <option key={unit.id} value={unit.name}>{unit.name}</option>
                  ))}
                </optgroup>
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {uRole === 'super_admin'
                  ? 'Super Admin selalu memiliki akses penuh seluruh unit.'
                  : 'Jika dipilih 1 unit, pengguna hanya dapat memfilter dan mengedit data unit tersebut saja.'}
              </p>
            </div>
            <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800">
              <Plus className="w-3.5 h-3.5" />
              Simpan Akun Pengguna
            </button>
          </form>

          {currentUser.role === 'super_admin' && !cloudMode && (
            <div className="lg:col-span-12 bg-amber-50/80 border border-amber-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Cloud className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-950">Izin Login Google Lintas Perangkat</h4>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Hubungkan akun Google Super Admin (<span className="font-mono font-semibold">pandawadinkesp2kbkabkupang@gmail.com</span>) terlebih dahulu agar Anda dapat mendaftarkan email Google operator bidang &amp; 26 Puskesmas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onConnectGoogleCloud?.()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Cloud className="w-4 h-4" />
                Hubungkan Google (Cloud)
              </button>
            </div>
          )}

          {cloudMode && onAddStaffAccess && (
            <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200">
              <div className="lg:col-span-8 bg-white border border-teal-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-teal-100 bg-teal-50/60 flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-teal-700 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-teal-950">
                      Izin Login Google Lintas Perangkat ({staffAccessList.length})
                    </h3>
                    <p className="text-[11px] text-teal-800">
                      Operator yang didaftarkan email Google-nya di sini dapat masuk dari perangkat mana pun dan mengakses data cloud sesuai perannya.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                    <div>
                      <p className="font-semibold text-slate-900">Maryati (Super Admin Utama)</p>
                      <p className="text-[11px] text-slate-500 font-mono">pandawadinkesp2kbkabkupang@gmail.com · super_admin</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md border border-teal-300 bg-teal-50 text-teal-800 text-[11px] font-semibold">
                      Aktif Permanen
                    </span>
                  </div>
                  {staffAccessList.map((rec) => {
                    const scopeLabel =
                      rec.role === 'super_admin' || !rec.assignedUnit || rec.assignedUnit === 'ALL'
                        ? 'Semua 36 Unit'
                        : rec.assignedUnit;
                    return (
                      <div key={rec.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{rec.nama}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {rec.email} · {rec.role} · {rec.jabatan}
                          </p>
                          <span
                            className={`mt-1 inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${
                              scopeLabel === 'Semua 36 Unit'
                                ? 'border-slate-200 bg-slate-50 text-slate-600'
                                : 'border-teal-200 bg-teal-50 text-teal-800'
                            }`}
                          >
                            Cakupan: {scopeLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onToggleStaffAccess?.(rec)}
                            className={`px-3 py-1 rounded-md border text-xs font-semibold ${
                              rec.aktif ? 'border-teal-300 bg-teal-50 text-teal-800' : 'border-slate-300 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {rec.aktif ? 'Aktif' : 'Nonaktif'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStaffAccess?.(rec.id)}
                            className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                            aria-label={`Hapus izin ${rec.email}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {staffAccessList.length === 0 && (
                    <div className="px-5 py-6 text-center text-xs text-slate-500">
                      Belum ada operator tambahan. Tambahkan email Google staf di formulir sebelah kanan.
                    </div>
                  )}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!gEmail.trim() || !gName.trim()) return;
                  const scopedUnit = gRole === 'super_admin' || gUnit === 'ALL' ? '' : gUnit;
                  await onAddStaffAccess({
                    email: gEmail.trim().toLowerCase(),
                    nama: gName.trim(),
                    jabatan: gJabatan.trim() || 'Operator',
                    nip: '-',
                    role: gRole,
                    aktif: true,
                    assignedUnit: scopedUnit,
                  });
                  setGEmail('');
                  setGName('');
                  setGUnit('ALL');
                }}
                className="lg:col-span-4 bg-white border border-teal-200 rounded-xl p-5 space-y-3 text-xs h-fit"
              >
                <h4 className="text-sm font-bold text-teal-950">Daftarkan Email Google Staf</h4>
                <input
                  type="email"
                  required
                  placeholder="operator@gmail.com"
                  value={gEmail}
                  onChange={(e) => setGEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="text"
                  required
                  placeholder="Nama Lengkap Operator"
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Jabatan"
                  value={gJabatan}
                  onChange={(e) => setGJabatan(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <select
                  value={gRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setGRole(nextRole);
                    if (nextRole === 'super_admin') setGUnit('ALL');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="admin_kepegawaian">Admin Kepegawaian</option>
                  <option value="keuangan">Sub Bag Keuangan</option>
                  <option value="pimpinan">Pimpinan (Baca Saja)</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <select
                  aria-label="Cakupan unit kerja akun Google"
                  disabled={gRole === 'super_admin'}
                  value={gRole === 'super_admin' ? 'ALL' : gUnit}
                  onChange={(e) => setGUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="ALL">Akses Semua 36 Unit (Dinas &amp; Puskesmas)</option>
                  <optgroup label="Dinas Kesehatan Induk (9 Unit)">
                    {DINKES_UNITS.map((unit) => (
                      <option key={unit.id} value={unit.name}>{unit.name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="UPTD Labkesda">
                    {UNITS.filter((unit) => unit.cluster === 'LABKESDA').map((unit) => (
                      <option key={unit.id} value={unit.name}>{unit.name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="26 UPTD Puskesmas">
                    {PUSKESMAS_UNITS.map((unit) => (
                      <option key={unit.id} value={unit.name}>{unit.name}</option>
                    ))}
                  </optgroup>
                </select>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Simpan Izin Google
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* CMS HALAMAN DEPAN */}
      {tab === 'cms' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Artikel Slider Halaman Depan ({state.articles.length})</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!artTitle.trim()) return;
                onAddArticle({
                  id: `art-${Date.now()}`,
                  judul: artTitle.trim(),
                  ringkasan: artSummary.trim() || 'Informasi resmi kepegawaian Dinas Kesehatan P2KB Kabupaten Kupang.',
                  isi: artSummary.trim() || 'Informasi resmi kepegawaian Dinas Kesehatan P2KB Kabupaten Kupang.',
                  kategori: artCat,
                  tanggal: new Date().toISOString().slice(0, 10),
                  penulis: currentUser.nama,
                  gambar: ASSETS.articleDigitalHr,
                });
                setArtTitle('');
                setArtSummary('');
              }}
              className="space-y-2.5 text-xs pb-4 border-b border-slate-100"
            >
              <input type="text" required placeholder="Judul artikel baru..." value={artTitle} onChange={(e) => setArtTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Kategori" value={artCat} onChange={(e) => setArtCat(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
                <button type="submit" className="rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800">Tambah Artikel</button>
              </div>
              <textarea placeholder="Ringkasan informasi..." rows={2} value={artSummary} onChange={(e) => setArtSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </form>
            <div className="divide-y divide-slate-100 text-xs">
              {state.articles.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{a.judul}</p>
                    <p className="text-[11px] text-slate-500">{a.kategori} · {formatIndoDate(a.tanggal)}</p>
                  </div>
                  <button type="button" onClick={() => onDeleteArticle(a.id)} className="p-1 text-slate-400 hover:text-red-700" aria-label="Hapus artikel">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Galeri Dokumentasi Kegiatan ({state.gallery.length})</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!galTitle.trim()) return;
                onAddGallery({
                  id: `gal-${Date.now()}`,
                  judul: galTitle.trim(),
                  lokasi: galLoc,
                  tanggal: new Date().toISOString().slice(0, 10),
                  kategori: 'Kegiatan',
                  gambar: ASSETS.galleryRakor,
                });
                setGalTitle('');
              }}
              className="space-y-2.5 text-xs pb-4 border-b border-slate-100"
            >
              <input type="text" required placeholder="Judul dokumentasi..." value={galTitle} onChange={(e) => setGalTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Lokasi kegiatan" value={galLoc} onChange={(e) => setGalLoc(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
                <button type="submit" className="rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800">Tambah Galeri</button>
              </div>
            </form>
            <div className="divide-y divide-slate-100 text-xs">
              {state.gallery.map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{g.judul}</p>
                    <p className="text-[11px] text-slate-500">{g.lokasi} · {formatIndoDate(g.tanggal)}</p>
                  </div>
                  <button type="button" onClick={() => onDeleteGallery(g.id)} className="p-1 text-slate-400 hover:text-red-700" aria-label="Hapus galeri">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* INSTANSI & RUNNING TEXT */}
      {tab === 'instansi' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateSettings(settingsDraft);
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4 text-xs"
        >
          <h3 className="text-sm font-bold text-slate-900">Pengaturan Pejabat Penandatangan &amp; Running Text</h3>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Running Text Halaman Depan</label>
            <textarea
              rows={3}
              value={settingsDraft.runningText}
              onChange={(e) => setSettingsDraft((s) => ({ ...s, runningText: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Kepala Dinas</label>
              <input type="text" value={settingsDraft.namaKadis} onChange={(e) => setSettingsDraft((s) => ({ ...s, namaKadis: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIP Kepala Dinas</label>
              <input type="text" value={settingsDraft.nipKadis} onChange={(e) => setSettingsDraft((s) => ({ ...s, nipKadis: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Kasubag Umpeg</label>
              <input type="text" value={settingsDraft.namaKasubag} onChange={(e) => setSettingsDraft((s) => ({ ...s, namaKasubag: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIP Kasubag Umpeg</label>
              <input type="text" value={settingsDraft.nipKasubag} onChange={(e) => setSettingsDraft((s) => ({ ...s, nipKasubag: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Bendahara Gaji</label>
              <input type="text" value={settingsDraft.namaBendahara} onChange={(e) => setSettingsDraft((s) => ({ ...s, namaBendahara: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIP Bendahara Gaji</label>
              <input type="text" value={settingsDraft.nipBendahara} onChange={(e) => setSettingsDraft((s) => ({ ...s, nipBendahara: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800">
            Simpan Pengaturan
          </button>
        </form>
      )}

      {/* Guarded Reset Data Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-md rounded-2xl border border-red-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-800">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Konfirmasi Pemulihan Data Acuan</h3>
                  <p className="text-[11px] text-red-700">Mencegah penghapusan tidak disengaja</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="p-1 text-red-700 hover:bg-red-100 rounded-lg"
                aria-label="Tutup dialog konfirmasi reset"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Tindakan ini akan mengganti seluruh data saat ini (<strong>{state.employees.length}</strong> pegawai,
                ABK, Cuti, Mutasi, dan KGB) kembali ke data acuan instansi. Disarankan mengunduh backup JSON terlebih dahulu.
              </p>
              <button
                type="button"
                onClick={() => {
                  exportJsonBackup(state);
                  onToast('Berkas backup JSON berhasil diunduh.');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Backup JSON Dulu
              </button>
              <div>
                <label className="block font-medium text-slate-700 mb-1.5">
                  Ketik <span className="font-mono font-bold text-red-700">RESET DATA</span> untuk konfirmasi:
                </label>
                <input
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET DATA"
                  className="w-full px-3 py-2 border border-red-300 rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-red-500/20"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 font-semibold hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={resetConfirmText.trim().toUpperCase() !== 'RESET DATA'}
                  onClick={() => {
                    setShowResetModal(false);
                    setResetConfirmText('');
                    onResetState();
                  }}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Konfirmasi Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

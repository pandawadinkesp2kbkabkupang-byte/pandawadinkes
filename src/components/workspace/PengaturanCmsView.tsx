import React, { useRef, useState } from 'react';
import {
  Activity,
  Database,
  Download,
  Newspaper,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  UserCog,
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
import { formatIndoDate } from '../../utils/calculations';
import { exportJsonBackup, parseJsonBackup } from '../../utils/storage';

interface PengaturanCmsViewProps {
  state: AppState;
  currentUser: UserAccount;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddUser: (user: UserAccount) => void;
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
  onUpdateSettings,
  onAddUser,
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
  const [uPass, setUPass] = useState('123');
  const [uRole, setURole] = useState<UserRole>('admin_kepegawaian');
  const [uJabatan, setUJabatan] = useState('Staf Kepegawaian');

  // CMS Article form
  const [artTitle, setArtTitle] = useState('');
  const [artCat, setArtCat] = useState('Informasi ASN');
  const [artSummary, setArtSummary] = useState('');

  // CMS Gallery form
  const [galTitle, setGalTitle] = useState('');
  const [galLoc, setGalLoc] = useState('Oelamasi, Kabupaten Kupang');

  // Settings form draft
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>(state.settings);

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
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Pusat Pemberitahuan &amp; Log Aktivitas Lintas-Menu ({state.activityLogs.length})
            </h3>
            <p className="text-xs text-slate-500">Rekam jejak otomatis setiap perubahan data pegawai, SK, cuti, ABK, dan KGB.</p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {state.activityLogs.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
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
              Cuti, Mutasi, KGB, Artikel, dan Log dalam satu berkas JSON utuh.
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
              Unggah berkas cadangan JSON PANDAWA-DINKESP2KB untuk mengganti state lokal saat ini secara aman.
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
            <h3 className="text-sm font-bold text-slate-900">Reset Data Awal</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Kembalikan LocalStorage ke data awal simulasi 36 unit kerja Kabupaten Kupang.
            </p>
            <button
              type="button"
              onClick={onResetState}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
            >
              <RotateCcw className="w-4 h-4" />
              Reset ke Data Standar
            </button>
          </div>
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
              {state.users.map((u) => (
                <div key={u.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{u.nama}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {u.username} · {u.role} · {u.jabatan}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleUser(u.id)}
                      className={`px-3 py-1 rounded-md border text-xs font-semibold ${
                        u.aktif ? 'border-teal-300 bg-teal-50 text-teal-800' : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {u.aktif ? 'Aktif' : 'Nonaktif'}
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
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!uName.trim() || !uUsername.trim()) return;
              onAddUser({
                id: `usr-${Date.now()}`,
                nama: uName.trim(),
                username: uUsername.trim().toLowerCase(),
                password: uPass || '123',
                nip: '-',
                jabatan: uJabatan,
                role: uRole,
                aktif: true,
              });
              setUName('');
              setUUsername('');
            }}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
          >
            <h4 className="text-sm font-bold text-slate-900">Tambah Akun Baru</h4>
            <input type="text" required placeholder="Nama Lengkap" value={uName} onChange={(e) => setUName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" required placeholder="Username" value={uUsername} onChange={(e) => setUUsername(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            <input type="text" placeholder="Kata Sandi" value={uPass} onChange={(e) => setUPass(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <input type="text" placeholder="Jabatan" value={uJabatan} onChange={(e) => setUJabatan(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <select value={uRole} onChange={(e) => setURole(e.target.value as UserRole)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              <option value="super_admin">Super Admin</option>
              <option value="admin_kepegawaian">Admin Kepegawaian</option>
              <option value="keuangan">Sub Bag Keuangan</option>
              <option value="pimpinan">Pimpinan</option>
            </select>
            <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800">
              <Plus className="w-3.5 h-3.5" />
              Simpan Akun
            </button>
          </form>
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
    </div>
  );
};

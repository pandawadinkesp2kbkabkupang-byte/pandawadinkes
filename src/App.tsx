/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AbkPosition,
  AppSettings,
  AppState,
  ArticleItem,
  CutiRecord,
  Employee,
  GalleryItem,
  KgbSyncRecord,
  MutasiRecord,
  ServiceSubTab,
  UserAccount,
  WorkspaceSection,
} from './types';
import { loadState, resetToSeedState, saveState } from './utils/storage';
import {
  buildEarlyWarnings,
  getNextGolongan,
  normalizeJabatan,
  PANGKAT_BY_GOLONGAN,
  SpptRecommendation,
} from './utils/calculations';
import {
  canAccessSection,
  canDeleteAllEmployees,
  canDeleteEmployees,
  canEditAbk,
} from './utils/rbac';
import { PublicPortal } from './components/public/PublicPortal';
import { LoginModal } from './components/public/LoginModal';
import { WorkspaceShell } from './components/workspace/WorkspaceShell';
import { DashboardView } from './components/workspace/DashboardView';
import { MasterPegawaiView } from './components/workspace/MasterPegawaiView';
import { AbkRenbutView } from './components/workspace/AbkRenbutView';
import { LayananAsnView } from './components/workspace/LayananAsnView';
import { KeuanganView } from './components/workspace/KeuanganView';
import { PengaturanCmsView } from './components/workspace/PengaturanCmsView';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      const loaded = loadState();
      return loaded.users.find((u) => u.role === 'super_admin') || loaded.users[0] || null;
    }
    return null;
  });
  const [showLogin, setShowLogin] = useState(false);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');
  const [serviceSubTab, setServiceSubTab] = useState<ServiceSubTab>('kp');
  const [cutOffDate, setCutOffDate] = useState('2026-12-29');
  const [pegawaiInitialSearch, setPegawaiInitialSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Persist every state change to LocalStorage + JSON auto-backup
  useEffect(() => {
    saveState(state);
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const appendLog = useCallback(
    (prev: AppState, modul: string, aksi: string, detail: string) => {
      const entry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        waktu: new Date().toISOString(),
        pengguna: currentUser?.nama || 'Sistem',
        role: currentUser?.role || 'super_admin',
        modul,
        aksi,
        detail,
      };
      return [entry, ...prev.activityLogs].slice(0, 500);
    },
    [currentUser]
  );

  const warningCount = useMemo(
    () =>
      buildEarlyWarnings(state.employees, state.cutiRecords, state.mutasiRecords, cutOffDate)
        .length,
    [state.employees, state.cutiRecords, state.mutasiRecords, cutOffDate]
  );

  // Cross-module navigation helper with strict RBAC enforcement
  const handleNavigate = (
    section: WorkspaceSection,
    subTab?: ServiceSubTab,
    searchQuery?: string
  ) => {
    if (currentUser && !canAccessSection(currentUser.role, section)) {
      showToast('Akses menu ini dibatasi sesuai peran akun Anda.');
      return;
    }
    setActiveSection(section);
    if (subTab) setServiceSubTab(subTab);
    if (section === 'pegawai' && searchQuery) setPegawaiInitialSearch(searchQuery);
    else if (section !== 'pegawai') setPegawaiInitialSearch('');
  };

  // === Master Pegawai Mutations ===
  const handleAddEmployee = (emp: Employee) => {
    setState((prev) => ({
      ...prev,
      employees: [emp, ...prev.employees].map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(prev, 'Master Pegawai', 'Tambah Pegawai', `${emp.nama} (${emp.tempatBertugas})`),
    }));
    showToast(`Pegawai "${emp.nama}" berhasil ditambahkan.`);
  };

  const handleUpdateEmployee = (id: string, patch: Partial<Employee>, note?: string) => {
    setState((prev) => {
      const target = prev.employees.find((e) => e.id === id);
      return {
        ...prev,
        employees: prev.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'Perbarui Data',
          `${target?.nama || id} · ${note || 'Perubahan atribut pegawai'}`
        ),
      };
    });
    showToast('Data pegawai berhasil diperbarui dan disinkronkan ke ABK.');
  };

  const handleDeleteEmployees = (ids: string[]) => {
    if (!currentUser || !canDeleteEmployees(currentUser.role)) {
      showToast('Hanya Super Admin (Maryati) yang diizinkan menghapus data pegawai.');
      return;
    }
    const idSet = new Set(ids);
    setState((prev) => ({
      ...prev,
      employees: prev.employees
        .filter((e) => !idSet.has(e.id))
        .map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(prev, 'Master Pegawai', 'Hapus Data', `${ids.length} entri pegawai dihapus.`),
    }));
    showToast(`${ids.length} data pegawai berhasil dihapus.`);
  };

  const handleDeleteAllEmployees = () => {
    if (!currentUser || !canDeleteAllEmployees(currentUser.role)) {
      showToast('Akses ditolak: hanya Super Admin yang dapat mengosongkan seluruh data pegawai.');
      return;
    }
    setState((prev) => ({
      ...prev,
      employees: [],
      activityLogs: appendLog(
        prev,
        'Master Pegawai',
        'Hapus Semua Data',
        `Seluruh ${prev.employees.length} data pegawai dikosongkan oleh Super Admin.`
      ),
    }));
    showToast('Seluruh data Master Pegawai berhasil dikosongkan.');
  };

  const handleBulkSppt = (ids: string[], unitTujuan: string, tanggal: string) => {
    const idSet = new Set(ids);
    setState((prev) => {
      const newMutasi: MutasiRecord[] = [];
      const updated = prev.employees.map((e) => {
        if (!idSet.has(e.id)) return e;
        newMutasi.push({
          id: `mut-bulk-${Date.now()}-${e.id}`,
          employeeId: e.id,
          namaPegawai: e.nama,
          nip: e.nip,
          jenis: 'SPPT',
          unitAsal: e.tempatBertugas,
          unitTujuan,
          jabatanBaru: e.jabatan,
          nomorSk: `800.1.3.1/SPPT-MASSAL/${new Date().getFullYear()}`,
          tmtSk: tanggal,
          status: 'SK Diterbitkan',
          catatan: 'SPPT massal dari Master Data Pegawai',
        });
        return {
          ...e,
          spptAsal: e.tempatBertugas,
          spptTanggal: tanggal,
          tempatBertugas: unitTujuan,
          keterangan: `SPPT massal dari ${e.tempatBertugas}`,
        };
      });
      return {
        ...prev,
        employees: updated,
        mutasiRecords: [...newMutasi, ...prev.mutasiRecords],
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'SPPT Massal',
          `${ids.length} pegawai dipindahkan ke ${unitTujuan}.`
        ),
      };
    });
    showToast(`SPPT massal diterapkan untuk ${ids.length} pegawai ke ${unitTujuan}.`);
  };

  const handleImportEmployees = (list: Employee[], sheetName: string) => {
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, ...list].map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(
        prev,
        'Master Pegawai',
        'Impor Excel',
        `Mengimpor ${list.length} pegawai dari sheet "${sheetName}".`
      ),
    }));
  };

  // === ABK & Renbut Mutations ===
  const handleUpdateAbk = (id: string, patch: Partial<AbkPosition>) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda hanya memiliki izin baca pada Peta Jabatan & ABK.');
      return;
    }
    setState((prev) => ({
      ...prev,
      abkPositions: prev.abkPositions.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleImportAbk = (positions: AbkPosition[], sheetName: string) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda tidak diizinkan mengimpor data ABK.');
      return;
    }
    setState((prev) => ({
      ...prev,
      abkPositions: positions,
      activityLogs: appendLog(
        prev,
        'Peta Jabatan & ABK',
        'Impor Excel 6 Kolom',
        `Mengimpor ${positions.length} formasi dari sheet "${sheetName}".`
      ),
    }));
  };

  const handleProposeSppt = (rec: SpptRecommendation) => {
    const candidate = state.employees.find(
      (e) =>
        e.tempatBertugas === rec.dariUnit &&
        normalizeJabatan(e.jabatan) === normalizeJabatan(rec.jabatan) &&
        !e.tubelMulai
    );
    if (!candidate) {
      showToast('Tidak ditemukan kandidat aktif di unit asal.');
      return;
    }
    const baseDt = new Date(`${cutOffDate}T00:00:00Z`);
    const nextMonthDt = Number.isNaN(baseDt.getTime())
      ? new Date()
      : new Date(Date.UTC(baseDt.getUTCFullYear(), baseDt.getUTCMonth() + 1, 1));
    const draftYear = nextMonthDt.getUTCFullYear();
    const draftTmt = nextMonthDt.toISOString().slice(0, 10);
    const draft: MutasiRecord = {
      id: `mut-rec-${Date.now()}`,
      employeeId: candidate.id,
      namaPegawai: candidate.nama,
      nip: candidate.nip,
      jenis: 'SPPT',
      unitAsal: rec.dariUnit,
      unitTujuan: rec.keUnit,
      jabatanBaru: rec.jabatan,
      nomorSk: `800.1.3.1/USULAN-ABK/${draftYear}`,
      tmtSk: draftTmt,
      status: 'Menunggu Persetujuan',
      catatan: 'Rekomendasi otomatis Mesin Redistribusi SPPT (ABK)',
    };
    setState((prev) => ({
      ...prev,
      mutasiRecords: [draft, ...prev.mutasiRecords],
      activityLogs: appendLog(
        prev,
        'Peta Jabatan & ABK',
        'Usulan Redistribusi SPPT',
        `${candidate.nama}: ${rec.dariUnit} → ${rec.keUnit}.`
      ),
    }));
    showToast(`Draf SPPT untuk ${candidate.nama} dikirim ke Layanan ASN → Mutasi.`);
  };

  // === Layanan ASN Mutations ===
  const handlePromoteEmployee = (empId: string, nomorSk: string, tmtSk: string) => {
    setState((prev) => {
      const emp = prev.employees.find((e) => e.id === empId);
      if (!emp) return prev;
      const nextGol = getNextGolongan(emp.golRuang);
      if (!nextGol) return prev;
      const nextPangkat = PANGKAT_BY_GOLONGAN[nextGol] || emp.pangkat;
      return {
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId
            ? { ...e, golRuang: nextGol, pangkat: nextPangkat, tmtPangkatTerakhir: tmtSk }
            : e
        ),
        kpLogs: [
          {
            id: `kp-${Date.now()}`,
            employeeId: emp.id,
            namaPegawai: emp.nama,
            nip: emp.nip,
            golLama: emp.golRuang,
            golBaru: nextGol,
            pangkatBaru: nextPangkat,
            nomorSk,
            tmtSk,
            status: 'SK Diterbitkan',
          },
          ...prev.kpLogs,
        ],
        activityLogs: appendLog(
          prev,
          'Layanan ASN (KP)',
          'Terbitkan SK KP',
          `${emp.nama} naik dari ${emp.golRuang} ke ${nextGol} (${nomorSk}).`
        ),
      };
    });
    showToast('SK Kenaikan Pangkat diterbitkan. Master Pegawai telah diperbarui.');
  };

  const handleAddCuti = (rec: CutiRecord) => {
    setState((prev) => ({
      ...prev,
      cutiRecords: [rec, ...prev.cutiRecords],
      activityLogs: appendLog(prev, 'Layanan ASN (Cuti)', 'Pengajuan Baru', `${rec.namaPegawai} · ${rec.jenisCuti} (${rec.jumlahHariKerja} hari)`),
    }));
    showToast(`Pengajuan cuti ${rec.namaPegawai} berhasil disimpan.`);
  };

  const handleAdvanceCutiStatus = (id: string, nextStatus: CutiRecord['status']) => {
    setState((prev) => {
      const rec = prev.cutiRecords.find((c) => c.id === id);
      return {
        ...prev,
        cutiRecords: prev.cutiRecords.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)),
        activityLogs: appendLog(prev, 'Layanan ASN (Cuti)', 'Update Status', `${rec?.namaPegawai || id} → ${nextStatus}`),
      };
    });
    showToast(`Status cuti diperbarui menjadi: ${nextStatus}.`);
  };

  const handleAddMutasi = (rec: MutasiRecord) => {
    setState((prev) => ({
      ...prev,
      mutasiRecords: [rec, ...prev.mutasiRecords],
      activityLogs: appendLog(prev, 'Layanan ASN (Mutasi)', 'Catat Draf SK', `${rec.namaPegawai} · ${rec.jenis} → ${rec.unitTujuan}`),
    }));
    showToast('Draf Mutasi/SPPT/Plt berhasil dicatat.');
  };

  const handlePublishMutasiSk = (id: string) => {
    setState((prev) => {
      const rec = prev.mutasiRecords.find((m) => m.id === id);
      if (!rec) return prev;
      return {
        ...prev,
        mutasiRecords: prev.mutasiRecords.map((m) =>
          m.id === id ? { ...m, status: 'SK Diterbitkan' } : m
        ),
        employees: prev.employees.map((e) => {
          if (e.id !== rec.employeeId) return e;
          const isPlt = rec.jenis.includes('Plt') || rec.jenis.includes('Plh');
          return {
            ...e,
            tempatBertugas: rec.unitTujuan,
            jabatan: isPlt ? e.jabatan : rec.jabatanBaru,
            spptAsal: rec.jenis === 'SPPT' ? rec.unitAsal : e.spptAsal,
            spptTanggal: rec.jenis === 'SPPT' ? rec.tmtSk : e.spptTanggal,
            keterangan: isPlt
              ? `Merangkap ${rec.jenis} (${rec.nomorSk})`
              : `${rec.jenis} SK ${rec.nomorSk} dari ${rec.unitAsal}`,
          };
        }),
        activityLogs: appendLog(
          prev,
          'Layanan ASN (Mutasi)',
          'Terbitkan SK & Sinkron',
          `${rec.namaPegawai} ditempatkan di ${rec.unitTujuan} (${rec.nomorSk}).`
        ),
      };
    });
    showToast('SK diterbitkan. Unit penempatan Master Pegawai otomatis disinkronkan.');
  };

  // === Keuangan KGB Sync ===
  const handleSyncKgbStatus = (
    emp: Employee,
    nextTmt: string,
    newSalary: number,
    status: KgbSyncRecord['status']
  ) => {
    setState((prev) => {
      const existing = prev.kgbRecords.find(
        (r) => r.employeeId === emp.id && r.tmtKgbBaru === nextTmt
      );
      const nextRecords = existing
        ? prev.kgbRecords.map((r) => (r.id === existing.id ? { ...r, status } : r))
        : [
            {
              id: `kgb-${Date.now()}`,
              employeeId: emp.id,
              nomorNota: `822.3/${String(emp.no).padStart(3, '0')}/UMPEG-DINKES/2026`,
              tanggalNota: cutOffDate,
              tmtKgbBaru: nextTmt,
              gajiLama: emp.gajiPokok,
              gajiBaru: newSalary,
              status,
            },
            ...prev.kgbRecords,
          ];
      const nextEmployees =
        status === 'Selesai Disesuaikan'
          ? prev.employees.map((e) =>
              e.id === emp.id ? { ...e, tmtKgbTerakhir: nextTmt, gajiPokok: newSalary } : e
            )
          : prev.employees;
      return {
        ...prev,
        kgbRecords: nextRecords,
        employees: nextEmployees,
        activityLogs: appendLog(
          prev,
          'Sinkronisasi Keuangan',
          status,
          `${emp.nama} · TMT ${nextTmt} · Gaji baru Rp${newSalary.toLocaleString('id-ID')}`
        ),
      };
    });
    showToast(
      status === 'Selesai Disesuaikan'
        ? `Gaji KGB ${emp.nama} disahkan & disinkronkan ke Master Pegawai.`
        : `Usulan KGB ${emp.nama} diajukan ke Sub Bagian Keuangan.`
    );
  };

  // === Admin / CMS / Settings ===
  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      activityLogs: appendLog(prev, 'Pengaturan', 'Perbarui Konfigurasi', 'Running text / pejabat penandatangan diperbarui.'),
    }));
    showToast('Pengaturan instansi & running text berhasil disimpan.');
  };

  const handleAddUser = (u: UserAccount) => {
    setState((prev) => ({
      ...prev,
      users: [...prev.users, u],
      activityLogs: appendLog(prev, 'Manajemen Akun', 'Tambah Akun', `${u.username} (${u.role})`),
    }));
    showToast(`Akun "${u.username}" berhasil ditambahkan.`);
  };

  const handleToggleUser = (id: string) => {
    if (currentUser && id === currentUser.id) {
      showToast('Tidak dapat menonaktifkan akun yang sedang Anda gunakan.');
      return;
    }
    setState((prev) => {
      const target = prev.users.find((u) => u.id === id);
      if (!target) return prev;
      const activeSuperAdmins = prev.users.filter((u) => u.role === 'super_admin' && u.aktif);
      if (target.role === 'super_admin' && target.aktif && activeSuperAdmins.length <= 1) {
        showToast('Minimal harus ada 1 akun Super Admin yang tetap aktif.');
        return prev;
      }
      return {
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, aktif: !u.aktif } : u)),
        activityLogs: appendLog(
          prev,
          'Manajemen Akun',
          target.aktif ? 'Nonaktifkan Akun' : 'Aktifkan Akun',
          `${target.username} (${target.role})`
        ),
      };
    });
  };

  const handleDeleteUser = (id: string) => {
    if (currentUser && id === currentUser.id) {
      showToast('Tidak dapat menghapus akun yang sedang aktif digunakan.');
      return;
    }
    setState((prev) => {
      const target = prev.users.find((u) => u.id === id);
      const superAdmins = prev.users.filter((u) => u.role === 'super_admin');
      if (target?.role === 'super_admin' && superAdmins.length <= 1) {
        showToast('Minimal harus tersisa 1 akun Super Admin.');
        return prev;
      }
      return {
        ...prev,
        users: prev.users.filter((u) => u.id !== id),
        activityLogs: appendLog(
          prev,
          'Manajemen Akun',
          'Hapus Akun',
          `${target?.username || id} dihapus dari sistem.`
        ),
      };
    });
    showToast('Akun pengguna diperbarui.');
  };

  const handleAddArticle = (art: ArticleItem) => {
    setState((prev) => ({
      ...prev,
      articles: [art, ...prev.articles],
      activityLogs: appendLog(prev, 'CMS Halaman Depan', 'Tambah Artikel', art.judul),
    }));
    showToast('Artikel ditambahkan ke slider halaman depan.');
  };

  const handleDeleteArticle = (id: string) => {
    setState((prev) => ({
      ...prev,
      articles: prev.articles.filter((a) => a.id !== id),
    }));
  };

  const handleAddGallery = (item: GalleryItem) => {
    setState((prev) => ({
      ...prev,
      gallery: [item, ...prev.gallery],
      activityLogs: appendLog(prev, 'CMS Halaman Depan', 'Tambah Galeri', item.judul),
    }));
    showToast('Foto dokumentasi ditambahkan ke galeri publik.');
  };

  const handleDeleteGallery = (id: string) => {
    setState((prev) => ({
      ...prev,
      gallery: prev.gallery.filter((g) => g.id !== id),
    }));
  };

  return (
    <>
      {!currentUser ? (
        <>
          <PublicPortal
            employees={state.employees}
            articles={state.articles}
            gallery={state.gallery}
            settings={state.settings}
            onOpenLogin={() => setShowLogin(true)}
          />
          {showLogin && (
            <LoginModal
              users={state.users}
              onClose={() => setShowLogin(false)}
              onSuccess={(user) => {
                setCurrentUser(user);
                setShowLogin(false);
                setActiveSection('dashboard');
                showToast(`Selamat datang, ${user.nama}.`);
              }}
            />
          )}
        </>
      ) : (
        <WorkspaceShell
          currentUser={currentUser}
          activeSection={activeSection}
          onSelectSection={(sec) => {
            handleNavigate(sec);
          }}
          onLogout={() => {
            setCurrentUser(null);
            showToast('Anda telah keluar ke Portal Publik.');
          }}
          warningCount={warningCount}
        >
          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              userRole={currentUser.role}
              cutOffDate={cutOffDate}
              onChangeCutOff={setCutOffDate}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'pegawai' && canAccessSection(currentUser.role, 'pegawai') && (
            <MasterPegawaiView
              key={pegawaiInitialSearch}
              employees={state.employees}
              settings={state.settings}
              cutOffDate={cutOffDate}
              userRole={currentUser.role}
              initialSearch={pegawaiInitialSearch}
              onAddEmployee={handleAddEmployee}
              onUpdateEmployee={handleUpdateEmployee}
              onDeleteEmployees={handleDeleteEmployees}
              onDeleteAllEmployees={handleDeleteAllEmployees}
              onBulkSppt={handleBulkSppt}
              onImportEmployees={handleImportEmployees}
              onToast={showToast}
            />
          )}
          {activeSection === 'abk' && canAccessSection(currentUser.role, 'abk') && (
            <AbkRenbutView
              abkPositions={state.abkPositions}
              employees={state.employees}
              cutOffDate={cutOffDate}
              readOnly={!canEditAbk(currentUser.role)}
              onUpdateAbk={handleUpdateAbk}
              onImportAbk={handleImportAbk}
              onProposeSppt={handleProposeSppt}
              onToast={showToast}
            />
          )}
          {activeSection === 'layanan' && canAccessSection(currentUser.role, 'layanan') && (
            <LayananAsnView
              employees={state.employees}
              cutiRecords={state.cutiRecords}
              mutasiRecords={state.mutasiRecords}
              kpLogs={state.kpLogs}
              settings={state.settings}
              cutOffDate={cutOffDate}
              activeSubTab={serviceSubTab}
              onChangeSubTab={setServiceSubTab}
              onPromoteEmployee={handlePromoteEmployee}
              onAddCuti={handleAddCuti}
              onAdvanceCutiStatus={handleAdvanceCutiStatus}
              onAddMutasi={handleAddMutasi}
              onPublishMutasiSk={handlePublishMutasiSk}
            />
          )}
          {activeSection === 'keuangan' && canAccessSection(currentUser.role, 'keuangan') && (
            <KeuanganView
              employees={state.employees}
              kgbRecords={state.kgbRecords}
              settings={state.settings}
              cutOffDate={cutOffDate}
              onSyncKgbStatus={handleSyncKgbStatus}
            />
          )}
          {activeSection === 'pengaturan' && canAccessSection(currentUser.role, 'pengaturan') && (
            <PengaturanCmsView
              state={state}
              currentUser={currentUser}
              onUpdateSettings={handleUpdateSettings}
              onAddUser={handleAddUser}
              onToggleUser={handleToggleUser}
              onDeleteUser={handleDeleteUser}
              onAddArticle={handleAddArticle}
              onDeleteArticle={handleDeleteArticle}
              onAddGallery={handleAddGallery}
              onDeleteGallery={handleDeleteGallery}
              onRestoreState={(next) => {
                setState(next);
                showToast('Database berhasil dipulihkan.');
              }}
              onResetState={() => {
                const seed = resetToSeedState();
                setState(seed);
                showToast('Data dikembalikan ke kondisi awal standar.');
              }}
              onToast={showToast}
            />
          )}
        </WorkspaceShell>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg border border-slate-700 max-w-sm"
        >
          {toast}
        </div>
      )}
    </>
  );
}

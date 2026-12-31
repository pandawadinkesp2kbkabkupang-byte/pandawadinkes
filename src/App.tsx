/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  getScopedUnit,
  isUnitAllowed,
  scopeStateForUser,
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

import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, testConnectionSentinel } from './firebase/config';
import { isQuotaError } from './firebase/errors';
import { PublicSummary } from './firebase/publicSummary';
import {
  deleteArticleFromCloud,
  deleteEmployeesBatchFromCloud,
  deleteGalleryFromCloud,
  deleteStaffAccessFromCloud,
  pushFullStateToCloud,
  replaceAllAbkInCloud,
  resolveGoogleUser,
  saveSettingsToCloud,
  StaffAccessRecord,
  subscribePublicPortal,
  subscribeWorkspaceData,
  syncPublicSummaryToCloud,
  toggleStaffAccessInCloud,
  updateEmployeeKgbOnlyInCloud,
  upsertAbkToCloud,
  upsertArticleToCloud,
  upsertCutiToCloud,
  upsertEmployeesBatchToCloud,
  upsertEmployeeToCloud,
  upsertGalleryToCloud,
  upsertKgbToCloud,
  upsertKpToCloud,
  upsertMutasiBatchToCloud,
  upsertMutasiToCloud,
  upsertStaffAccessToCloud,
  writeActivityLogToCloud,
} from './firebase/sync';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      const loaded = loadState();
      return loaded.users.find((u) => u.role === 'super_admin') || loaded.users[0] || null;
    }
    return null;
  });
  const [authMode, setAuthMode] = useState<'local' | 'cloud'>('local');
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudInitialized, setCloudInitialized] = useState<boolean | null>(null);
  const cloudInitializedRef = useRef<boolean | null>(null);
  const [cloudMigrating, setCloudMigrating] = useState(false);
  const [publicSummary, setPublicSummary] = useState<PublicSummary | null>(null);
  const [staffAccessList, setStaffAccessList] = useState<StaffAccessRecord[]>([]);
  const [showLogin, setShowLogin] = useState(false);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');
  const [serviceSubTab, setServiceSubTab] = useState<ServiceSubTab>('kp');
  const [cutOffDate, setCutOffDate] = useState('2026-12-29');
  const [pegawaiInitialSearch, setPegawaiInitialSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Persist every state change to LocalStorage + JSON auto-backup cache
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Startup Firestore connectivity validation + public non-PII portal sync
  useEffect(() => {
    testConnectionSentinel();
    const unsubPublic = subscribePublicPortal({
      onSummary: (summary) => setPublicSummary(summary),
      onSettings: (settingsPatch) =>
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            ...Object.fromEntries(
              Object.entries(settingsPatch).filter(([, v]) => v !== undefined)
            ),
          },
        })),
      onArticles: (articles) => setState((prev) => ({ ...prev, articles })),
      onGallery: (gallery) => setState((prev) => ({ ...prev, gallery })),
    });
    return unsubPublic;
  }, []);

  // Auth readiness gate for Google Sign-In session restoration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && fbUser.emailVerified) {
        setFirebaseUid(fbUser.uid);
        try {
          const account = await resolveGoogleUser(fbUser);
          if (account) {
            setCurrentUser(account);
            setAuthMode('cloud');
          }
        } catch {
          // Stay on public portal if user is disabled/unregistered
        }
      } else {
        setFirebaseUid(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  }, []);

  const reportCloudError = useCallback(
    (err: unknown) => {
      if (isQuotaError(err)) {
        showToast('Kuota harian database cloud tercapai. Data tetap aman di cache lokal sampai kuota reset besok.');
        return;
      }
      console.error('Cloud sync error:', err);
      showToast('Gagal menyinkronkan ke server cloud. Periksa koneksi atau izin akses akun Anda.');
    },
    [showToast]
  );

  const isCloud = authMode === 'cloud' && Boolean(firebaseUid);
  const cloudRole = currentUser?.role;
  const cloudUid = firebaseUid;

  const handleConnectGoogleCloud = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const account = await resolveGoogleUser(cred.user);
      if (!account) {
        await signOut(auth);
        showToast(
          `Email ${cred.user.email || ''} belum terdaftar. Gunakan akun Super Admin (pandawadinkesp2kbkabkupang@gmail.com) atau minta akses di Manajemen Akun.`
        );
        return;
      }
      setFirebaseUid(cred.user.uid);
      setCurrentUser(account);
      setAuthMode('cloud');
      showToast(`Terhubung ke Cloud sebagai ${account.nama}. Sekarang Anda dapat mengunggah data ke Cloud.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        showToast('Login Google dibatalkan.');
      } else if (msg.includes('popup-blocked')) {
        showToast('Pop-up login Google diblokir browser. Izinkan pop-up lalu klik ulang.');
      } else {
        showToast('Gagal menghubungkan akun Google. Silakan coba lagi.');
      }
    }
  }, [showToast]);

  // Live RBAC-scoped Firestore workspace sync (strictly gated on authReady & cloud login)
  useEffect(() => {
    if (!authReady || authMode !== 'cloud' || !cloudUid || !cloudRole) return;
    const unsub = subscribeWorkspaceData(cloudRole, {
      onInitializedMeta: (initialized) => {
        cloudInitializedRef.current = initialized;
        setCloudInitialized(initialized);
      },
      onEmployees: (employees) =>
        setState((prev) => ({
          ...prev,
          employees:
            cloudInitializedRef.current === false && employees.length === 0
              ? prev.employees
              : employees,
        })),
      onAbk: (abkPositions) =>
        setState((prev) => ({
          ...prev,
          abkPositions:
            cloudInitializedRef.current === false && abkPositions.length === 0
              ? prev.abkPositions
              : abkPositions,
        })),
      onCuti: (cutiRecords) =>
        setState((prev) => ({
          ...prev,
          cutiRecords:
            cloudInitializedRef.current === false && cutiRecords.length === 0
              ? prev.cutiRecords
              : cutiRecords,
        })),
      onMutasi: (mutasiRecords) =>
        setState((prev) => ({
          ...prev,
          mutasiRecords:
            cloudInitializedRef.current === false && mutasiRecords.length === 0
              ? prev.mutasiRecords
              : mutasiRecords,
        })),
      onKp: (kpLogs) =>
        setState((prev) => ({
          ...prev,
          kpLogs:
            cloudInitializedRef.current === false && kpLogs.length === 0 ? prev.kpLogs : kpLogs,
        })),
      onKgb: (kgbRecords) =>
        setState((prev) => ({
          ...prev,
          kgbRecords:
            cloudInitializedRef.current === false && kgbRecords.length === 0
              ? prev.kgbRecords
              : kgbRecords,
        })),
      onSettings: (settingsPatch) =>
        setState((prev) => ({ ...prev, settings: { ...prev.settings, ...settingsPatch } })),
      onActivityLogs: (activityLogs) =>
        setState((prev) => ({
          ...prev,
          activityLogs:
            cloudInitializedRef.current === false && activityLogs.length === 0
              ? prev.activityLogs
              : activityLogs,
        })),
      onStaffAccess: (list) => setStaffAccessList(list),
      onSyncError: reportCloudError,
    });
    return unsub;
  }, [authReady, authMode, cloudUid, cloudRole, reportCloudError]);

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
      if (isCloud) {
        void writeActivityLogToCloud(entry).catch(reportCloudError);
      }
      return [entry, ...prev.activityLogs].slice(0, 500);
    },
    [currentUser, isCloud, reportCloudError]
  );

  const handlePushLocalToCloud = async () => {
    if (!isCloud || currentUser?.role !== 'super_admin') return;
    setCloudMigrating(true);
    try {
      await pushFullStateToCloud(state, true);
      cloudInitializedRef.current = true;
      setCloudInitialized(true);
      showToast('Seluruh data berhasil diunggah ke server cloud dan kini sinkron di semua perangkat.');
    } catch (err) {
      reportCloudError(err);
    } finally {
      setCloudMigrating(false);
    }
  };

  const scopedUnit = useMemo(() => getScopedUnit(currentUser), [currentUser]);
  const scopedState = useMemo(
    () => (currentUser ? scopeStateForUser(state, currentUser) : state),
    [state, currentUser]
  );

  const warningCount = useMemo(
    () =>
      buildEarlyWarnings(
        scopedState.employees,
        scopedState.cutiRecords,
        scopedState.mutasiRecords,
        cutOffDate
      ).length,
    [scopedState.employees, scopedState.cutiRecords, scopedState.mutasiRecords, cutOffDate]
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
    const safeEmp = scopedUnit ? { ...emp, tempatBertugas: scopedUnit } : emp;
    const nextEmployees = [safeEmp, ...state.employees].map((e, i) => ({ ...e, no: i + 1 }));
    setState((prev) => ({
      ...prev,
      employees: [safeEmp, ...prev.employees].map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(prev, 'Master Pegawai', 'Tambah Pegawai', `${safeEmp.nama} (${safeEmp.tempatBertugas})`),
    }));
    if (isCloud) {
      void upsertEmployeeToCloud({ ...safeEmp, no: 1 })
        .then(() => syncPublicSummaryToCloud(nextEmployees))
        .catch(reportCloudError);
    }
    showToast(`Pegawai "${safeEmp.nama}" berhasil ditambahkan.`);
  };

  const handleUpdateEmployee = (id: string, patch: Partial<Employee>, note?: string) => {
    const targetBefore = state.employees.find((e) => e.id === id);
    if (!targetBefore) return;
    if (scopedUnit && !isUnitAllowed(currentUser, targetBefore.tempatBertugas)) {
      showToast(`Akses ditolak: Anda hanya dapat mengubah pegawai di ${scopedUnit}.`);
      return;
    }
    const safePatch = scopedUnit ? { ...patch, tempatBertugas: scopedUnit } : patch;
    const nextEmployees = state.employees.map((e) => (e.id === id ? { ...e, ...safePatch } : e));
    const updatedTarget = nextEmployees.find((e) => e.id === id);
    setState((prev) => {
      const target = prev.employees.find((e) => e.id === id);
      return {
        ...prev,
        employees: prev.employees.map((e) => (e.id === id ? { ...e, ...safePatch } : e)),
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'Perbarui Data',
          `${target?.nama || id} · ${note || 'Perubahan atribut pegawai'}`
        ),
      };
    });
    if (isCloud && updatedTarget && targetBefore) {
      void upsertEmployeeToCloud(updatedTarget)
        .then(() => syncPublicSummaryToCloud(nextEmployees))
        .catch(reportCloudError);
    }
    showToast('Data pegawai berhasil diperbarui dan disinkronkan ke ABK.');
  };

  const handleDeleteEmployees = (ids: string[]) => {
    if (!currentUser || !canDeleteEmployees(currentUser.role)) {
      showToast('Hanya Super Admin (Maryati) yang diizinkan menghapus data pegawai.');
      return;
    }
    const idSet = new Set(ids);
    const nextEmployees = state.employees
      .filter((e) => !idSet.has(e.id))
      .map((e, i) => ({ ...e, no: i + 1 }));
    setState((prev) => ({
      ...prev,
      employees: prev.employees
        .filter((e) => !idSet.has(e.id))
        .map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(prev, 'Master Pegawai', 'Hapus Data', `${ids.length} entri pegawai dihapus.`),
    }));
    if (isCloud) {
      void deleteEmployeesBatchFromCloud(ids)
        .then(() => syncPublicSummaryToCloud(nextEmployees))
        .catch(reportCloudError);
    }
    showToast(`${ids.length} data pegawai berhasil dihapus.`);
  };

  const handleDeleteAllEmployees = () => {
    if (!currentUser || !canDeleteAllEmployees(currentUser.role)) {
      showToast('Akses ditolak: hanya Super Admin yang dapat mengosongkan seluruh data pegawai.');
      return;
    }
    const idsToDelete = state.employees.map((e) => e.id);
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
    if (isCloud) {
      void deleteEmployeesBatchFromCloud(idsToDelete)
        .then(() => syncPublicSummaryToCloud([]))
        .catch(reportCloudError);
    }
    showToast('Seluruh data Master Pegawai berhasil dikosongkan.');
  };

  const handleBulkSppt = (ids: string[], unitTujuan: string, tanggal: string) => {
    if (scopedUnit) {
      showToast(`Akses ditolak: perpindahan SPPT lintas unit hanya oleh Super Admin.`);
      return;
    }
    const idSet = new Set(ids);
    const newMutasi: MutasiRecord[] = [];
    const updatedEmployees = state.employees.map((e) => {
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
    setState((prev) => ({
      ...prev,
      employees: updatedEmployees,
      mutasiRecords: [...newMutasi, ...prev.mutasiRecords],
      activityLogs: appendLog(
        prev,
        'Master Pegawai',
        'SPPT Massal',
        `${ids.length} pegawai dipindahkan ke ${unitTujuan}.`
      ),
    }));
    if (isCloud) {
      const changedEmps = updatedEmployees.filter((e) => idSet.has(e.id));
      void Promise.all([
        upsertEmployeesBatchToCloud(changedEmps),
        upsertMutasiBatchToCloud(newMutasi),
        syncPublicSummaryToCloud(updatedEmployees),
      ]).catch(reportCloudError);
    }
    showToast(`SPPT massal diterapkan untuk ${ids.length} pegawai ke ${unitTujuan}.`);
  };

  const handleImportEmployees = (list: Employee[], sheetName: string) => {
    const allowedList = scopedUnit
      ? list.filter((e) => isUnitAllowed(currentUser, e.tempatBertugas))
      : list;
    const skippedOtherUnit = list.length - allowedList.length;
    if (allowedList.length === 0) {
      showToast(`Impor dibatalkan: tidak ada baris pegawai milik ${scopedUnit}.`);
      return;
    }
    const merged = [...state.employees, ...allowedList].map((e, i) => ({ ...e, no: i + 1 }));
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, ...allowedList].map((e, i) => ({ ...e, no: i + 1 })),
      activityLogs: appendLog(
        prev,
        'Master Pegawai',
        'Impor Excel',
        `Mengimpor ${allowedList.length} pegawai dari sheet "${sheetName}"${skippedOtherUnit > 0 ? ` (${skippedOtherUnit} baris unit lain dilewati)` : ''}.`
      ),
    }));
    if (skippedOtherUnit > 0) {
      showToast(`${allowedList.length} pegawai ${scopedUnit} diimpor (${skippedOtherUnit} baris unit lain dilewati).`);
    }
    if (isCloud) {
      const startNo = state.employees.length + 1;
      const toUpload = allowedList.map((e, i) => ({ ...e, no: startNo + i }));
      void upsertEmployeesBatchToCloud(toUpload)
        .then(() => syncPublicSummaryToCloud(merged))
        .catch(reportCloudError);
    }
  };

  // === ABK & Renbut Mutations ===
  const handleUpdateAbk = (id: string, patch: Partial<AbkPosition>) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda hanya memiliki izin baca pada Peta Jabatan & ABK.');
      return;
    }
    const existing = state.abkPositions.find((p) => p.id === id);
    if (!existing) return;
    if (scopedUnit && !isUnitAllowed(currentUser, existing.unitName)) {
      showToast(`Akses ditolak: Anda hanya dapat mengubah ABK milik ${scopedUnit}.`);
      return;
    }
    const safePatch = scopedUnit ? { ...patch, unitName: scopedUnit } : patch;
    setState((prev) => ({
      ...prev,
      abkPositions: prev.abkPositions.map((p) => (p.id === id ? { ...p, ...safePatch } : p)),
    }));
    if (isCloud && existing) {
      void upsertAbkToCloud({ ...existing, ...safePatch }).catch(reportCloudError);
    }
  };

  const handleImportAbk = (positions: AbkPosition[], sheetName: string) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda tidak diizinkan mengimpor data ABK.');
      return;
    }
    const nextPositions = scopedUnit
      ? [
          ...state.abkPositions.filter((p) => !isUnitAllowed(currentUser, p.unitName)),
          ...positions.filter((p) => isUnitAllowed(currentUser, p.unitName)),
        ]
      : positions;
    const importedCount = scopedUnit
      ? positions.filter((p) => isUnitAllowed(currentUser, p.unitName)).length
      : positions.length;
    if (importedCount === 0) {
      showToast(`Impor ABK dibatalkan: tidak ada formasi milik ${scopedUnit}.`);
      return;
    }
    const prevIds = scopedUnit
      ? state.abkPositions.filter((p) => isUnitAllowed(currentUser, p.unitName)).map((p) => p.id)
      : state.abkPositions.map((p) => p.id);
    setState((prev) => ({
      ...prev,
      abkPositions: nextPositions,
      activityLogs: appendLog(
        prev,
        'Peta Jabatan & ABK',
        'Impor Excel 6 Kolom',
        `Mengimpor ${importedCount} formasi dari sheet "${sheetName}".`
      ),
    }));
    if (isCloud) {
      const toUpload = scopedUnit
        ? positions.filter((p) => isUnitAllowed(currentUser, p.unitName))
        : positions;
      void replaceAllAbkInCloud(
        toUpload,
        prevIds,
        currentUser.role === 'super_admin'
      ).catch(reportCloudError);
    }
  };

  const handleProposeSppt = (rec: SpptRecommendation) => {
    if (scopedUnit) {
      showToast('Usulan redistribusi SPPT lintas unit dikelola oleh Admin Dinas / Super Admin.');
      return;
    }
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
    if (isCloud) {
      void upsertMutasiToCloud(draft).catch(reportCloudError);
    }
    showToast(`Draf SPPT untuk ${candidate.nama} dikirim ke Layanan ASN → Mutasi.`);
  };

  // === Layanan ASN Mutations ===
  const handlePromoteEmployee = (empId: string, nomorSk: string, tmtSk: string) => {
    const emp = state.employees.find((e) => e.id === empId);
    if (!emp) return;
    if (scopedUnit && !isUnitAllowed(currentUser, emp.tempatBertugas)) {
      showToast(`Akses ditolak: pegawai berada di luar unit ${scopedUnit}.`);
      return;
    }
    const nextGol = getNextGolongan(emp.golRuang);
    if (!nextGol) return;
    const nextPangkat = PANGKAT_BY_GOLONGAN[nextGol] || emp.pangkat;
    const updatedEmp: Employee = {
      ...emp,
      golRuang: nextGol,
      pangkat: nextPangkat,
      tmtPangkatTerakhir: tmtSk,
    };
    const kpEntry = {
      id: `kp-${Date.now()}`,
      employeeId: emp.id,
      namaPegawai: emp.nama,
      nip: emp.nip,
      golLama: emp.golRuang,
      golBaru: nextGol,
      pangkatBaru: nextPangkat,
      nomorSk,
      tmtSk,
      status: 'SK Diterbitkan' as const,
    };
    const nextEmployees = state.employees.map((e) => (e.id === empId ? updatedEmp : e));
    setState((prev) => ({
      ...prev,
      employees: nextEmployees,
      kpLogs: [kpEntry, ...prev.kpLogs],
      activityLogs: appendLog(
        prev,
        'Layanan ASN (KP)',
        'Terbitkan SK KP',
        `${emp.nama} naik dari ${emp.golRuang} ke ${nextGol} (${nomorSk}).`
      ),
    }));
    if (isCloud) {
      void Promise.all([
        upsertEmployeeToCloud(updatedEmp),
        upsertKpToCloud(kpEntry),
        syncPublicSummaryToCloud(nextEmployees),
      ]).catch(reportCloudError);
    }
    showToast('SK Kenaikan Pangkat diterbitkan. Master Pegawai telah diperbarui.');
  };

  const handleAddCuti = (rec: CutiRecord) => {
    if (scopedUnit && !isUnitAllowed(currentUser, rec.unit)) {
      showToast(`Akses ditolak: pengajuan cuti hanya untuk pegawai ${scopedUnit}.`);
      return;
    }
    setState((prev) => ({
      ...prev,
      cutiRecords: [rec, ...prev.cutiRecords],
      activityLogs: appendLog(prev, 'Layanan ASN (Cuti)', 'Pengajuan Baru', `${rec.namaPegawai} · ${rec.jenisCuti} (${rec.jumlahHariKerja} hari)`),
    }));
    if (isCloud) {
      void upsertCutiToCloud(rec).catch(reportCloudError);
    }
    showToast(`Pengajuan cuti ${rec.namaPegawai} berhasil disimpan.`);
  };

  const handleAdvanceCutiStatus = (id: string, nextStatus: CutiRecord['status']) => {
    const target = state.cutiRecords.find((c) => c.id === id);
    if (!target) return;
    if (scopedUnit && !isUnitAllowed(currentUser, target.unit)) {
      showToast(`Akses ditolak: berkas cuti di luar unit ${scopedUnit}.`);
      return;
    }
    setState((prev) => {
      const rec = prev.cutiRecords.find((c) => c.id === id);
      return {
        ...prev,
        cutiRecords: prev.cutiRecords.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)),
        activityLogs: appendLog(prev, 'Layanan ASN (Cuti)', 'Update Status', `${rec?.namaPegawai || id} → ${nextStatus}`),
      };
    });
    if (isCloud && target) {
      void upsertCutiToCloud({ ...target, status: nextStatus }).catch(reportCloudError);
    }
    showToast(`Status cuti diperbarui menjadi: ${nextStatus}.`);
  };

  const handleAddMutasi = (rec: MutasiRecord) => {
    if (scopedUnit && !isUnitAllowed(currentUser, rec.unitAsal)) {
      showToast(`Akses ditolak: Anda hanya dapat mengusulkan mutasi pegawai dari ${scopedUnit}.`);
      return;
    }
    setState((prev) => ({
      ...prev,
      mutasiRecords: [rec, ...prev.mutasiRecords],
      activityLogs: appendLog(prev, 'Layanan ASN (Mutasi)', 'Catat Draf SK', `${rec.namaPegawai} · ${rec.jenis} → ${rec.unitTujuan}`),
    }));
    if (isCloud) {
      void upsertMutasiToCloud(rec).catch(reportCloudError);
    }
    showToast('Draf Mutasi/SPPT/Plt berhasil dicatat.');
  };

  const handlePublishMutasiSk = (id: string) => {
    const rec = state.mutasiRecords.find((m) => m.id === id);
    if (!rec) return;
    if (scopedUnit && !isUnitAllowed(currentUser, rec.unitAsal)) {
      showToast(`Akses ditolak: penerbitan SK di luar unit ${scopedUnit} dikunci.`);
      return;
    }
    const isPlt = rec.jenis.includes('Plt') || rec.jenis.includes('Plh');
    const updatedMutasi: MutasiRecord = { ...rec, status: 'SK Diterbitkan' };
    const nextEmployees = state.employees.map((e) => {
      if (e.id !== rec.employeeId) return e;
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
    });
    const updatedEmp = nextEmployees.find((e) => e.id === rec.employeeId);
    setState((prev) => ({
      ...prev,
      mutasiRecords: prev.mutasiRecords.map((m) => (m.id === id ? updatedMutasi : m)),
      employees: nextEmployees,
      activityLogs: appendLog(
        prev,
        'Layanan ASN (Mutasi)',
        'Terbitkan SK & Sinkron',
        `${rec.namaPegawai} ditempatkan di ${rec.unitTujuan} (${rec.nomorSk}).`
      ),
    }));
    if (isCloud) {
      const jobs: Promise<unknown>[] = [upsertMutasiToCloud(updatedMutasi)];
      if (updatedEmp) {
        jobs.push(upsertEmployeeToCloud(updatedEmp));
        jobs.push(syncPublicSummaryToCloud(nextEmployees));
      }
      void Promise.all(jobs).catch(reportCloudError);
    }
    showToast('SK diterbitkan. Unit penempatan Master Pegawai otomatis disinkronkan.');
  };

  // === Keuangan KGB Sync ===
  const handleSyncKgbStatus = (
    emp: Employee,
    nextTmt: string,
    newSalary: number,
    status: KgbSyncRecord['status']
  ) => {
    if (scopedUnit && !isUnitAllowed(currentUser, emp.tempatBertugas)) {
      showToast(`Akses ditolak: KGB pegawai di luar unit ${scopedUnit}.`);
      return;
    }
    const existing = state.kgbRecords.find(
      (r) => r.employeeId === emp.id && r.tmtKgbBaru === nextTmt
    );
    const savedKgb: KgbSyncRecord = existing
      ? { ...existing, status }
      : {
          id: `kgb-${Date.now()}`,
          employeeId: emp.id,
          nomorNota: `822.3/${String(emp.no).padStart(3, '0')}/UMPEG-DINKES/${new Date().getFullYear()}`,
          tanggalNota: cutOffDate,
          tmtKgbBaru: nextTmt,
          gajiLama: emp.gajiPokok,
          gajiBaru: newSalary,
          status,
        };
    setState((prev) => {
      const nextRecords = existing
        ? prev.kgbRecords.map((r) => (r.id === existing.id ? savedKgb : r))
        : [savedKgb, ...prev.kgbRecords];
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
    if (isCloud) {
      const jobs: Promise<unknown>[] = [upsertKgbToCloud(savedKgb)];
      if (status === 'Selesai Disesuaikan') {
        jobs.push(updateEmployeeKgbOnlyInCloud(emp.id, nextTmt, newSalary));
      }
      void Promise.all(jobs).catch(reportCloudError);
    }
    showToast(
      status === 'Selesai Disesuaikan'
        ? `Gaji KGB ${emp.nama} disahkan & disinkronkan ke Master Pegawai.`
        : `Usulan KGB ${emp.nama} diajukan ke Sub Bagian Keuangan.`
    );
  };

  // === Admin / CMS / Settings ===
  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    const merged = { ...state.settings, ...patch };
    setState((prev) => ({
      ...prev,
      settings: merged,
      activityLogs: appendLog(prev, 'Pengaturan', 'Perbarui Konfigurasi', 'Running text / pejabat penandatangan diperbarui.'),
    }));
    if (isCloud) {
      void saveSettingsToCloud(merged).catch(reportCloudError);
    }
    showToast('Pengaturan instansi & running text berhasil disimpan.');
  };

  const handleAddUser = (u: UserAccount) => {
    setState((prev) => ({
      ...prev,
      users: [...prev.users, u],
      activityLogs: appendLog(
        prev,
        'Manajemen Akun',
        'Tambah Akun',
        `${u.username} (${u.role})${u.assignedUnit ? ` · ${u.assignedUnit}` : ' · Semua Unit'}`
      ),
    }));
    showToast(`Akun "${u.username}" berhasil ditambahkan${u.assignedUnit ? ` (cakupan: ${u.assignedUnit})` : ''}.`);
  };

  const handleUpdateUserUnit = (id: string, assignedUnit?: string) => {
    setState((prev) => {
      const target = prev.users.find((u) => u.id === id);
      if (!target || target.role === 'super_admin') return prev;
      return {
        ...prev,
        users: prev.users.map((u) =>
          u.id === id ? { ...u, assignedUnit: assignedUnit || undefined } : u
        ),
        activityLogs: appendLog(
          prev,
          'Manajemen Akun',
          'Atur Cakupan Unit',
          `${target.username} → ${assignedUnit || 'Semua 36 Unit'}`
        ),
      };
    });
    showToast(`Cakupan unit akun diperbarui: ${assignedUnit || 'Semua 36 Unit'}.`);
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
    if (isCloud) {
      void upsertArticleToCloud(art).catch(reportCloudError);
    }
    showToast('Artikel ditambahkan ke slider halaman depan.');
  };

  const handleDeleteArticle = (id: string) => {
    setState((prev) => ({
      ...prev,
      articles: prev.articles.filter((a) => a.id !== id),
    }));
    if (isCloud) {
      void deleteArticleFromCloud(id).catch(reportCloudError);
    }
  };

  const handleAddGallery = (item: GalleryItem) => {
    setState((prev) => ({
      ...prev,
      gallery: [item, ...prev.gallery],
      activityLogs: appendLog(prev, 'CMS Halaman Depan', 'Tambah Galeri', item.judul),
    }));
    if (isCloud) {
      void upsertGalleryToCloud(item).catch(reportCloudError);
    }
    showToast('Foto dokumentasi ditambahkan ke galeri publik.');
  };

  const handleDeleteGallery = (id: string) => {
    setState((prev) => ({
      ...prev,
      gallery: prev.gallery.filter((g) => g.id !== id),
    }));
    if (isCloud) {
      void deleteGalleryFromCloud(id).catch(reportCloudError);
    }
  };

  return (
    <>
      {!currentUser ? (
        <>
          <PublicPortal
            employees={state.employees}
            publicSummary={publicSummary}
            articles={state.articles}
            gallery={state.gallery}
            settings={state.settings}
            onOpenLogin={() => setShowLogin(true)}
          />
          {showLogin && (
            <LoginModal
              users={state.users}
              onClose={() => setShowLogin(false)}
              onSuccess={(user, mode = 'local') => {
                setCurrentUser(user);
                setAuthMode(mode);
                if (mode === 'cloud' && auth.currentUser) {
                  setFirebaseUid(auth.currentUser.uid);
                }
                setShowLogin(false);
                setActiveSection('dashboard');
                showToast(
                  mode === 'cloud'
                    ? `Selamat datang, ${user.nama}. Sinkronisasi Cloud aktif.`
                    : `Selamat datang, ${user.nama} (Mode Demo Lokal).`
                );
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
            if (isCloud) {
              void signOut(auth);
            }
            setFirebaseUid(null);
            setAuthMode('local');
            cloudInitializedRef.current = null;
            setCloudInitialized(null);
            setCurrentUser(null);
            showToast('Anda telah keluar ke Portal Publik.');
          }}
          warningCount={warningCount}
        >
          {activeSection === 'dashboard' && (
            <DashboardView
              state={scopedState}
              userRole={currentUser.role}
              assignedUnit={scopedUnit}
              cutOffDate={cutOffDate}
              onChangeCutOff={setCutOffDate}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'pegawai' && canAccessSection(currentUser.role, 'pegawai') && (
            <MasterPegawaiView
              key={`${pegawaiInitialSearch}-${scopedUnit || 'ALL'}`}
              employees={scopedState.employees}
              settings={state.settings}
              cutOffDate={cutOffDate}
              userRole={currentUser.role}
              assignedUnit={scopedUnit}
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
              abkPositions={scopedState.abkPositions}
              employees={scopedState.employees}
              cutOffDate={cutOffDate}
              readOnly={!canEditAbk(currentUser.role)}
              assignedUnit={scopedUnit}
              onUpdateAbk={handleUpdateAbk}
              onImportAbk={handleImportAbk}
              onProposeSppt={handleProposeSppt}
              onToast={showToast}
            />
          )}
          {activeSection === 'layanan' && canAccessSection(currentUser.role, 'layanan') && (
            <LayananAsnView
              employees={scopedState.employees}
              cutiRecords={scopedState.cutiRecords}
              mutasiRecords={scopedState.mutasiRecords}
              kpLogs={scopedState.kpLogs}
              settings={state.settings}
              cutOffDate={cutOffDate}
              assignedUnit={scopedUnit}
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
              employees={scopedState.employees}
              kgbRecords={scopedState.kgbRecords}
              settings={state.settings}
              cutOffDate={cutOffDate}
              assignedUnit={scopedUnit}
              onSyncKgbStatus={handleSyncKgbStatus}
            />
          )}
          {activeSection === 'pengaturan' && canAccessSection(currentUser.role, 'pengaturan') && (
            <PengaturanCmsView
              state={state}
              currentUser={currentUser}
              cloudMode={isCloud}
              cloudInitialized={cloudInitialized}
              cloudMigrating={cloudMigrating}
              staffAccessList={staffAccessList}
              onAddStaffAccess={async (input) => {
                try {
                  await upsertStaffAccessToCloud(input);
                  showToast(
                    `Izin login Google untuk ${input.email} berhasil disimpan${input.assignedUnit ? ` (cakupan: ${input.assignedUnit})` : ''}.`
                  );
                } catch (err) {
                  reportCloudError(err);
                }
              }}
              onToggleStaffAccess={async (rec) => {
                try {
                  await toggleStaffAccessInCloud(rec);
                  showToast(`Status akses ${rec.email} diperbarui.`);
                } catch (err) {
                  reportCloudError(err);
                }
              }}
              onDeleteStaffAccess={async (id) => {
                try {
                  await deleteStaffAccessFromCloud(id);
                  showToast('Izin akses Google dihapus.');
                } catch (err) {
                  reportCloudError(err);
                }
              }}
              onPushLocalToCloud={handlePushLocalToCloud}
              onConnectGoogleCloud={handleConnectGoogleCloud}
              onUpdateSettings={handleUpdateSettings}
              onAddUser={handleAddUser}
              onUpdateUserUnit={handleUpdateUserUnit}
              onToggleUser={handleToggleUser}
              onDeleteUser={handleDeleteUser}
              onAddArticle={handleAddArticle}
              onDeleteArticle={handleDeleteArticle}
              onAddGallery={handleAddGallery}
              onDeleteGallery={handleDeleteGallery}
              onRestoreState={(next) => {
                setState(next);
                if (isCloud && currentUser.role === 'super_admin') {
                  void pushFullStateToCloud(next, true)
                    .then(() => {
                      cloudInitializedRef.current = true;
                      setCloudInitialized(true);
                      showToast('Database lokal & cloud berhasil dipulihkan.');
                    })
                    .catch(reportCloudError);
                } else {
                  showToast('Database berhasil dipulihkan.');
                }
              }}
              onResetState={() => {
                const seed = resetToSeedState();
                setState(seed);
                if (isCloud && currentUser.role === 'super_admin') {
                  void pushFullStateToCloud(seed, true)
                    .then(() => {
                      cloudInitializedRef.current = true;
                      setCloudInitialized(true);
                      showToast('Data lokal & cloud dikembalikan ke kondisi awal standar.');
                    })
                    .catch(reportCloudError);
                } else {
                  showToast('Data dikembalikan ke kondisi awal standar.');
                }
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

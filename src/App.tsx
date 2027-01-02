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
import {
  getLocalStateRev,
  getLocalStateUpdatedAt,
  hasPersistedState,
  loadState,
  parseStateFromRawJson,
  resetToSeedState,
  saveState,
  setLocalStateRev,
  setLocalStateUpdatedAt,
  STORAGE_KEY,
} from './utils/storage';
import {
  AUX_CHANGED_EVENT,
  clearPendingImportedEmployees,
  clearPendingRemoteSync,
  hasPendingRemoteSync,
  isPendingRemoteForce,
  loadPendingImportedEmployees,
  markPendingRemoteSync,
  mergePendingEmployeesIntoState,
  pullRemoteState,
  pushRemoteState,
  pushRemoteStateKeepalive,
  queuePendingImportedEmployees,
} from './utils/remoteSync';
import { UNITS } from './data/units';
import {
  applyJabatanRenameToEmployees,
  buildEarlyWarnings,
  getNextGolongan,
  normalizeJabatan,
  PANGKAT_BY_GOLONGAN,
  reconcileAbkPositionsWithEmployees,
  SpptRecommendation,
} from './utils/calculations';
import { AnjabPreviewItem, mergeAnjabItemsIntoAbk } from './utils/anjabParser';
import { saveExtractedWorksheetsBatch, syncSavedWorksheetKelas } from './utils/anjabWorksheet';
import { markOfficialAbkDeleted, unmarkOfficialAbkDeleted } from './utils/deletedAbkStore';
import { reconcileStateWithMasterEmployees } from './utils/masterSync';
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

export default function App() {
  const [state, setRawState] = useState<AppState>(() => loadState());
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
  const [cutOffDate, setCutOffDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pegawaiInitialSearch, setPegawaiInitialSearch] = useState('');
  const [abkInitialSearch, setAbkInitialSearch] = useState('');
  const [keuanganInitialSearch, setKeuanganInitialSearch] = useState('');
  const [layananInitialSearch, setLayananInitialSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<AppState>(state);
  const hasUserMutatedRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const pendingForceSyncRef = useRef(false);
  const pendingImmediateSyncRef = useRef(false);
  const remoteSyncTimerRef = useRef<number | null>(null);
  const syncUnavailableUntilRef = useRef<number>(0);

  const isSyncTemporarilyPaused = useCallback(
    () => Date.now() < syncUnavailableUntilRef.current,
    []
  );

  const markSyncTemporarilyUnavailable = useCallback(() => {
    syncUnavailableUntilRef.current = Date.now() + 15_000;
  }, []);

  const markSyncAvailable = useCallback(() => {
    syncUnavailableUntilRef.current = 0;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const resolveConflictWithMerge = useCallback(async () => {
    const pulled = await pullRemoteState({ forceApply: true });
    if (!pulled.available) {
      markSyncTemporarilyUnavailable();
      return false;
    }
    markSyncAvailable();
    if (!pulled.applied || !pulled.state) return false;

    const pendingImports = loadPendingImportedEmployees();
    if (pendingImports.length > 0) {
      const merged = mergePendingEmployeesIntoState(pulled.state.employees, pendingImports);
      if (merged.addedCount > 0) {
        const abkRec = reconcileAbkPositionsWithEmployees(
          pulled.state.abkPositions,
          merged.employees,
          UNITS
        );
        const mergedState: AppState = {
          ...pulled.state,
          employees: merged.employees,
          abkPositions: abkRec.positions,
        };
        const mergeTs = Math.max(Date.now(), (pulled.updatedAt || 0) + 1);
        saveState(mergedState, { updatedAt: mergeTs, rev: pulled.rev });
        isApplyingRemoteRef.current = true;
        setRawState(mergedState);
        markPendingRemoteSync(false);
        const mergePush = await pushRemoteState(mergedState, {
          baseRev: pulled.rev || getLocalStateRev(),
          clientUpdatedAt: mergeTs,
          force: false,
        });
        if (mergePush.ok && !mergePush.conflict && !mergePush.skippedStale) {
          if (mergePush.latestRev) setLocalStateRev(mergePush.latestRev);
          if (mergePush.latestUpdatedAt) setLocalStateUpdatedAt(mergePush.latestUpdatedAt);
          clearPendingRemoteSync();
          clearPendingImportedEmployees();
          showToast(`${merged.addedCount} pegawai baru digabungkan & tersimpan ke server.`);
          return true;
        }
        showToast('Perubahan sedang menunggu sinkronisasi ulang ke server.');
        return true;
      }
      clearPendingImportedEmployees();
    }

    saveState(pulled.state, { updatedAt: pulled.updatedAt, rev: pulled.rev });
    isApplyingRemoteRef.current = true;
    setRawState(pulled.state);
    clearPendingRemoteSync();
    showToast('Data terbaru dari perangkat lain dimuat otomatis.');
    return true;
  }, [markSyncAvailable, markSyncTemporarilyUnavailable, showToast]);

  // Wrapper untuk semua perubahan eksplisit pengguna (tidak terpanggil saat boot awal atau pull remote).
  const setState = useCallback(
    (updater: AppState | ((prev: AppState) => AppState)) => {
      hasUserMutatedRef.current = true;
      setRawState(updater);
    },
    []
  );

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

  // Single Source of Truth: guarantee every linked record in Cuti, Mutasi, KP, and KGB
  // belongs to an existing employee in Master Pegawai with live nama/NIP/unit.
  const syncedMasterResult = useMemo(
    () =>
      reconcileStateWithMasterEmployees({
        employees: state.employees,
        cutiRecords: state.cutiRecords,
        mutasiRecords: state.mutasiRecords,
        kpLogs: state.kpLogs,
        kgbRecords: state.kgbRecords,
      }),
    [state.employees, state.cutiRecords, state.mutasiRecords, state.kpLogs, state.kgbRecords]
  );

  const syncedState = useMemo<AppState>(
    () =>
      syncedMasterResult.changed
        ? {
            ...state,
            cutiRecords: syncedMasterResult.cutiRecords,
            mutasiRecords: syncedMasterResult.mutasiRecords,
            kpLogs: syncedMasterResult.kpLogs,
            kgbRecords: syncedMasterResult.kgbRecords,
          }
        : state,
    [state, syncedMasterResult]
  );

  // Keep latest state ref fresh and persist ONLY on explicit user mutations.
  // Never auto-write initial/seed state on mount so fresh devices never overwrite server data.
  useEffect(() => {
    latestStateRef.current = syncedState;
    if (isApplyingRemoteRef.current) {
      isApplyingRemoteRef.current = false;
      return;
    }
    if (!hasUserMutatedRef.current) {
      return;
    }
    const forcePush = pendingForceSyncRef.current;
    const immediatePush = pendingImmediateSyncRef.current;
    pendingForceSyncRef.current = false;
    pendingImmediateSyncRef.current = false;

    const savedAt = saveState(syncedState, { bumpTimestamp: true });
    markPendingRemoteSync(forcePush);

    if (remoteSyncTimerRef.current !== null) {
      window.clearTimeout(remoteSyncTimerRef.current);
      remoteSyncTimerRef.current = null;
    }

    const runPush = () => {
      remoteSyncTimerRef.current = null;
      void pushRemoteState(latestStateRef.current, {
        baseRev: getLocalStateRev(),
        clientUpdatedAt: savedAt || Date.now(),
        force: forcePush,
      }).then((res) => {
        if (!res.available) {
          markSyncTemporarilyUnavailable();
          return;
        }
        markSyncAvailable();
        if (res.ok) {
          if (res.conflict || res.skippedStale) {
            void resolveConflictWithMerge();
            return;
          }
          if (res.latestRev) {
            setLocalStateRev(res.latestRev);
          }
          if (res.latestUpdatedAt) {
            setLocalStateUpdatedAt(res.latestUpdatedAt);
          }
          clearPendingRemoteSync();
          clearPendingImportedEmployees();
        } else {
          // Server D1 aktif tetapi gagal menyimpan: pertahankan flag pending untuk dicoba ulang saat koneksi pulih
          showToast('Perubahan tersimpan di perangkat ini dan akan disinkronkan ulang saat koneksi stabil.');
        }
      });
    };

    if (immediatePush) {
      runPush();
    } else {
      remoteSyncTimerRef.current = window.setTimeout(runPush, 300);
    }

    return () => {
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
        remoteSyncTimerRef.current = null;
      }
    };
  }, [syncedState, showToast, markSyncAvailable, markSyncTemporarilyUnavailable, resolveConflictWithMerge]);

  // Pull latest state from Cloudflare D1 (/api/sync) on mount, tab focus, & online recovery.
  // Jika ada perubahan lokal yang belum terkirim (pending sync), kirim ulang lebih dulu.
  useEffect(() => {
    let active = true;
    let auxTimer: number | null = null;

    const applyPulledState = (
      pulledState: AppState,
      updatedAt?: number,
      rev?: number
    ) => {
      saveState(pulledState, { updatedAt, rev });
      isApplyingRemoteRef.current = true;
      setRawState(pulledState);
    };

    const reconcileWithRemote = async (isInitial: boolean) => {
      if (hasPendingRemoteSync() && hasPersistedState()) {
        const pendingTs = getLocalStateUpdatedAt() || Date.now();
        const pushRes = await pushRemoteState(latestStateRef.current, {
          baseRev: getLocalStateRev(),
          clientUpdatedAt: pendingTs,
          force: isPendingRemoteForce(),
        });
        if (!active) return;
        if (!pushRes.available) {
          markSyncTemporarilyUnavailable();
          return;
        }
        markSyncAvailable();
        if (pushRes.ok) {
          if (pushRes.conflict || pushRes.skippedStale) {
            await resolveConflictWithMerge();
            return;
          }
          if (pushRes.latestRev) setLocalStateRev(pushRes.latestRev);
          if (pushRes.latestUpdatedAt) setLocalStateUpdatedAt(pushRes.latestUpdatedAt);
          clearPendingRemoteSync();
          clearPendingImportedEmployees();
          return;
        } else {
          return;
        }
      }

      const hadLocal = hasPersistedState();
      const prevCount = latestStateRef.current.employees.length;
      const pulled = await pullRemoteState();
      if (!active) return;
      if (!pulled.available) {
        markSyncTemporarilyUnavailable();
        return;
      }
      markSyncAvailable();
      if (!pulled.applied || !pulled.state) return;
      if (remoteSyncTimerRef.current !== null) return;

      if (hasPersistedState()) {
        const currentLocalRev = getLocalStateRev();
        const currentLocalTs = getLocalStateUpdatedAt();
        if (pulled.rev && currentLocalRev > 0 && currentLocalRev >= pulled.rev) {
          return;
        }
        if (!pulled.rev && currentLocalTs > 0 && pulled.updatedAt && currentLocalTs >= pulled.updatedAt) {
          return;
        }
      }

      applyPulledState(pulled.state, pulled.updatedAt, pulled.rev);

      // Jika server masih menyimpan baris dummy seed lama, bersihkan permanen dari D1.
      if (pulled.cleanedLegacySeed) {
        const cleanTs = Math.max(Date.now(), (pulled.updatedAt || 0) + 1);
        markPendingRemoteSync(true);
        void pushRemoteState(pulled.state, {
          baseRev: pulled.rev || getLocalStateRev(),
          clientUpdatedAt: cleanTs,
          force: true,
        }).then((cleanRes) => {
          if (cleanRes.ok && !cleanRes.conflict) {
            if (cleanRes.latestRev) setLocalStateRev(cleanRes.latestRev);
            if (cleanRes.latestUpdatedAt) setLocalStateUpdatedAt(cleanRes.latestUpdatedAt);
            clearPendingRemoteSync();
          }
        });
      }

      if (!isInitial && hadLocal && pulled.state.employees.length !== prevCount) {
        showToast('Data pegawai disinkronkan dari perangkat lain.');
      }
    };

    void reconcileWithRemote(true);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !remoteSyncTimerRef.current) {
        syncUnavailableUntilRef.current = 0;
        void reconcileWithRemote(false);
      }
    };
    const onOnline = () => {
      if (!remoteSyncTimerRef.current) {
        syncUnavailableUntilRef.current = 0;
        void reconcileWithRemote(false);
      }
    };
    // Sinkronisasi antar-tab di browser yang sama agar tab lama tidak menimpa tab baru
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const parsed = parseStateFromRawJson(e.newValue);
      if (!parsed) return;
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
        remoteSyncTimerRef.current = null;
      }
      pendingForceSyncRef.current = false;
      pendingImmediateSyncRef.current = false;
      isApplyingRemoteRef.current = true;
      setRawState(parsed.state);
    };
    // Sinkronisasi otomatis perubahan Lembar Kerja 17 Butir Anjab / penghapusan ABK resmi
    const onAuxChanged = () => {
      markPendingRemoteSync(false);
      if (isSyncTemporarilyPaused()) return;
      if (auxTimer !== null) {
        window.clearTimeout(auxTimer);
      }
      auxTimer = window.setTimeout(() => {
        auxTimer = null;
        if (!active || remoteSyncTimerRef.current !== null || isSyncTemporarilyPaused()) return;
        const ts = getLocalStateUpdatedAt() || Date.now();
        void pushRemoteState(latestStateRef.current, {
          baseRev: getLocalStateRev(),
          clientUpdatedAt: ts,
          force: false,
        }).then((res) => {
          if (!res.available) {
            markSyncTemporarilyUnavailable();
            return;
          }
          markSyncAvailable();
          if (res.ok) {
            if (res.conflict || res.skippedStale) {
              void resolveConflictWithMerge();
              return;
            }
            if (res.latestRev) setLocalStateRev(res.latestRev);
            if (res.latestUpdatedAt) setLocalStateUpdatedAt(res.latestUpdatedAt);
            clearPendingRemoteSync();
            clearPendingImportedEmployees();
          }
        });
      }, 300);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('storage', onStorage);
    window.addEventListener(AUX_CHANGED_EVENT, onAuxChanged);
    return () => {
      active = false;
      if (auxTimer !== null) {
        window.clearTimeout(auxTimer);
        auxTimer = null;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(AUX_CHANGED_EVENT, onAuxChanged);
    };
  }, [showToast, isSyncTemporarilyPaused, markSyncAvailable, markSyncTemporarilyUnavailable, resolveConflictWithMerge]);

  useEffect(() => {
    const flush = () => {
      if (!hasUserMutatedRef.current && !hasPendingRemoteSync()) return;
      const ts = getLocalStateUpdatedAt() || Date.now();
      saveState(latestStateRef.current, { updatedAt: ts });
      if (!isSyncTemporarilyPaused() && (remoteSyncTimerRef.current !== null || hasPendingRemoteSync())) {
        pushRemoteStateKeepalive(latestStateRef.current, {
          baseRev: getLocalStateRev(),
          clientUpdatedAt: ts,
          force: isPendingRemoteForce(),
        });
      }
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
      }
    };
  }, []);

  // Keep active user session synchronized if their record is updated or restored
  useEffect(() => {
    if (!currentUser) return;
    const fresh = state.users.find((u) => u.id === currentUser.id);
    if (!fresh) return;
    if (
      fresh.nama !== currentUser.nama ||
      fresh.role !== currentUser.role ||
      fresh.assignedUnit !== currentUser.assignedUnit ||
      fresh.aktif !== currentUser.aktif ||
      fresh.jabatan !== currentUser.jabatan
    ) {
      if (!fresh.aktif) {
        setCurrentUser(null);
        showToast('Akun Anda telah dinonaktifkan. Silakan hubungi Super Admin.');
      } else {
        setCurrentUser(fresh);
      }
    }
  }, [state.users, currentUser, showToast]);

  const scopedUnit = useMemo(() => getScopedUnit(currentUser), [currentUser]);
  const scopedState = useMemo(
    () => (currentUser ? scopeStateForUser(syncedState, currentUser) : syncedState),
    [syncedState, currentUser]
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

  // Cross-module navigation helper with strict RBAC enforcement & full drill-down search sync
  const handleNavigate = (
    section: WorkspaceSection,
    subTab?: ServiceSubTab,
    searchQuery?: string
  ) => {
    if (currentUser && !canAccessSection(currentUser.role, section)) {
      showToast('Akses menu ini dibatasi sesuai peran akun Anda.');
      return;
    }
    const q = searchQuery ? searchQuery.trim() : '';
    setActiveSection(section);
    if (subTab) setServiceSubTab(subTab);
    setPegawaiInitialSearch(section === 'pegawai' ? q : '');
    setAbkInitialSearch(section === 'abk' ? q : '');
    setKeuanganInitialSearch(section === 'keuangan' ? q : '');
    setLayananInitialSearch(section === 'layanan' ? q : '');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // === Master Pegawai Mutations ===
  const handleAddEmployee = (emp: Employee) => {
    const safeEmp = scopedUnit ? { ...emp, tempatBertugas: scopedUnit } : emp;
    const nextEmployees = [safeEmp, ...state.employees].map((e, i) => ({ ...e, no: i + 1 }));
    const { positions: nextAbk, added: addedAbk } = reconcileAbkPositionsWithEmployees(
      state.abkPositions,
      nextEmployees,
      UNITS
    );
    queuePendingImportedEmployees([safeEmp]);
    pendingImmediateSyncRef.current = true;
    setState((prev) => {
      const mergedEmps = [safeEmp, ...prev.employees].map((e, i) => ({ ...e, no: i + 1 }));
      const rec = reconcileAbkPositionsWithEmployees(prev.abkPositions, mergedEmps, UNITS);
      return {
        ...prev,
        employees: mergedEmps,
        abkPositions: rec.positions,
        activityLogs: appendLog(prev, 'Master Pegawai', 'Tambah Pegawai', `${safeEmp.nama} (${safeEmp.tempatBertugas})`),
      };
    });
    showToast(
      addedAbk.length > 0
        ? `Pegawai "${safeEmp.nama}" ditambahkan & jabatan baru disinkronkan ke Peta Jabatan.`
        : `Pegawai "${safeEmp.nama}" berhasil ditambahkan.`
    );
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
    const { added: addedAbk } = reconcileAbkPositionsWithEmployees(
      state.abkPositions,
      nextEmployees,
      UNITS
    );
    const syncedLinked = reconcileStateWithMasterEmployees({
      employees: nextEmployees,
      cutiRecords: state.cutiRecords,
      mutasiRecords: state.mutasiRecords,
      kpLogs: state.kpLogs,
      kgbRecords: state.kgbRecords,
    });
    setState((prev) => {
      const target = prev.employees.find((e) => e.id === id);
      const mergedEmps = prev.employees.map((e) => (e.id === id ? { ...e, ...safePatch } : e));
      const rec = reconcileAbkPositionsWithEmployees(prev.abkPositions, mergedEmps, UNITS);
      const linked = reconcileStateWithMasterEmployees({
        employees: mergedEmps,
        cutiRecords: prev.cutiRecords,
        mutasiRecords: prev.mutasiRecords,
        kpLogs: prev.kpLogs,
        kgbRecords: prev.kgbRecords,
      });
      return {
        ...prev,
        employees: mergedEmps,
        abkPositions: rec.positions,
        cutiRecords: linked.cutiRecords,
        mutasiRecords: linked.mutasiRecords,
        kpLogs: linked.kpLogs,
        kgbRecords: linked.kgbRecords,
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'Perbarui Data',
          `${target?.nama || id} · ${note || 'Perubahan atribut pegawai'}`
        ),
      };
    });
    showToast(
      addedAbk.length > 0
        ? `Data pegawai diperbarui & disinkronkan ke Peta Jabatan serta seluruh layanan.`
        : 'Data pegawai berhasil diperbarui dan disinkronkan ke seluruh menu.'
    );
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
    const cutiToDelete = state.cutiRecords.filter((r) => idSet.has(r.employeeId)).map((r) => r.id);
    const mutasiToDelete = state.mutasiRecords.filter((r) => idSet.has(r.employeeId)).map((r) => r.id);
    const kpToDelete = state.kpLogs.filter((r) => idSet.has(r.employeeId)).map((r) => r.id);
    const kgbToDelete = state.kgbRecords.filter((r) => idSet.has(r.employeeId)).map((r) => r.id);
    const totalCascade =
      cutiToDelete.length + mutasiToDelete.length + kpToDelete.length + kgbToDelete.length;

    pendingImmediateSyncRef.current = true;
    setState((prev) => {
      const filteredEmps = prev.employees
        .filter((e) => !idSet.has(e.id))
        .map((e, i) => ({ ...e, no: i + 1 }));
      const linked = reconcileStateWithMasterEmployees({
        employees: filteredEmps,
        cutiRecords: prev.cutiRecords,
        mutasiRecords: prev.mutasiRecords,
        kpLogs: prev.kpLogs,
        kgbRecords: prev.kgbRecords,
      });
      return {
        ...prev,
        employees: filteredEmps,
        cutiRecords: linked.cutiRecords,
        mutasiRecords: linked.mutasiRecords,
        kpLogs: linked.kpLogs,
        kgbRecords: linked.kgbRecords,
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'Hapus Data',
          `${ids.length} entri pegawai dihapus${totalCascade > 0 ? ` (${totalCascade} catatan layanan terkait disinkronkan)` : ''}.`
        ),
      };
    });
    showToast(
      totalCascade > 0
        ? `${ids.length} pegawai & ${totalCascade} catatan layanan terkait berhasil dihapus serentak.`
        : `${ids.length} data pegawai berhasil dihapus.`
    );
  };

  const handleDeleteAllEmployees = () => {
    if (!currentUser || !canDeleteAllEmployees(currentUser.role)) {
      showToast('Akses ditolak: hanya Super Admin yang dapat mengosongkan seluruh data pegawai.');
      return;
    }
    const idsToDelete = state.employees.map((e) => e.id);
    const cutiToDelete = state.cutiRecords.map((r) => r.id);
    const mutasiToDelete = state.mutasiRecords.map((r) => r.id);
    const kpToDelete = state.kpLogs.map((r) => r.id);
    const kgbToDelete = state.kgbRecords.map((r) => r.id);
    clearPendingImportedEmployees();
    pendingForceSyncRef.current = true;
    pendingImmediateSyncRef.current = true;
    setState((prev) => ({
      ...prev,
      employees: [],
      cutiRecords: [],
      mutasiRecords: [],
      kpLogs: [],
      kgbRecords: [],
      activityLogs: appendLog(
        prev,
        'Master Pegawai',
        'Hapus Semua Data',
        `Seluruh ${prev.employees.length} data pegawai & catatan layanan terkait dikosongkan oleh Super Admin.`
      ),
    }));
    showToast('Seluruh data Master Pegawai dan catatan layanan terkait berhasil dikosongkan.');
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
    const { added: addedAbk } = reconcileAbkPositionsWithEmployees(
      state.abkPositions,
      updatedEmployees,
      UNITS
    );
    pendingImmediateSyncRef.current = true;
    setState((prev) => {
      const abkRec = reconcileAbkPositionsWithEmployees(prev.abkPositions, updatedEmployees, UNITS);
      return {
        ...prev,
        employees: updatedEmployees,
        abkPositions: abkRec.positions,
        mutasiRecords: [...newMutasi, ...prev.mutasiRecords],
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'SPPT Massal',
          `${ids.length} pegawai dipindahkan ke ${unitTujuan}${abkRec.added.length > 0 ? ` (+${abkRec.added.length} formasi Peta Jabatan)` : ''}.`
        ),
      };
    });
    showToast(`SPPT massal diterapkan untuk ${ids.length} pegawai ke ${unitTujuan} dan disinkronkan ke Peta Jabatan.`);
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
    const { added: addedAbk } = reconcileAbkPositionsWithEmployees(
      state.abkPositions,
      merged,
      UNITS
    );
    queuePendingImportedEmployees(allowedList);
    pendingImmediateSyncRef.current = true;
    setState((prev) => {
      const mergedEmps = [...prev.employees, ...allowedList].map((e, i) => ({ ...e, no: i + 1 }));
      const rec = reconcileAbkPositionsWithEmployees(prev.abkPositions, mergedEmps, UNITS);
      return {
        ...prev,
        employees: mergedEmps,
        abkPositions: rec.positions,
        activityLogs: appendLog(
          prev,
          'Master Pegawai',
          'Impor Excel',
          `Mengimpor ${allowedList.length} pegawai dari sheet "${sheetName}"${skippedOtherUnit > 0 ? ` (${skippedOtherUnit} baris unit lain dilewati)` : ''}.`
        ),
      };
    });
    if (skippedOtherUnit > 0) {
      showToast(`${allowedList.length} pegawai ${scopedUnit} diimpor (${skippedOtherUnit} baris unit lain dilewati).`);
    }
  };

  // === ABK & Renbut Mutations ===
  const handleUpdateAbk = (
    id: string,
    patch: Partial<AbkPosition>,
    options?: { syncEmployees?: boolean; basePosition?: AbkPosition }
  ): boolean => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda hanya memiliki izin baca pada Peta Jabatan & ABK.');
      return false;
    }
    const existing = state.abkPositions.find((p) => p.id === id) || options?.basePosition;
    if (!existing) return false;
    if (scopedUnit && !isUnitAllowed(currentUser, existing.unitName)) {
      showToast(`Akses ditolak: Anda hanya dapat mengubah ABK milik ${scopedUnit}.`);
      return false;
    }
    const safePatch: Partial<AbkPosition> = scopedUnit
      ? { ...patch, unitName: scopedUnit, unitId: existing.unitId, cluster: existing.cluster }
      : patch;
    const nextPos: AbkPosition = { ...existing, ...safePatch };
    const existsInState = state.abkPositions.some((p) => p.id === id);

    const jabatanChanged =
      typeof safePatch.jabatan === 'string' &&
      safePatch.jabatan.trim() !== '' &&
      normalizeJabatan(safePatch.jabatan) !== normalizeJabatan(existing.jabatan);

    const unitChanged =
      typeof safePatch.unitName === 'string' &&
      safePatch.unitName.trim() !== '' &&
      safePatch.unitName.trim().toLowerCase() !== existing.unitName.trim().toLowerCase();

    if (jabatanChanged || unitChanged) {
      const targetUnitNorm = nextPos.unitName.trim().toLowerCase();
      const targetJabNorm = normalizeJabatan(nextPos.jabatan);
      const conflict = state.abkPositions.find(
        (p) =>
          p.id !== id &&
          p.unitName.trim().toLowerCase() === targetUnitNorm &&
          normalizeJabatan(p.jabatan) === targetJabNorm
      );
      if (conflict) {
        showToast(
          `Jabatan "${nextPos.jabatan}" di ${nextPos.unitName} sudah ada di Peta Jabatan.`
        );
        return false;
      }
    }

    const renameResult =
      jabatanChanged && options?.syncEmployees
        ? applyJabatanRenameToEmployees(
            state.employees,
            existing.unitName,
            existing.jabatan,
            safePatch.jabatan!
          )
        : { employees: state.employees, updated: [] };

    setState((prev) => {
      const nextPositions = existsInState
        ? prev.abkPositions.map((p) => (p.id === id ? nextPos : p))
        : [...prev.abkPositions, nextPos];
      const nextEmps =
        jabatanChanged && options?.syncEmployees
          ? applyJabatanRenameToEmployees(
              prev.employees,
              existing.unitName,
              existing.jabatan,
              safePatch.jabatan!
            ).employees
          : prev.employees;
      return {
        ...prev,
        abkPositions: nextPositions,
        employees: nextEmps,
        activityLogs:
          jabatanChanged || unitChanged
            ? appendLog(
                prev,
                'Peta Jabatan & ABK',
                'Ubah Formasi Jabatan',
                `${existing.unitName}: "${existing.jabatan}" → ${nextPos.unitName}: "${nextPos.jabatan}"${
                  renameResult.updated.length > 0
                    ? ` (${renameResult.updated.length} pegawai disinkronkan)`
                    : ''
                }`
              )
            : prev.activityLogs,
      };
    });

    if (safePatch.kelasJabatan !== undefined) {
      syncSavedWorksheetKelas([
        {
          id,
          unitName: nextPos.unitName,
          jabatan: nextPos.jabatan,
          kelasJabatan: nextPos.kelasJabatan,
        },
      ]);
    }

    if (jabatanChanged || unitChanged) {
      showToast(
        renameResult.updated.length > 0
          ? `Jabatan "${nextPos.jabatan}" disimpan & disinkronkan ke ${renameResult.updated.length} pegawai di Master Data.`
          : `Formasi jabatan "${nextPos.jabatan}" (${nextPos.unitName}) berhasil diperbarui.`
      );
    }
    return true;
  };

  const handleDeleteAbk = (id: string, baseRow?: AbkPosition): boolean => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda hanya memiliki izin baca pada Peta Jabatan & ABK.');
      return false;
    }
    const existing = state.abkPositions.find((p) => p.id === id) || baseRow;
    if (!existing) return false;
    if (scopedUnit && !isUnitAllowed(currentUser, existing.unitName)) {
      showToast(`Akses ditolak: Anda hanya dapat menghapus formasi milik ${scopedUnit}.`);
      return false;
    }
    markOfficialAbkDeleted(id);
    pendingImmediateSyncRef.current = true;
    setState((prev) => ({
      ...prev,
      abkPositions: prev.abkPositions.filter((p) => p.id !== id),
      activityLogs: appendLog(
        prev,
        'Peta Jabatan & ABK',
        'Hapus Formasi Jabatan',
        `${existing.unitName} · ${existing.jabatan} (KL ${existing.kelasJabatan})`
      ),
    }));
    showToast(`Formasi "${existing.jabatan}" (${existing.unitName}) berhasil dihapus.`);
    return true;
  };

  const handleAddAbk = (pos: AbkPosition) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda hanya memiliki izin baca pada Peta Jabatan & ABK.');
      return;
    }
    if (scopedUnit && !isUnitAllowed(currentUser, pos.unitName)) {
      showToast(`Akses ditolak: Anda hanya dapat menambah formasi milik ${scopedUnit}.`);
      return;
    }
    const duplicate = state.abkPositions.find(
      (p) =>
        p.unitName.trim().toLowerCase() === pos.unitName.trim().toLowerCase() &&
        normalizeJabatan(p.jabatan) === normalizeJabatan(pos.jabatan)
    );
    if (duplicate) {
      showToast(`Formasi "${pos.jabatan}" di ${pos.unitName} sudah tersedia di Peta Jabatan.`);
      return;
    }
    unmarkOfficialAbkDeleted(pos.id);
    setState((prev) => ({
      ...prev,
      abkPositions: [...prev.abkPositions, pos],
      activityLogs: appendLog(
        prev,
        'Peta Jabatan & ABK',
        'Tambah Formasi Jabatan',
        `${pos.unitName} · ${pos.jabatan} (KL ${pos.kelasJabatan}, ABK ${pos.standarAbk})`
      ),
    }));
    showToast(`Formasi "${pos.jabatan}" berhasil ditambahkan ke Peta Jabatan & ABK.`);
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
  };

  const handleMergeAnjabAbk = (items: AnjabPreviewItem[], sourceSummary: string) => {
    if (!currentUser || !canEditAbk(currentUser.role)) {
      showToast('Akses ditolak: peran Anda tidak diizinkan mengimpor data ABK.');
      return;
    }
    const scopedItems = scopedUnit
      ? items.map((it) => ({ ...it, unitName: scopedUnit }))
      : items;
    const { touchedPositions } = mergeAnjabItemsIntoAbk(state.abkPositions, scopedItems);
    if (touchedPositions.length === 0) {
      showToast('Tidak ada formasi valid yang dipilih untuk disimpan.');
      return;
    }
    const extractedEntries = scopedItems
      .filter(
        (it) =>
          it.include &&
          it.extractedTasks &&
          it.extractedTasks.length > 0 &&
          (it.timeUnit === 'MENIT' || it.timeUnit === 'JAM')
      )
      .map((it) => ({
        unitName: it.unitName,
        namaJabatan: it.namaJabatan,
        kelasJabatan: it.kelasJabatan,
        timeUnit: it.timeUnit as 'MENIT' | 'JAM',
        tasks: it.extractedTasks!,
        sourceFileName: it.sourceFileName,
        ikhtisarJabatan: it.extractedIkhtisar,
        kodeJabatan: it.extractedKodeJabatan,
      }));
    const savedWorksheets = saveExtractedWorksheetsBatch(extractedEntries);
    syncSavedWorksheetKelas(
      touchedPositions.map((p) => ({
        id: p.id,
        unitName: p.unitName,
        jabatan: p.jabatan,
        kelasJabatan: p.kelasJabatan,
      }))
    );
    setState((prev) => {
      const next = mergeAnjabItemsIntoAbk(prev.abkPositions, scopedItems);
      return {
        ...prev,
        abkPositions: next.positions,
        activityLogs: appendLog(
          prev,
          'Peta Jabatan & ABK',
          'Impor Adaptif Anjab-ABK',
          `${next.touchedPositions.length} formasi disinkronkan (${sourceSummary})${
            savedWorksheets > 0 ? ` · ${savedWorksheets} lembar kerja 17 butir tersimpan` : ''
          }.`
        ),
      };
    });
    showToast(
      savedWorksheets > 0
        ? `${touchedPositions.length} formasi & ${savedWorksheets} lembar kerja 17 butir berhasil disimpan ke Peta Jabatan.`
        : `${touchedPositions.length} formasi Anjab-ABK berhasil disimpan & disinkronkan ke Peta Jabatan.`
    );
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
        tempatBertugas: isPlt ? e.tempatBertugas : rec.unitTujuan,
        jabatan: isPlt ? e.jabatan : rec.jabatanBaru,
        spptAsal: rec.jenis === 'SPPT' ? rec.unitAsal : e.spptAsal,
        spptTanggal: rec.jenis === 'SPPT' ? rec.tmtSk : e.spptTanggal,
        keterangan: isPlt
          ? `Merangkap ${rec.jenis} di ${rec.unitTujuan} (${rec.nomorSk})`
          : `${rec.jenis} SK ${rec.nomorSk} dari ${rec.unitAsal}`,
      };
    });
    setState((prev) => {
      const abkRec = reconcileAbkPositionsWithEmployees(prev.abkPositions, nextEmployees, UNITS);
      return {
        ...prev,
        mutasiRecords: prev.mutasiRecords.map((m) => (m.id === id ? updatedMutasi : m)),
        employees: nextEmployees,
        abkPositions: abkRec.positions,
        activityLogs: appendLog(
          prev,
          'Layanan ASN (Mutasi)',
          'Terbitkan SK & Sinkron',
          isPlt
            ? `${rec.namaPegawai} merangkap ${rec.jenis} di ${rec.unitTujuan} (${rec.nomorSk}).`
            : `${rec.namaPegawai} ditempatkan di ${rec.unitTujuan} (${rec.nomorSk}).`
        ),
      };
    });
    showToast(
      isPlt
        ? `SK ${rec.jenis} diterbitkan. Unit tugas tetap pegawai dipertahankan dan keterangan rangkap tugas diperbarui.`
        : 'SK diterbitkan. Unit penempatan Master Pegawai dan Peta Jabatan otomatis disinkronkan.'
    );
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
      ? {
          ...existing,
          gajiLama: emp.gajiPokok,
          gajiBaru: newSalary,
          status,
        }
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
                showToast(
                  user.assignedUnit && user.assignedUnit !== 'ALL'
                    ? `Selamat datang, ${user.nama} (${user.assignedUnit}).`
                    : `Selamat datang, ${user.nama}.`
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
              abkPositions={scopedState.abkPositions}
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
              onNavigate={handleNavigate}
              onToast={showToast}
            />
          )}
          {activeSection === 'abk' && canAccessSection(currentUser.role, 'abk') && (
            <AbkRenbutView
              key={`${abkInitialSearch}-${scopedUnit || 'ALL'}`}
              abkPositions={scopedState.abkPositions}
              employees={scopedState.employees}
              settings={state.settings}
              cutOffDate={cutOffDate}
              readOnly={!canEditAbk(currentUser.role)}
              assignedUnit={scopedUnit}
              initialSearch={abkInitialSearch}
              onAddAbk={handleAddAbk}
              onUpdateAbk={handleUpdateAbk}
              onDeleteAbk={handleDeleteAbk}
              onImportAbk={handleImportAbk}
              onMergeImportAbk={handleMergeAnjabAbk}
              onProposeSppt={handleProposeSppt}
              onNavigate={handleNavigate}
              onToast={showToast}
            />
          )}
          {activeSection === 'layanan' && canAccessSection(currentUser.role, 'layanan') && (
            <LayananAsnView
              key={`${layananInitialSearch}-${scopedUnit || 'ALL'}`}
              employees={scopedState.employees}
              abkPositions={scopedState.abkPositions}
              cutiRecords={scopedState.cutiRecords}
              mutasiRecords={scopedState.mutasiRecords}
              kpLogs={scopedState.kpLogs}
              settings={state.settings}
              cutOffDate={cutOffDate}
              assignedUnit={scopedUnit}
              initialSearch={layananInitialSearch}
              canOpenPegawai={canAccessSection(currentUser.role, 'pegawai')}
              onNavigate={handleNavigate}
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
              key={`${keuanganInitialSearch}-${scopedUnit || 'ALL'}`}
              employees={scopedState.employees}
              kgbRecords={scopedState.kgbRecords}
              settings={state.settings}
              cutOffDate={cutOffDate}
              assignedUnit={scopedUnit}
              initialSearch={keuanganInitialSearch}
              canOpenPegawai={canAccessSection(currentUser.role, 'pegawai')}
              onNavigate={handleNavigate}
              onSyncKgbStatus={handleSyncKgbStatus}
            />
          )}
          {activeSection === 'pengaturan' && canAccessSection(currentUser.role, 'pengaturan') && (
            <PengaturanCmsView
              state={syncedState}
              currentUser={currentUser}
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
                const linked = reconcileStateWithMasterEmployees({
                  employees: next.employees,
                  cutiRecords: next.cutiRecords,
                  mutasiRecords: next.mutasiRecords,
                  kpLogs: next.kpLogs,
                  kgbRecords: next.kgbRecords,
                });
                const abkRec = reconcileAbkPositionsWithEmployees(
                  next.abkPositions,
                  next.employees,
                  UNITS
                );
                const cleanNext: AppState = {
                  ...next,
                  abkPositions: abkRec.positions,
                  cutiRecords: linked.cutiRecords,
                  mutasiRecords: linked.mutasiRecords,
                  kpLogs: linked.kpLogs,
                  kgbRecords: linked.kgbRecords,
                };
                clearPendingImportedEmployees();
                pendingForceSyncRef.current = true;
                pendingImmediateSyncRef.current = true;
                setState(cleanNext);
                saveState(cleanNext, { bumpTimestamp: true });
                setPegawaiInitialSearch('');
                setAbkInitialSearch('');
                setKeuanganInitialSearch('');
                setLayananInitialSearch('');
                showToast('Database berhasil dipulihkan dan disinkronkan ke seluruh menu.');
              }}
              onResetState={() => {
                const seed = resetToSeedState();
                clearPendingImportedEmployees();
                pendingForceSyncRef.current = true;
                pendingImmediateSyncRef.current = true;
                setState(seed);
                setPegawaiInitialSearch('');
                setAbkInitialSearch('');
                setKeuanganInitialSearch('');
                setLayananInitialSearch('');
                showToast('Basis data pegawai telah dikosongkan dan struktur 36 unit kerja siap dipakai.');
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

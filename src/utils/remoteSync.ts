import { AppState, Employee } from '../types';
import { DELETED_OFFICIAL_ABK_KEY } from './deletedAbkStore';
import { WORKSHEET_STORAGE_KEY } from './anjabWorksheet';
import {
  getLocalStateRev,
  getLocalStateUpdatedAt,
  hasPersistedState,
  parseStateFromRawJson,
  STORAGE_KEY,
} from './storage';

const PENDING_SYNC_KEY = 'pandawa_dinkesp2kb_pending_sync_v2';
const PENDING_FORCE_KEY = 'pandawa_dinkesp2kb_pending_force_v2';
const PENDING_IMPORTS_KEY = 'pandawa_dinkesp2kb_pending_imports_v2';
export const AUX_CHANGED_EVENT = 'pandawa:aux-changed';

interface RemoteSyncEntry {
  value: string;
  updated_at?: number;
}

interface RemoteSyncGetResponse {
  ok?: boolean;
  rev?: number;
  data?: Record<string, RemoteSyncEntry>;
  serverTime?: number;
}

export interface PullRemoteOptions {
  forceApply?: boolean;
}

export interface PullRemoteResult {
  available: boolean;
  applied: boolean;
  state?: AppState;
  rev?: number;
  updatedAt?: number;
  cleanedLegacySeed?: boolean;
}

export function hasPendingRemoteSync(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PENDING_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

export function isPendingRemoteForce(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PENDING_FORCE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPendingRemoteSync(force = false): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PENDING_SYNC_KEY, '1');
    if (force) {
      localStorage.setItem(PENDING_FORCE_KEY, '1');
    }
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

export function clearPendingRemoteSync(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(PENDING_SYNC_KEY);
    localStorage.removeItem(PENDING_FORCE_KEY);
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

export function loadPendingImportedEmployees(): Employee[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PENDING_IMPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Employee[]) : [];
  } catch {
    return [];
  }
}

export function queuePendingImportedEmployees(added: Employee[]): void {
  if (!Array.isArray(added) || added.length === 0) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const existing = loadPendingImportedEmployees();
    const seenIds = new Set(existing.map((e) => e.id));
    const merged = [...existing];
    for (const emp of added) {
      if (emp?.id && !seenIds.has(emp.id)) {
        seenIds.add(emp.id);
        merged.push(emp);
      }
    }
    localStorage.setItem(PENDING_IMPORTS_KEY, JSON.stringify(merged));
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

export function clearPendingImportedEmployees(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(PENDING_IMPORTS_KEY);
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

/**
 * Menggabungkan pegawai baru hasil impor/tambah yang sempat bentrok revisi ke dalam state terbaru server,
 * tanpa membuat duplikasi ID maupun NIP valid.
 */
export function mergePendingEmployeesIntoState(
  remoteEmployees: Employee[],
  pendingEmployees: Employee[]
): { employees: Employee[]; addedCount: number } {
  if (pendingEmployees.length === 0) {
    return { employees: remoteEmployees, addedCount: 0 };
  }
  const existingIds = new Set(remoteEmployees.map((e) => e.id));
  const existingNips = new Set(
    remoteEmployees
      .map((e) => String(e.nip || '').replace(/\D+/g, ''))
      .filter((n) => n.length >= 10)
  );
  const toAppend: Employee[] = [];
  for (const emp of pendingEmployees) {
    if (!emp?.id || existingIds.has(emp.id)) continue;
    const cleanNip = String(emp.nip || '').replace(/\D+/g, '');
    if (cleanNip.length >= 10 && existingNips.has(cleanNip)) continue;
    existingIds.add(emp.id);
    if (cleanNip.length >= 10) existingNips.add(cleanNip);
    toAppend.push(emp);
  }
  if (toAppend.length === 0) {
    return { employees: remoteEmployees, addedCount: 0 };
  }
  return {
    employees: [...remoteEmployees, ...toAppend].map((e, i) => ({ ...e, no: i + 1 })),
    addedCount: toAppend.length,
  };
}

function buildAuxItems(): Record<string, string> {
  const items: Record<string, string> = {};
  try {
    if (typeof localStorage === 'undefined') return items;
    const deletedAbk = localStorage.getItem(DELETED_OFFICIAL_ABK_KEY);
    if (deletedAbk !== null) {
      items[DELETED_OFFICIAL_ABK_KEY] = deletedAbk;
    }
    const worksheets = localStorage.getItem(WORKSHEET_STORAGE_KEY);
    if (worksheets !== null) {
      items[WORKSHEET_STORAGE_KEY] = worksheets;
    }
  } catch {
    // Abaikan akses localStorage terbatas
  }
  return items;
}

function applyAuxItemsFromRemote(data: Record<string, RemoteSyncEntry>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const deletedAbkEntry = data[DELETED_OFFICIAL_ABK_KEY];
    if (deletedAbkEntry && typeof deletedAbkEntry.value === 'string') {
      if (localStorage.getItem(DELETED_OFFICIAL_ABK_KEY) !== deletedAbkEntry.value) {
        localStorage.setItem(DELETED_OFFICIAL_ABK_KEY, deletedAbkEntry.value);
      }
    }
    const worksheetEntry = data[WORKSHEET_STORAGE_KEY];
    if (worksheetEntry && typeof worksheetEntry.value === 'string') {
      if (localStorage.getItem(WORKSHEET_STORAGE_KEY) !== worksheetEntry.value) {
        localStorage.setItem(WORKSHEET_STORAGE_KEY, worksheetEntry.value);
        // Hanya StorageEvent untuk invalidasi cache lokal — bukan AUX_CHANGED_EVENT agar tidak echo-push
        window.dispatchEvent(new StorageEvent('storage', { key: WORKSHEET_STORAGE_KEY }));
      }
    }
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

async function safeJsonFetch<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...init,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Mengambil state terbaru dari server (/api/sync pada Cloudflare D1).
 * Menggunakan nomor revisi monotonik dari server agar kebal perbedaan jam perangkat (clock skew).
 * Aman dipanggil di lingkungan lokal/preview tanpa D1 (gagal senyap tanpa reload).
 */
export async function pullRemoteState(options?: PullRemoteOptions): Promise<PullRemoteResult> {
  const res = await safeJsonFetch<RemoteSyncGetResponse>('/api/sync');
  if (!res || res.ok !== true || !res.data || typeof res.data !== 'object') {
    return { available: false, applied: false };
  }

  const entry = res.data[STORAGE_KEY];
  if (!entry || typeof entry.value !== 'string' || !entry.value.trim()) {
    return { available: true, applied: false, rev: Number(res.rev) || 0 };
  }

  const remoteRev =
    typeof res.rev === 'number' && Number.isFinite(res.rev) && res.rev > 0
      ? Math.floor(res.rev)
      : 0;
  const remoteUpdatedAt =
    typeof entry.updated_at === 'number' && Number.isFinite(entry.updated_at) && entry.updated_at > 0
      ? Math.floor(entry.updated_at)
      : remoteRev;

  if (!options?.forceApply && hasPersistedState()) {
    const localRev = getLocalStateRev();
    const localUpdatedAt = getLocalStateUpdatedAt();

    if (remoteRev > 0 && localRev > 0 && localRev >= remoteRev) {
      return { available: true, applied: false, rev: remoteRev, updatedAt: remoteUpdatedAt };
    }
    if (remoteRev === 0 && localUpdatedAt > 0 && remoteUpdatedAt > 0 && localUpdatedAt >= remoteUpdatedAt) {
      return { available: true, applied: false, rev: 0, updatedAt: remoteUpdatedAt };
    }
  }

  // Terapkan daftar ABK resmi yang dihapus & lembar kerja Anjab terlebih dahulu sebelum parsing state
  applyAuxItemsFromRemote(res.data);

  const parsed = parseStateFromRawJson(entry.value);
  if (!parsed) {
    return { available: true, applied: false, rev: remoteRev };
  }

  return {
    available: true,
    applied: true,
    state: parsed.state,
    rev: remoteRev || remoteUpdatedAt || 0,
    updatedAt: remoteUpdatedAt || Date.now(),
    cleanedLegacySeed: parsed.hadLegacySeed,
  };
}

export interface PushRemoteOptions {
  clientUpdatedAt: number;
  baseRev?: number;
  force?: boolean;
}

export interface PushRemoteResult {
  available: boolean;
  ok: boolean;
  conflict?: boolean;
  skippedStale?: boolean;
  latestRev?: number;
  latestUpdatedAt?: number;
}

function buildSyncPayload(state: AppState, options: PushRemoteOptions) {
  const baseRev =
    typeof options.baseRev === 'number' && Number.isFinite(options.baseRev) && options.baseRev >= 0
      ? Math.floor(options.baseRev)
      : getLocalStateRev();
  return {
    items: {
      [STORAGE_KEY]: JSON.stringify(state),
      ...buildAuxItems(),
    },
    baseRev,
    clientUpdatedAt: Math.floor(options.clientUpdatedAt || Date.now()),
    force: Boolean(options.force),
  };
}

/**
 * Mengirim perubahan eksplisit pengguna ke server (/api/sync).
 * Dilindungi revisi monotonik server (baseRev) agar perangkat lama/jam melenceng tidak pernah menimpa data baru.
 */
export async function pushRemoteState(
  state: AppState,
  options: PushRemoteOptions
): Promise<PushRemoteResult> {
  const payload = buildSyncPayload(state, options);

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(payload),
    });
    if (res.status === 404 || res.status === 405) {
      // Lingkungan lokal/preview tanpa endpoint /api/sync
      return { available: false, ok: false };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return { available: false, ok: false };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      conflict?: boolean;
      saved?: number;
      skippedStale?: number;
      latestRev?: number;
      latestUpdatedAt?: number;
    };
    if (!res.ok || data?.ok !== true) {
      return { available: true, ok: false };
    }
    const isConflict = Boolean(data.conflict) || (data.skippedStale || 0) > 0;
    const latestRev =
      typeof data.latestRev === 'number' && Number.isFinite(data.latestRev) && data.latestRev > 0
        ? Math.floor(data.latestRev)
        : typeof data.latestUpdatedAt === 'number' && Number.isFinite(data.latestUpdatedAt) && data.latestUpdatedAt > 0
          ? Math.floor(data.latestUpdatedAt)
          : undefined;
    return {
      available: true,
      ok: true,
      conflict: isConflict,
      skippedStale: isConflict,
      latestRev,
      latestUpdatedAt: data.latestUpdatedAt ?? latestRev,
    };
  } catch {
    return { available: true, ok: false };
  }
}

/**
 * Mencoba flush cepat saat tab ditutup / berpindah halaman menggunakan keepalive.
 * Hanya berjalan bila ukuran payload aman untuk batas browser keepalive (<= 60 KB).
 */
export function pushRemoteStateKeepalive(
  state: AppState,
  options: PushRemoteOptions
): void {
  try {
    const body = JSON.stringify(buildSyncPayload(state, options));
    if (body.length > 60_000) return;
    void fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body,
    }).catch(() => {});
  } catch {
    // Abaikan error saat halaman sedang ditutup
  }
}


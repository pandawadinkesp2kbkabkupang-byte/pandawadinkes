import { AbkPosition, AppState, ArticleItem, Employee, GalleryItem, UserAccount } from '../types';
import { createSeedState } from '../data/seed';
import { ensureOfficialPetaPositions } from '../data/petaJabatanResmi';
import { loadDeletedOfficialAbkIds } from './deletedAbkStore';
import { reconcileStateWithMasterEmployees } from './masterSync';

export const STORAGE_KEY = 'pandawa_dinkesp2kb_state_v2';
export const STATE_UPDATED_AT_KEY = 'pandawa_dinkesp2kb_state_updated_at_v2';
export const STATE_REV_KEY = 'pandawa_dinkesp2kb_state_rev_v2';
const AUTO_BACKUP_KEY = 'pandawa_dinkesp2kb_autobackup_v2';

const asStr = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : v === null || v === undefined ? fallback : String(v);

const REMOVED_NAME_RE = /yohanis\s*b\.?\s*neno|fransiskus\s*x\.?\s*oematan/i;
const REMOVED_LOG_RE = /yohanis\s*b\.?\s*neno|fransiskus\s*x\.?\s*oematan|822\.3\/014\/umpeg-dinkes\/2026/i;
const LEGACY_DUMMY_EMPLOYEE_ID_RE = /^(emp-0\d{2}|emp-pkm-\d+-\d+|emp-surplus-\d+)$/;
const LEGACY_DUMMY_KADIS_RE = /drg\.?\s*yoel\s*laitabun/i;
const LEGACY_DUMMY_LOG_IDS = new Set(['log-3']);

export function isLegacySeedEmployeeId(id: string | undefined | null): boolean {
  return LEGACY_DUMMY_EMPLOYEE_ID_RE.test(asStr(id).trim());
}

export function hasPersistedState(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function getLocalStateUpdatedAt(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(STATE_UPDATED_AT_KEY);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function setLocalStateUpdatedAt(timestamp: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (Number.isFinite(timestamp) && timestamp > 0) {
      localStorage.setItem(STATE_UPDATED_AT_KEY, String(Math.floor(timestamp)));
    }
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function getLocalStateRev(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(STATE_REV_KEY);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function setLocalStateRev(rev: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (Number.isFinite(rev) && rev > 0) {
      localStorage.setItem(STATE_REV_KEY, String(Math.floor(rev)));
    }
  } catch {
    // Ignore storage quota issues gracefully
  }
}

function stripHeavyThumbnailsForQuota(state: AppState): AppState {
  let changed = false;
  const employees = state.employees.map((emp) => {
    if (!Array.isArray(emp.dokumenPendukung) || emp.dokumenPendukung.length === 0) {
      return emp;
    }
    let docsChanged = false;
    const cleanedDocs = emp.dokumenPendukung.map((doc) => {
      if (doc && typeof doc.previewThumbDataUrl === 'string' && doc.previewThumbDataUrl.length > 0) {
        docsChanged = true;
        const { previewThumbDataUrl: _omit, ...rest } = doc;
        return rest;
      }
      return doc;
    });
    if (!docsChanged) return emp;
    changed = true;
    return { ...emp, dokumenPendukung: cleanedDocs };
  });
  return changed ? { ...state, employees } : state;
}

function scrubEmployees(list: Employee[]): Employee[] {
  return list.filter(
    (e) => !REMOVED_NAME_RE.test(e.nama || '') && !isLegacySeedEmployeeId(e.id)
  );
}

function scrubActivityLogs<T extends { id?: string; pengguna?: string; detail?: string; aksi?: string }>(
  logs: T[]
): T[] {
  return logs.filter(
    (log) =>
      !LEGACY_DUMMY_LOG_IDS.has(asStr(log.id).trim()) &&
      !REMOVED_LOG_RE.test(log.pengguna || '') &&
      !REMOVED_LOG_RE.test(log.detail || '') &&
      !REMOVED_LOG_RE.test(log.aksi || '')
  );
}

function scrubSettings<T extends Record<string, unknown>>(settings: T): T {
  const next: Record<string, unknown> = { ...settings };
  if (REMOVED_NAME_RE.test(asStr(next.namaKasubag))) {
    next.namaKasubag = '';
    next.nipKasubag = '';
  }
  if (REMOVED_NAME_RE.test(asStr(next.namaBendahara))) {
    next.namaBendahara = '';
    next.nipBendahara = '';
  }
  if (LEGACY_DUMMY_KADIS_RE.test(asStr(next.namaKadis))) {
    next.namaKadis = '';
    if (asStr(next.nipKadis).trim() === '196704121996031004') {
      next.nipKadis = '';
    }
  }
  return next as T;
}

export function normalizeStoredEmployee(raw: unknown, idx = 0): Employee | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Partial<Employee>;
  const validStatus =
    e.statusKepegawaian && ['PNS', 'CPNS', 'PPPK', 'Non-ASN'].includes(e.statusKepegawaian)
      ? e.statusKepegawaian
      : 'PNS';
  return {
    id: asStr(e.id).trim() || `emp-local-${idx + 1}`,
    no: Number.isFinite(Number(e.no)) ? Number(e.no) : idx + 1,
    nama: asStr(e.nama, 'Tanpa Nama') || 'Tanpa Nama',
    tanggalLahir: asStr(e.tanggalLahir),
    jenisKelamin: e.jenisKelamin === 'P' ? 'P' : 'L',
    nip: asStr(e.nip),
    nik: asStr(e.nik),
    npwp: asStr(e.npwp),
    pangkat: asStr(e.pangkat),
    golRuang: asStr(e.golRuang),
    jabatan: asStr(e.jabatan),
    pendidikan: asStr(e.pendidikan),
    jurusan: asStr(e.jurusan),
    tmtCpns: asStr(e.tmtCpns),
    tubelMulai: asStr(e.tubelMulai),
    tubelSelesai: asStr(e.tubelSelesai),
    spptTanggal: asStr(e.spptTanggal),
    spptAsal: asStr(e.spptAsal),
    tempatBertugas: asStr(e.tempatBertugas),
    keterangan: asStr(e.keterangan),
    statusKepegawaian: validStatus,
    bupAge: e.bupAge === 60 ? 60 : 58,
    tmtKgbTerakhir: asStr(e.tmtKgbTerakhir),
    tmtPangkatTerakhir: asStr(e.tmtPangkatTerakhir),
    strBerlakuSampai: asStr(e.strBerlakuSampai),
    kontrakBerakhir: asStr(e.kontrakBerakhir),
    gajiPokok: Number.isFinite(Number(e.gajiPokok)) ? Number(e.gajiPokok) : 0,
    telepon: asStr(e.telepon),
    ...(typeof e.driveFolderUrl === 'string' && e.driveFolderUrl ? { driveFolderUrl: e.driveFolderUrl } : {}),
    ...(Array.isArray(e.dokumenPendukung) ? { dokumenPendukung: e.dokumenPendukung } : {}),
  };
}

function normalizeEmployeeList(raw: unknown): Employee[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => normalizeStoredEmployee(item, idx))
    .filter((item): item is Employee => item !== null);
}

function normalizeAbkList(raw: unknown, fallback: AbkPosition[]): AbkPosition[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const list = raw
    .filter((item): item is Partial<AbkPosition> => Boolean(item && typeof item === 'object'))
    .map((p, idx) => ({
      id: asStr(p.id).trim() || `abk-local-${idx + 1}`,
      unitId: asStr(p.unitId),
      unitName: asStr(p.unitName),
      cluster:
        p.cluster && ['DINKES', 'LABKESDA', 'PUSKESMAS'].includes(p.cluster)
          ? p.cluster
          : ('PUSKESMAS' as const),
      jabatan: asStr(p.jabatan),
      kelasJabatan: Number.isFinite(Number(p.kelasJabatan)) ? Number(p.kelasJabatan) : 7,
      standarAbk: Number.isFinite(Number(p.standarAbk)) ? Number(p.standarAbk) : 0,
      kuotaKemenkes: Number.isFinite(Number(p.kuotaKemenkes)) ? Number(p.kuotaKemenkes) : 0,
      usulanFormasi: Number.isFinite(Number(p.usulanFormasi)) ? Number(p.usulanFormasi) : 0,
    }));
  if (list.length === 0) return fallback;
  const hydrated = ensureOfficialPetaPositions(list);
  const deletedOfficialIds = loadDeletedOfficialAbkIds();
  return deletedOfficialIds.size > 0
    ? hydrated.filter((p) => !deletedOfficialIds.has(p.id))
    : hydrated;
}

function normalizeArticlesList(raw: unknown, fallback: ArticleItem[]): ArticleItem[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter((item): item is Partial<ArticleItem> => Boolean(item && typeof item === 'object'))
    .map((a, idx) => ({
      id: asStr(a.id).trim() || `art-local-${idx + 1}`,
      judul: asStr(a.judul, 'Informasi Kepegawaian') || 'Informasi Kepegawaian',
      ringkasan: asStr(a.ringkasan),
      isi: asStr(a.isi),
      kategori: asStr(a.kategori),
      tanggal: asStr(a.tanggal),
      penulis: asStr(a.penulis),
      gambar: asStr(a.gambar),
    }));
}

function normalizeGalleryList(raw: unknown, fallback: GalleryItem[]): GalleryItem[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter((item): item is Partial<GalleryItem> => Boolean(item && typeof item === 'object'))
    .map((g, idx) => ({
      id: asStr(g.id).trim() || `gal-local-${idx + 1}`,
      judul: asStr(g.judul, 'Dokumentasi') || 'Dokumentasi',
      lokasi: asStr(g.lokasi),
      tanggal: asStr(g.tanggal),
      kategori: asStr(g.kategori),
      gambar: asStr(g.gambar),
    }));
}

function normalizeUsersList(raw: unknown, fallback: UserAccount[]): UserAccount[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const list = raw
    .filter((item): item is Partial<UserAccount> => Boolean(item && typeof item === 'object'))
    .map((u, idx) => {
      let migrated =
        u.username === 'superadmin' && u.nama === 'Melkisedek M. Timate, S.Kom'
          ? { ...u, nama: 'Maryati', jabatan: 'Super Admin Kepegawaian' }
          : u;
      if (REMOVED_NAME_RE.test(asStr(migrated.nama))) {
        migrated = {
          ...migrated,
          nama:
            migrated.role === 'keuangan'
              ? 'Bendahara Gaji / Keuangan'
              : 'Admin Kepegawaian',
          nip: '-',
        };
      }
      if (migrated.username === 'pimpinan' && LEGACY_DUMMY_KADIS_RE.test(asStr(migrated.nama))) {
        migrated = {
          ...migrated,
          nama: 'Kepala Dinas Kesehatan P2KB',
          nip: '-',
        };
      }
      const username = asStr(migrated.username);
      const rawPass = asStr(migrated.password).trim();
      const seedMatch = fallback.find(
        (f) => f.username.toLowerCase() === username.toLowerCase()
      );
      const restoredPassword =
        !rawPass || /^pbkdf2\$/i.test(rawPass)
          ? seedMatch?.password || '123'
          : asStr(migrated.password);
      return {
        id: asStr(migrated.id).trim() || `usr-local-${idx + 1}`,
        username,
        password: restoredPassword,
        nama: asStr(migrated.nama, 'Pengguna') || 'Pengguna',
        nip: asStr(migrated.nip, '-'),
        jabatan: asStr(migrated.jabatan),
        role: migrated.role || 'admin_kepegawaian',
        aktif: migrated.aktif !== false,
        ...(migrated.assignedUnit ? { assignedUnit: asStr(migrated.assignedUnit) } : {}),
      } as UserAccount;
    });
  return list.length > 0 ? list : fallback;
}

export function normalizeParsedState(parsed: Partial<AppState>): {
  state: AppState;
  hadLegacySeed: boolean;
} {
  const seed = createSeedState();
  const migratedUsers = normalizeUsersList(parsed.users, seed.users);
  const hasSavedEmployees = Array.isArray(parsed.employees);
  const rawEmployees = hasSavedEmployees ? normalizeEmployeeList(parsed.employees) : seed.employees;
  const legacyCountBefore = rawEmployees.filter((e) => isLegacySeedEmployeeId(e.id)).length;
  const migratedEmployees = scrubEmployees(
    rawEmployees.map((e) =>
      e.id?.startsWith('emp-pkm-') && e.statusKepegawaian !== 'Non-ASN' && /^\d{17}$/.test(e.nip || '')
        ? { ...e, nip: `${e.nip.slice(0, 15)}0${e.nip.slice(15)}` }
        : e
    )
  );
  const reconciled = reconcileStateWithMasterEmployees({
    employees: migratedEmployees,
    cutiRecords: Array.isArray(parsed.cutiRecords) ? parsed.cutiRecords : [],
    mutasiRecords: Array.isArray(parsed.mutasiRecords) ? parsed.mutasiRecords : [],
    kpLogs: Array.isArray(parsed.kpLogs) ? parsed.kpLogs : [],
    kgbRecords: Array.isArray(parsed.kgbRecords) ? parsed.kgbRecords : [],
  });
  const state: AppState = {
    ...seed,
    ...parsed,
    employees: migratedEmployees,
    cutiRecords: reconciled.cutiRecords,
    mutasiRecords: reconciled.mutasiRecords,
    kpLogs: reconciled.kpLogs,
    kgbRecords: reconciled.kgbRecords.filter(
      (k) => !/822\.3\/014\/umpeg-dinkes\/2026/i.test(k.nomorNota || '')
    ),
    abkPositions: normalizeAbkList(parsed.abkPositions, seed.abkPositions),
    articles: normalizeArticlesList(parsed.articles, seed.articles),
    gallery: normalizeGalleryList(parsed.gallery, seed.gallery),
    users: migratedUsers,
    activityLogs: scrubActivityLogs(
      Array.isArray(parsed.activityLogs) ? parsed.activityLogs : []
    ),
    settings: scrubSettings({
      ...seed.settings,
      ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
    }),
  };
  return {
    state,
    hadLegacySeed: legacyCountBefore > 0,
  };
}

export function parseStateFromRawJson(raw: string): {
  state: AppState;
  hadLegacySeed: boolean;
} | null {
  try {
    const parsed = JSON.parse(raw) as Partial<AppState> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeParsedState(parsed);
  } catch {
    return null;
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const result = parseStateFromRawJson(raw);
    if (!result) return createSeedState();
    // Jika ditemukan baris dummy seed lama yang tersisa di cache browser, bersihkan permanen
    if (result.hadLegacySeed) {
      saveState(result.state, { bumpTimestamp: false });
    }
    return result.state;
  } catch {
    return createSeedState();
  }
}

export interface SaveStateOptions {
  bumpTimestamp?: boolean;
  updatedAt?: number;
  rev?: number;
}

export function saveState(state: AppState, options?: SaveStateOptions): number {
  const nextTs =
    typeof options?.updatedAt === 'number' && Number.isFinite(options.updatedAt) && options.updatedAt > 0
      ? Math.floor(options.updatedAt)
      : options?.bumpTimestamp
        ? Date.now()
        : getLocalStateUpdatedAt();
  const nextRev =
    typeof options?.rev === 'number' && Number.isFinite(options.rev) && options.rev > 0
      ? Math.floor(options.rev)
      : 0;

  const commitMeta = () => {
    if (nextTs > 0) {
      setLocalStateUpdatedAt(nextTs);
    }
    if (nextRev > 0) {
      setLocalStateRev(nextRev);
    }
  };

  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(
      AUTO_BACKUP_KEY,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        recordCount: state.employees.length,
        abkCount: state.abkPositions.length,
      })
    );
    commitMeta();
  } catch {
    // Fallback 1: remove legacy auto-backup metadata snapshot if quota is tight and retry main key
    try {
      localStorage.removeItem(AUTO_BACKUP_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      commitMeta();
    } catch {
      // Fallback 2: strip embedded base64 preview thumbnails (keep Drive links, scan results, & all metadata)
      try {
        const compactState = stripHeavyThumbnailsForQuota(state);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState));
        commitMeta();
      } catch {
        // Ignore storage quota issues gracefully — state remains intact in memory & syncs to D1
      }
    }
  }
  return nextTs;
}

export function exportJsonBackup(state: AppState): void {
  const payload = {
    application: 'PANDAWA-DINKESP2KB Kabupaten Kupang',
    exportedAt: new Date().toISOString(),
    totalEmployees: state.employees.length,
    totalAbkPositions: state.abkPositions.length,
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_PANDAWA_DINKESP2KB_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseJsonBackup(file: File): Promise<AppState> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const candidate = parsed?.data ?? parsed?.snapshot ?? parsed;
  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.employees)) {
    throw new Error('Format berkas JSON backup tidak valid (tidak ditemukan daftar pegawai).');
  }
  const seed = createSeedState();
  const normalizedEmployees = scrubEmployees(normalizeEmployeeList(candidate.employees));
  const reconciled = reconcileStateWithMasterEmployees({
    employees: normalizedEmployees,
    cutiRecords: Array.isArray(candidate.cutiRecords) ? candidate.cutiRecords : [],
    mutasiRecords: Array.isArray(candidate.mutasiRecords) ? candidate.mutasiRecords : [],
    kpLogs: Array.isArray(candidate.kpLogs) ? candidate.kpLogs : [],
    kgbRecords: Array.isArray(candidate.kgbRecords) ? candidate.kgbRecords : [],
  });
  return {
    ...seed,
    ...candidate,
    employees: normalizedEmployees,
    cutiRecords: reconciled.cutiRecords,
    mutasiRecords: reconciled.mutasiRecords,
    kpLogs: reconciled.kpLogs,
    kgbRecords: reconciled.kgbRecords.filter(
      (k) => !/822\.3\/014\/umpeg-dinkes\/2026/i.test(k.nomorNota || '')
    ),
    abkPositions: normalizeAbkList(candidate.abkPositions, seed.abkPositions),
    articles: normalizeArticlesList(candidate.articles, seed.articles),
    gallery: normalizeGalleryList(candidate.gallery, seed.gallery),
    users: normalizeUsersList(candidate.users, seed.users),
    activityLogs: scrubActivityLogs(Array.isArray(candidate.activityLogs) ? candidate.activityLogs : []),
    settings: scrubSettings({
      ...seed.settings,
      ...(candidate.settings && typeof candidate.settings === 'object' ? candidate.settings : {}),
    }),
  };
}

export function resetToSeedState(): AppState {
  const seed = createSeedState();
  saveState(seed, { bumpTimestamp: true });
  return seed;
}

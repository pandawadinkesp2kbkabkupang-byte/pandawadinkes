import { AppState } from '../types';
import { createSeedState } from '../data/seed';

const STORAGE_KEY = 'pandawa_dinkesp2kb_state_v2';
const AUTO_BACKUP_KEY = 'pandawa_dinkesp2kb_autobackup_v2';

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const seed = createSeedState();
    const rawUsers = Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seed.users;
    const migratedUsers = rawUsers.map((u) =>
      u.username === 'superadmin' && u.nama === 'Melkisedek M. Timate, S.Kom'
        ? { ...u, nama: 'Maryati', jabatan: 'Super Admin Kepegawaian' }
        : u
    );
    const rawEmployees = Array.isArray(parsed.employees) ? parsed.employees : seed.employees;
    const migratedEmployees = rawEmployees.map((e) =>
      e.id?.startsWith('emp-pkm-') && e.statusKepegawaian !== 'Non-ASN' && /^\d{17}$/.test(e.nip || '')
        ? { ...e, nip: `${e.nip.slice(0, 15)}0${e.nip.slice(15)}` }
        : e
    );
    return {
      ...seed,
      ...parsed,
      employees: migratedEmployees,
      abkPositions: Array.isArray(parsed.abkPositions) && parsed.abkPositions.length > 0 ? parsed.abkPositions : seed.abkPositions,
      users: migratedUsers,
      settings: { ...seed.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createSeedState();
  }
}

export function saveState(state: AppState): void {
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(
      AUTO_BACKUP_KEY,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        recordCount: state.employees.length,
        snapshot: state,
      })
    );
  } catch {
    // Ignore storage quota issues gracefully
  }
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
  const candidate = parsed.data ?? parsed.snapshot ?? parsed;
  if (!candidate || !Array.isArray(candidate.employees)) {
    throw new Error('Format berkas JSON backup tidak valid (tidak ditemukan daftar pegawai).');
  }
  const seed = createSeedState();
  return {
    ...seed,
    ...candidate,
    settings: { ...seed.settings, ...(candidate.settings || {}) },
  };
}

export function resetToSeedState(): AppState {
  const seed = createSeedState();
  saveState(seed);
  return seed;
}

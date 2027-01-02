export const DELETED_OFFICIAL_ABK_KEY = 'pandawa_deleted_official_abk_v1';

export function loadDeletedOfficialAbkIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_OFFICIAL_ABK_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0))
      : new Set();
  } catch {
    return new Set();
  }
}

function notifyAuxChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('pandawa:aux-changed', { detail: { key: DELETED_OFFICIAL_ABK_KEY } }));
}

export function markOfficialAbkDeleted(id: string): void {
  if (typeof localStorage === 'undefined' || !id.startsWith('official-')) return;
  try {
    const set = loadDeletedOfficialAbkIds();
    if (set.has(id)) return;
    set.add(id);
    localStorage.setItem(DELETED_OFFICIAL_ABK_KEY, JSON.stringify(Array.from(set)));
    notifyAuxChanged();
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function unmarkOfficialAbkDeleted(id: string): void {
  if (typeof localStorage === 'undefined' || !id.startsWith('official-')) return;
  try {
    const set = loadDeletedOfficialAbkIds();
    if (!set.delete(id)) return;
    localStorage.setItem(DELETED_OFFICIAL_ABK_KEY, JSON.stringify(Array.from(set)));
    notifyAuxChanged();
  } catch {
    // Ignore storage quota issues gracefully
  }
}

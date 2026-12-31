import {
  AbkPosition,
  AppState,
  CutiRecord,
  Employee,
  KgbSyncRecord,
  KpLog,
  MutasiRecord,
  UserAccount,
  UserRole,
  WorkspaceSection,
} from '../types';

/** Strict menu-level RBAC matrix to prevent accidental or intentional data sabotage */
export const ALLOWED_SECTIONS_BY_ROLE: Record<UserRole, WorkspaceSection[]> = {
  super_admin: ['dashboard', 'pegawai', 'abk', 'layanan', 'keuangan', 'pengaturan'],
  admin_kepegawaian: ['dashboard', 'pegawai', 'abk', 'layanan'],
  keuangan: ['dashboard', 'keuangan'],
  pimpinan: ['dashboard', 'abk'],
};

export const ROLE_ACCESS_SUMMARY: Record<UserRole, string> = {
  super_admin: 'Akses penuh seluruh 6 menu, impor/ekspor, hapus massal & manajemen akun.',
  admin_kepegawaian: 'Akses Dashboard, Master Pegawai (tanpa hapus data), ABK & Layanan ASN.',
  keuangan: 'Akses terbatas: Dashboard & Sinkronisasi Sub Bagian Keuangan (KGB).',
  pimpinan: 'Mode pantau eksekutif (baca saja): Dashboard & Peta Jabatan/ABK.',
};

export function canAccessSection(role: UserRole, section: WorkspaceSection): boolean {
  return ALLOWED_SECTIONS_BY_ROLE[role]?.includes(section) ?? false;
}

export function canDeleteEmployees(role: UserRole): boolean {
  return role === 'super_admin';
}

export function canDeleteAllEmployees(role: UserRole): boolean {
  return role === 'super_admin';
}

export function canEditAbk(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin_kepegawaian';
}

/**
 * Returns the exact unit name the user is locked to, or null if the user has
 * full cross-unit access across all 36 units (Dinkes Induk, Labkesda, 26 Puskesmas).
 * Super Admin is always unscoped.
 */
export function getScopedUnit(user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined): string | null {
  if (!user || user.role === 'super_admin') return null;
  const raw = (user.assignedUnit ?? '').trim();
  if (!raw || raw.toUpperCase() === 'ALL') return null;
  return raw;
}

export function getScopedUnitLabel(user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined): string {
  return getScopedUnit(user) ?? 'Seluruh 36 Unit Kerja';
}

export function isUnitAllowed(
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined,
  unitName: string | undefined | null
): boolean {
  const scoped = getScopedUnit(user);
  if (!scoped) return true;
  if (!unitName) return false;
  return unitName.trim().toLowerCase() === scoped.toLowerCase();
}

export function scopeEmployees(
  employees: Employee[],
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined
): Employee[] {
  const scoped = getScopedUnit(user);
  if (!scoped) return employees;
  const target = scoped.toLowerCase();
  return employees.filter((e) => e.tempatBertugas.trim().toLowerCase() === target);
}

export function scopeAbkPositions(
  positions: AbkPosition[],
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined
): AbkPosition[] {
  const scoped = getScopedUnit(user);
  if (!scoped) return positions;
  const target = scoped.toLowerCase();
  return positions.filter((p) => p.unitName.trim().toLowerCase() === target);
}

export function scopeCutiRecords(
  records: CutiRecord[],
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined
): CutiRecord[] {
  const scoped = getScopedUnit(user);
  if (!scoped) return records;
  const target = scoped.toLowerCase();
  return records.filter((r) => r.unit.trim().toLowerCase() === target);
}

export function scopeMutasiRecords(
  records: MutasiRecord[],
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined
): MutasiRecord[] {
  const scoped = getScopedUnit(user);
  if (!scoped) return records;
  const target = scoped.toLowerCase();
  return records.filter(
    (r) =>
      r.unitAsal.trim().toLowerCase() === target ||
      r.unitTujuan.trim().toLowerCase() === target
  );
}

export function scopeKpLogs(
  logs: KpLog[],
  scopedEmployeeIds: Set<string>,
  hasScope: boolean
): KpLog[] {
  if (!hasScope) return logs;
  return logs.filter((l) => scopedEmployeeIds.has(l.employeeId));
}

export function scopeKgbRecords(
  records: KgbSyncRecord[],
  scopedEmployeeIds: Set<string>,
  hasScope: boolean
): KgbSyncRecord[] {
  if (!hasScope) return records;
  return records.filter((r) => scopedEmployeeIds.has(r.employeeId));
}

/**
 * Produces a unit-scoped view of AppState so every chart, KPI, table, export,
 * and action dropdown reflects only the user's assigned Puskesmas / Dinas unit.
 */
export function scopeStateForUser(
  state: AppState,
  user: Pick<UserAccount, 'role' | 'assignedUnit'> | null | undefined
): AppState {
  const scoped = getScopedUnit(user);
  if (!scoped) return state;

  const employees = scopeEmployees(state.employees, user);
  const empIds = new Set(employees.map((e) => e.id));

  return {
    ...state,
    employees,
    abkPositions: scopeAbkPositions(state.abkPositions, user),
    cutiRecords: scopeCutiRecords(state.cutiRecords, user),
    mutasiRecords: scopeMutasiRecords(state.mutasiRecords, user),
    kpLogs: scopeKpLogs(state.kpLogs, empIds, true),
    kgbRecords: scopeKgbRecords(state.kgbRecords, empIds, true),
  };
}

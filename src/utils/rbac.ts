import { UserRole, WorkspaceSection } from '../types';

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

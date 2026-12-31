import React, { useState } from 'react';
import {
  Briefcase,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { UserAccount, UserRole, WorkspaceSection } from '../../types';
import { KupangCrestLogo, PandawaLogo } from '../common/BrandLogos';
import { canAccessSection } from '../../utils/rbac';

interface WorkspaceShellProps {
  currentUser: UserAccount;
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onLogout: () => void;
  warningCount: number;
  children: React.ReactNode;
}

const ROLE_DISPLAY: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin_kepegawaian: 'Admin Kepegawaian',
  keuangan: 'Sub Bag Keuangan',
  pimpinan: 'Pimpinan',
};

const SECTION_TITLES: Record<WorkspaceSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Eksekutif & Radar Peringatan Dini',
    subtitle: 'Ringkasan real-time kepegawaian 36 unit kerja Kabupaten Kupang',
  },
  pegawai: {
    title: 'Master Data Pegawai (16 Kolom Standar)',
    subtitle: 'Single source of truth dengan impor/ekspor Excel round-trip & cetak surat resmi',
  },
  abk: {
    title: 'Peta Jabatan, ABK & Renbut SDMK',
    subtitle: 'Rekonsiliasi beban kerja riil mengecualikan Tugas Belajar aktif & redistribusi SPPT',
  },
  layanan: {
    title: 'Layanan Administrasi ASN Terpadu',
    subtitle: 'Kenaikan Pangkat, Cuti & Izin, Mutasi/SPPT/Plt-Plh, Pensiun BUP, dan DUK',
  },
  keuangan: {
    title: 'Sinkronisasi Sub Bagian Keuangan',
    subtitle: 'Pemantauan KGB 2 tahunan, perbandingan gaji pokok, dan Nota Pengantar KGB',
  },
  pengaturan: {
    title: 'Pemberitahuan, Backup & Pengaturan (CMS)',
    subtitle: 'Log aktivitas lintas-menu, cadangan JSON, manajemen akun, dan konten halaman depan',
  },
};

const NAV_ITEMS: {
  id: WorkspaceSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard & Radar', icon: LayoutDashboard },
  { id: 'pegawai', label: 'Master Pegawai', icon: Users },
  { id: 'abk', label: 'Peta Jabatan & ABK', icon: Network },
  { id: 'layanan', label: 'Layanan ASN', icon: Briefcase },
  { id: 'keuangan', label: 'Sinkron Keuangan', icon: Wallet },
  { id: 'pengaturan', label: 'Log & Pengaturan', icon: Settings },
];

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  currentUser,
  activeSection,
  onSelectSection,
  onLogout,
  warningCount,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const meta = SECTION_TITLES[activeSection];
  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessSection(currentUser.role, item.id));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Precision Sticky Top Header — Deep Emerald/Teal matching Public Front Page */}
      <header className="no-print sticky top-0 z-30 shadow-sm">
        {/* Top Brand & User Bar */}
        <div className="bg-teal-950 text-white border-b border-teal-800/80">
          <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-teal-100 hover:bg-teal-900 hover:text-white"
                aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
              <KupangCrestLogo className="w-8 h-8 shrink-0" />
              <PandawaLogo onDark className="w-8 h-8 shrink-0" />
              <div className="min-w-0 leading-tight">
                <p className="text-sm font-extrabold tracking-tight text-white truncate">
                  PANDAWA-DINKESP2KB
                </p>
                <p className="text-[11px] text-teal-200/90 hidden sm:block truncate">
                  Pangkalan Data Pegawai · Sub Bag Umum &amp; Kepegawaian Kab. Kupang
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 text-xs">
              <div className="hidden md:flex items-center gap-2 text-right leading-tight">
                <div>
                  <p className="font-semibold text-white truncate max-w-[200px]">
                    {currentUser.nama}
                  </p>
                  <p className="text-[11px] text-amber-300 font-medium">
                    {ROLE_DISPLAY[currentUser.role]} ·{' '}
                    {currentUser.role !== 'super_admin' &&
                    currentUser.assignedUnit &&
                    currentUser.assignedUnit !== 'ALL'
                      ? currentUser.assignedUnit
                      : currentUser.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-900 border border-teal-700 text-teal-50 font-semibold hover:bg-teal-800 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar ke Portal</span>
                <span className="sm:hidden">Keluar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Precision Horizontal Navigation Bar */}
        <nav
          className="hidden lg:block bg-teal-900 border-b border-teal-800"
          aria-label="Menu Utama Ruang Kerja"
        >
          <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 h-full overflow-x-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`h-full inline-flex items-center gap-2 px-3.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-amber-400 text-white bg-teal-800/70'
                        : 'border-transparent text-teal-100/90 hover:text-white hover:bg-teal-800/40'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-400' : 'text-teal-300'}`} />
                    <span>{item.label}</span>
                    {item.id === 'dashboard' && warningCount > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-amber-300 font-bold">
                        ({warningCount})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-medium text-teal-200/80 whitespace-nowrap shrink-0">
              36 Unit Kerja · Kabupaten Kupang, NTT
            </span>
          </div>
        </nav>

        {/* Mobile / Tablet Collapsible Menu */}
        {mobileOpen && (
          <nav
            className="lg:hidden bg-teal-900 border-b border-teal-800 px-4 py-2.5 space-y-1 shadow-lg"
            aria-label="Menu Ruang Kerja Mobile"
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-teal-100 hover:bg-teal-800/70 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-teal-300'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'dashboard' && warningCount > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-amber-300">
                      {warningCount}
                    </span>
                  )}
                </button>
              );
            })}
            <div className="pt-2 mt-2 border-t border-teal-800 px-1 flex items-center justify-between text-[11px] text-teal-200">
              <span className="truncate font-medium">{currentUser.nama}</span>
              <span className="text-amber-300 shrink-0 ml-2">{ROLE_DISPLAY[currentUser.role]}</span>
            </div>
          </nav>
        )}
      </header>

      {/* Spacious Full-Width Main Workspace */}
      <main className="flex-1 w-full min-w-0 max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
        <div className="no-print pb-3 border-b border-slate-200/80 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              {meta.title}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">{meta.subtitle}</p>
          </div>
        </div>

        {children}
      </main>
    </div>
  );
};

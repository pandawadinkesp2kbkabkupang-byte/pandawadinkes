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

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <PandawaLogo className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white tracking-tight truncate">PANDAWA</p>
            <p className="text-[11px] text-teal-300 truncate">DinkesP2KB Kupang</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white"
          aria-label="Tutup menu samping"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu Ruang Kerja">
        {NAV_ITEMS.map((item) => {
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
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'dashboard' && warningCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-amber-300">
                  {warningCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="flex items-center gap-2.5">
          <KupangCrestLogo className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{currentUser.nama}</p>
            <p className="text-[11px] text-slate-400 truncate">{ROLE_DISPLAY[currentUser.role]}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-slate-700 text-slate-200 text-xs font-medium hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar ke Portal Publik
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-900 text-white z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-slate-900 text-white h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">{meta.title}</h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <span className="hidden md:inline text-slate-500">
              {ROLE_DISPLAY[currentUser.role]} ·{' '}
              <strong className="text-slate-800">{currentUser.username}</strong>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

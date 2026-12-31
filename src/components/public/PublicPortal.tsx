import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Battery,
  Building2,
  ChevronLeft,
  ChevronRight,
  Database,
  FileCheck2,
  FlaskConical,
  GraduationCap,
  Home,
  Hospital,
  Landmark,
  Lock,
  MapPin,
  Scale,
  ShieldCheck,
  Signal,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { ChartConfiguration } from 'chart.js';
import { AppSettings, ArticleItem, Employee, GalleryItem } from '../../types';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from '../../data/units';
import { ASSETS } from '../../data/seed';
import { formatIndoDate, getEmployeeCluster } from '../../utils/calculations';
import { KupangCrestLogo, PandawaLogo } from '../common/BrandLogos';
import { ChartCanvas } from '../common/ChartCanvas';
import { KupangFacilityMap } from './KupangFacilityMap';

interface PublicPortalProps {
  employees: Employee[];
  articles: ArticleItem[];
  gallery: GalleryItem[];
  settings: AppSettings;
  onOpenLogin: () => void;
}

export const PublicPortal: React.FC<PublicPortalProps> = ({
  employees,
  articles,
  gallery,
  settings,
  onOpenLogin,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<ArticleItem | null>(null);
  const [selectedGallery, setSelectedGallery] = useState<GalleryItem | null>(null);
  const [glassTab, setGlassTab] = useState<'ALL' | 'DINKES' | 'UPTD'>('ALL');
  const [statFilter, setStatFilter] = useState<'ALL' | 'DINKES' | 'UPTD'>('ALL');
  const [showPromoModal, setShowPromoModal] = useState(() =>
    typeof window !== 'undefined' ? !window.location.search.includes('autostart=1') : true
  );

  // Close startup promo modal on Escape key
  useEffect(() => {
    if (!showPromoModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPromoModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPromoModal]);

  const handleOpenPromoArticle = () => {
    const targetArticle =
      articles.find((a) => a.judul.toLowerCase().includes('transformasi satu data')) || articles[0];
    setShowPromoModal(false);
    if (targetArticle) {
      setSelectedArticle(targetArticle);
    }
  };

  const handleExplorePromoSection = () => {
    setShowPromoModal(false);
    document.getElementById('sebaran')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Automatic 5-second article slider
  useEffect(() => {
    if (sliderPaused || articles.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % articles.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [sliderPaused, articles.length]);

  const stats = useMemo(() => {
    const pns = employees.filter((e) => e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS').length;
    const pppk = employees.filter((e) => e.statusKepegawaian === 'PPPK').length;
    const nonAsn = employees.filter((e) => e.statusKepegawaian === 'Non-ASN').length;
    const dinkes = employees.filter((e) => getEmployeeCluster(e.tempatBertugas) === 'DINKES').length;
    const nonDinkes = employees.length - dinkes;
    return { total: employees.length, pns, pppk, nonAsn, dinkes, nonDinkes };
  }, [employees]);

  const filteredStatEmployees = useMemo(() => {
    if (statFilter === 'ALL') return employees;
    if (statFilter === 'DINKES') {
      return employees.filter((e) => getEmployeeCluster(e.tempatBertugas) === 'DINKES');
    }
    return employees.filter((e) => getEmployeeCluster(e.tempatBertugas) !== 'DINKES');
  }, [employees, statFilter]);

  const analyticsSummary = useMemo(() => {
    const list = filteredStatEmployees;
    const total = list.length;
    const pns = list.filter((e) => e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS').length;
    const pppk = list.filter((e) => e.statusKepegawaian === 'PPPK').length;
    const nonAsn = list.filter((e) => e.statusKepegawaian === 'Non-ASN').length;
    const male = list.filter((e) => e.jenisKelamin === 'L').length;
    const female = list.filter((e) => e.jenisKelamin === 'P').length;
    const highEd = list.filter((e) => {
      const p = String(e.pendidikan || '').toUpperCase();
      return p.includes('S1') || p.includes('D4') || p.includes('PROFESI') || p.includes('SP') || p.includes('S2') || p.includes('S3');
    }).length;

    const currentYear = new Date().getFullYear();
    const ages = list
      .map((e) => {
        const y = parseInt((e.tanggalLahir || '').slice(0, 4), 10);
        if (!Number.isFinite(y) || y < 1945 || y > currentYear) return null;
        return currentYear - y;
      })
      .filter((a): a is number => a !== null);

    const avgAge = ages.length > 0 ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : 0;
    const asnPct = total > 0 ? Math.round(((pns + pppk) / total) * 1000) / 10 : 0;
    const highEdPct = total > 0 ? Math.round((highEd / total) * 1000) / 10 : 0;
    const femaleTenths = total > 0 ? Math.round((female / total) * 1000) : 0;
    const femalePct = femaleTenths / 10;
    const malePct = total > 0 ? (1000 - femaleTenths) / 10 : 0;

    return { total, pns, pppk, nonAsn, male, female, malePct, femalePct, asnPct, highEdPct, avgAge };
  }, [filteredStatEmployees]);

  const countByUnit = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of employees) {
      const unit = String(e.tempatBertugas || 'Tidak Diketahui');
      m.set(unit, (m.get(unit) || 0) + 1);
    }
    return m;
  }, [employees]);

  const compositionChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'doughnut',
      data: {
        labels: ['PNS & CPNS', 'PPPK', 'Non-ASN'],
        datasets: [
          {
            data: [analyticsSummary.pns, analyticsSummary.pppk, analyticsSummary.nonAsn],
            backgroundColor: ['#0F766E', '#F59E0B', '#94A3B8'],
            hoverBackgroundColor: ['#0D9488', '#D97706', '#64748B'],
            borderWidth: 3,
            borderColor: '#FFFFFF',
            hoverOffset: 8,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '76%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#042F2E',
            titleColor: '#FDE68A',
            bodyColor: '#F8FAFC',
            padding: 12,
            cornerRadius: 10,
            displayColors: true,
            titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 700 },
            bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
            callbacks: {
              label: (ctx) => {
                const v = Number(ctx.raw || 0);
                const pct = analyticsSummary.total > 0 ? ((v / analyticsSummary.total) * 100).toFixed(1) : '0.0';
                return ` ${ctx.label}: ${v} pegawai (${pct}%)`;
              },
            },
          },
        },
      },
    }),
    [analyticsSummary]
  );

  const ageSplineChartConfig = useMemo<ChartConfiguration>(() => {
    const labels = ['< 30 Thn', '30–39 Thn', '40–49 Thn', '50–55 Thn', '≥ 56 Thn'];
    const maleBins = [0, 0, 0, 0, 0];
    const femaleBins = [0, 0, 0, 0, 0];
    const currentYear = new Date().getFullYear();

    for (const e of filteredStatEmployees) {
      const y = parseInt((e.tanggalLahir || '').slice(0, 4), 10);
      if (!Number.isFinite(y) || y < 1945 || y > currentYear) continue;
      const age = currentYear - y;
      const idx = age < 30 ? 0 : age < 40 ? 1 : age < 50 ? 2 : age < 56 ? 3 : 4;
      if (e.jenisKelamin === 'L') maleBins[idx]++;
      else femaleBins[idx]++;
    }

    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Perempuan (P)',
            data: femaleBins,
            borderColor: '#0F766E',
            backgroundColor: 'rgba(15, 118, 110, 0.16)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.4,
            cubicInterpolationMode: 'monotone',
            pointBackgroundColor: '#0F766E',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: 4.5,
            pointHoverRadius: 7,
          },
          {
            label: 'Laki-laki (L)',
            data: maleBins,
            borderColor: '#F59E0B',
            backgroundColor: 'rgba(245, 158, 11, 0.14)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.4,
            cubicInterpolationMode: 'monotone',
            pointBackgroundColor: '#F59E0B',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: 4.5,
            pointHoverRadius: 7,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              usePointStyle: true,
              pointStyle: 'circle',
              boxWidth: 8,
              boxHeight: 8,
              padding: 16,
              color: '#334155',
              font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 },
            },
          },
          tooltip: {
            backgroundColor: '#042F2E',
            titleColor: '#FDE68A',
            bodyColor: '#F8FAFC',
            padding: 12,
            cornerRadius: 10,
            titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 700 },
            bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
          },
          x: {
            border: { display: false },
            grid: { display: false },
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 } },
          },
        },
      },
    };
  }, [filteredStatEmployees]);

  const educationChartConfig = useMemo<ChartConfiguration>(() => {
    const keys = ['D3', 'D4/S1', 'Profesi/Sp', 'S2/S3', 'Lainnya'] as const;
    const dinkesMap: Record<string, number> = { D3: 0, 'D4/S1': 0, 'Profesi/Sp': 0, 'S2/S3': 0, Lainnya: 0 };
    const labMap: Record<string, number> = { D3: 0, 'D4/S1': 0, 'Profesi/Sp': 0, 'S2/S3': 0, Lainnya: 0 };
    const pkmMap: Record<string, number> = { D3: 0, 'D4/S1': 0, 'Profesi/Sp': 0, 'S2/S3': 0, Lainnya: 0 };

    for (const e of filteredStatEmployees) {
      const p = String(e.pendidikan || '').toUpperCase();
      const bucket = p.includes('D3')
        ? 'D3'
        : p.includes('PROFESI') || p.includes('SP')
          ? 'Profesi/Sp'
          : p.includes('S2') || p.includes('S3')
            ? 'S2/S3'
            : p.includes('S1') || p.includes('D4')
              ? 'D4/S1'
              : 'Lainnya';
      const cl = getEmployeeCluster(e.tempatBertugas);
      if (cl === 'DINKES') dinkesMap[bucket]++;
      else if (cl === 'LABKESDA') labMap[bucket]++;
      else pkmMap[bucket]++;
    }

    return {
      type: 'bar',
      data: {
        labels: [...keys],
        datasets: [
          {
            label: 'Dinkes Induk',
            data: keys.map((k) => dinkesMap[k]),
            backgroundColor: '#0F766E',
            borderRadius: 5,
            maxBarThickness: 40,
          },
          {
            label: 'UPTD Labkesda',
            data: keys.map((k) => labMap[k]),
            backgroundColor: '#F59E0B',
            borderRadius: 5,
            maxBarThickness: 40,
          },
          {
            label: '26 Puskesmas',
            data: keys.map((k) => pkmMap[k]),
            backgroundColor: '#14B8A6',
            borderRadius: 5,
            maxBarThickness: 40,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              usePointStyle: true,
              pointStyle: 'rectRounded',
              boxWidth: 10,
              boxHeight: 10,
              padding: 14,
              color: '#334155',
              font: { family: 'Plus Jakarta Sans', size: 11.5, weight: 600 },
            },
          },
          tooltip: {
            backgroundColor: '#042F2E',
            titleColor: '#FDE68A',
            bodyColor: '#F8FAFC',
            padding: 12,
            cornerRadius: 10,
            titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 700 },
            bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
          },
        },
        scales: {
          y: {
            stacked: true,
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
          },
          x: {
            stacked: true,
            border: { display: false },
            grid: { display: false },
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 } },
          },
        },
      },
    };
  }, [filteredStatEmployees]);

  const rankChartConfig = useMemo<ChartConfiguration>(() => {
    const bins: Record<string, number> = {
      'Gol. IV (Pembina)': 0,
      'Gol. III (Penata)': 0,
      'Gol. II (Pengatur)': 0,
      'Gol. I (Juru)': 0,
      'PPPK (Gol. IX–X)': 0,
      'Non-ASN / Lainnya': 0,
    };

    for (const e of filteredStatEmployees) {
      const g = (e.golRuang || '').trim().toUpperCase();
      if (e.statusKepegawaian === 'PPPK') bins['PPPK (Gol. IX–X)']++;
      else if (e.statusKepegawaian === 'Non-ASN') bins['Non-ASN / Lainnya']++;
      else if (g.startsWith('IV')) bins['Gol. IV (Pembina)']++;
      else if (g.startsWith('III')) bins['Gol. III (Penata)']++;
      else if (g.startsWith('II')) bins['Gol. II (Pengatur)']++;
      else if (g.startsWith('I')) bins['Gol. I (Juru)']++;
      else bins['Non-ASN / Lainnya']++;
    }

    const total = filteredStatEmployees.length;
    return {
      type: 'bar',
      data: {
        labels: Object.keys(bins),
        datasets: [
          {
            label: 'Pegawai',
            data: Object.values(bins),
            backgroundColor: ['#042F2E', '#0F766E', '#14B8A6', '#5EEAD4', '#F59E0B', '#94A3B8'],
            borderRadius: 6,
            maxBarThickness: 26,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#042F2E',
            titleColor: '#FDE68A',
            bodyColor: '#F8FAFC',
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => {
                const v = Number(ctx.raw || 0);
                const pct = total > 0 ? ((v / total) * 100).toFixed(1) : '0.0';
                return ` ${v} pegawai (${pct}%)`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
          },
          y: {
            border: { display: false },
            grid: { display: false },
            ticks: { color: '#1E293B', font: { family: 'Plus Jakarta Sans', size: 11.5, weight: 600 } },
          },
        },
      },
    };
  }, [filteredStatEmployees]);

  const currentArticle = articles[slideIdx] || articles[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-clip">
      {/* Official Header: Modern Deep Teal-Emerald Atmospheric Backdrop */}
      <header className="sticky top-0 z-40 portal-header-bg border-b border-teal-400/20 shadow-lg shadow-teal-950/20">
        <div className="h-[3px] w-full bg-gradient-to-r from-amber-400 via-teal-300 to-amber-500" />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-8">
          <a href="#beranda" className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 lg:flex-initial shrink group">
            <span className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-white/95 p-1 shadow-sm ring-1 ring-white/30 shrink-0 transition-transform duration-200 group-hover:scale-[1.03]">
              <KupangCrestLogo className="w-full h-full" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] sm:text-[12.5px] font-bold tracking-wide text-white leading-[1.26] line-clamp-2 sm:max-w-[330px] drop-shadow-xs">
                Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang
              </p>
            </div>
          </a>

          <nav
            className="hidden lg:flex items-center gap-6 text-[13px] font-semibold text-teal-50/90 tracking-wide shrink-0"
            aria-label="Navigasi Portal Publik"
          >
            <a
              href="#layanan"
              className="py-1 border-b-2 border-transparent hover:text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Layanan
            </a>
            <a
              href="#sebaran"
              className="py-1 border-b-2 border-transparent hover:text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              36 Unit Kerja
            </a>
            <a
              href="#statistik"
              className="py-1 border-b-2 border-transparent hover:text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Statistik
            </a>
            <a
              href="#peta"
              className="py-1 border-b-2 border-transparent hover:text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Peta Faskes
            </a>
            <a
              href="#galeri"
              className="py-1 border-b-2 border-transparent hover:text-amber-300 hover:border-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Galeri
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex shrink-0">
              <PandawaLogo onDark className="w-9 h-9 shrink-0 ring-1 ring-white/25" />
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-300 shadow-sm shadow-black/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Login
            </button>
          </div>
        </div>

        {/* Running Text Ticker */}
        <div className="bg-slate-950/90 text-teal-50 border-t border-teal-400/20 overflow-hidden h-8 flex items-center">
          <div className="px-3 sm:px-4 h-full flex items-center bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 text-[11px] font-extrabold tracking-wide shrink-0 z-10">
            INFO KEPEGAWAIAN
          </div>
          <div className="overflow-hidden flex-1">
            <div className="marquee-track text-xs font-medium text-teal-50/95">
              <span className="pr-16 whitespace-nowrap">{settings.runningText}</span>
              <span className="pr-16 whitespace-nowrap" aria-hidden="true">{settings.runningText}</span>
            </div>
          </div>
        </div>
      </header>

      <main id="beranda" className="flex-1">
        {/* Hero Banner */}
        <section className="relative bg-teal-950 overflow-hidden">
          <div className="absolute inset-0">
            <img
              src={ASSETS.heroKupang}
              alt="Gedung Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-teal-950/78 to-teal-950/40" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
            <div className="max-w-2xl space-y-5">
              <p className="text-xs sm:text-sm font-medium text-amber-400">
                Sub Bagian Umum dan Kepegawaian · DinkesP2KB Kabupaten Kupang, NTT
              </p>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white leading-[1.12] tracking-tight headline-balance">
                PANDAWA-DINKESP2KB: Satu Data Kepegawaian Real-Time
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
                Pangkalan Data Pegawai — Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana
                Kabupaten Kupang, Terintegrasi.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors"
                >
                  Akses Ruang Kerja
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#peta"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 text-white border border-white/25 text-sm font-semibold hover:bg-white/20 transition-colors"
                >
                  <MapPin className="w-4 h-4" />
                  Jelajahi Peta Faskes
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Key Executive Metrics Strip (full-width below hero) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl shadow-sm divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">Total Pegawai Terpetakan</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">{stats.total}</p>
              <p className="text-xs text-slate-500 mt-1">
                {stats.dinkes} Dinkes Induk · {stats.nonDinkes} UPTD
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">Unit Kerja Terintegrasi</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-teal-800 tabular-nums mt-1">{UNITS.length}</p>
              <p className="text-xs text-slate-500 mt-1">9 Bidang · Labkesda · 26 Puskesmas</p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">ASN (PNS &amp; PPPK)</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">{stats.pns + stats.pppk}</p>
              <p className="text-xs text-slate-500 mt-1">
                {stats.pns} PNS/CPNS · {stats.pppk} PPPK
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">Standar Kolom Data</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 tabular-nums mt-1">16</p>
              <p className="text-xs text-slate-500 mt-1">Round-Trip Impor &amp; Ekspor Excel</p>
            </div>
          </div>
        </section>

        {/* Tata Laksana & Alur Layanan Kepegawaian — Split Mobile Showcase + Open 2x2 Grid */}
        <section id="layanan" className="scroll-mt-28 bg-white overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
            {/* Centered Two-Tone Editorial Header */}
            <div className="max-w-3xl mx-auto text-center mb-12 sm:mb-16">
              <p className="text-xs font-semibold tracking-wider uppercase text-teal-700">
                Tata Laksana &amp; Alur Layanan Kepegawaian
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 mt-2.5 headline-balance tracking-tight leading-tight">
                Standar Pengelolaan{' '}
                <span className="text-teal-700">Administrasi Kepegawaian</span> Terpadu Berbasis{' '}
                <span className="text-teal-700">Data Resmi</span>
              </h2>
              <p className="text-sm sm:text-[15px] text-slate-600 mt-3.5 leading-relaxed max-w-2xl mx-auto">
                Rangkaian mekanisme pembinaan, pengendalian, dan pelaporan administrasi ASN maupun Non-ASN
                secara tertib, akuntabel, dan terdokumentasi di lingkungan Dinas Kesehatan, Pengendalian Penduduk
                dan Keluarga Berencana Kabupaten Kupang.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
              {/* Left Column: Realistic Mobile Portal Preview over Soft Overlapping Emerald Circles */}
              <div className="lg:col-span-5 relative flex items-center justify-center py-4">
                {/* Soft overlapping circular backdrop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-72 h-72 sm:w-84 sm:h-84 rounded-full bg-teal-600/18 -translate-x-5 translate-y-2"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-64 h-64 sm:w-76 sm:h-76 rounded-full bg-emerald-600/22 translate-x-6 translate-y-7"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-76 h-76 sm:w-[340px] sm:h-[340px] rounded-full border border-teal-200/70"
                />

                {/* Smartphone Frame */}
                <div className="relative z-10 w-full max-w-[300px] sm:max-w-[316px] rounded-[2.5rem] border-[7px] border-slate-900 bg-white shadow-2xl overflow-hidden">
                  {/* Status Bar & Dynamic Notch */}
                  <div className="px-5 pt-2.5 pb-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-800 bg-white">
                    <span className="tabular-nums">09:30</span>
                    <span aria-hidden="true" className="w-16 h-3.5 rounded-full bg-slate-900" />
                    <div className="flex items-center gap-1 text-slate-700" aria-hidden="true">
                      <Signal className="w-3 h-3" />
                      <Wifi className="w-3 h-3" />
                      <Battery className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* In-App Mini Header */}
                  <div className="px-4 py-2 flex items-center justify-between border-b border-slate-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <PandawaLogo className="w-5 h-5 shrink-0" />
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        PANDAWA Hari Ini
                      </span>
                    </div>
                    <a
                      href="#statistik"
                      className="text-[11px] font-bold text-teal-700 hover:text-teal-900 shrink-0"
                    >
                      Semua Info
                    </a>
                  </div>

                  {/* In-App Feed Body */}
                  <div className="p-3.5 space-y-3 bg-white">
                    {/* Featured Spotlight Card */}
                    {articles[0] ? (
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(articles[0])}
                        className="group relative block w-full h-32 rounded-xl overflow-hidden text-left bg-slate-900 shadow-xs"
                      >
                        <img
                          src={articles[0].gambar}
                          alt={articles[0].judul}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                        <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[9px] font-bold">
                          <span className="px-2 py-0.5 rounded-md bg-teal-600/95 text-white">
                            {articles[0].kategori}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-900/70 text-white font-mono tabular-nums">
                            1 / {articles.length}
                          </span>
                        </div>
                        <p className="absolute bottom-2.5 left-2.5 right-2.5 text-[11px] font-bold text-white leading-snug line-clamp-2">
                          {articles[0].judul}
                        </p>
                      </button>
                    ) : (
                      <div className="relative w-full h-32 rounded-xl overflow-hidden bg-teal-950">
                        <img
                          src={ASSETS.heroKupang}
                          alt={settings.namaInstansi}
                          className="w-full h-full object-cover opacity-80"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-teal-950/90 via-transparent to-transparent" />
                        <p className="absolute bottom-2.5 left-3 right-3 text-[11px] font-bold text-white leading-snug">
                          {settings.namaInstansi}
                        </p>
                      </div>
                    )}

                    {/* Compact Recent Updates List */}
                    <div className="divide-y divide-slate-100">
                      {articles.slice(1, 4).map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => setSelectedArticle(art)}
                          className="w-full py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50/80 rounded-lg px-1 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold text-slate-900 leading-snug line-clamp-2">
                              {art.judul}
                            </p>
                            <p className="text-[9.5px] text-slate-500 mt-0.5 truncate">
                              {art.kategori} · {formatIndoDate(art.tanggal)}
                            </p>
                          </div>
                          <img
                            src={art.gambar}
                            alt={art.judul}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-100 border border-slate-100"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* In-App Bottom Navigation Bar */}
                  <div className="border-t border-slate-100 bg-slate-50/90 px-2 pt-2 pb-1.5">
                    <div className="grid grid-cols-5 gap-1 text-center">
                      <a
                        href="#beranda"
                        className="flex flex-col items-center gap-0.5 text-teal-700 font-bold"
                      >
                        <Home className="w-3.5 h-3.5" />
                        <span className="text-[9px]">Beranda</span>
                      </a>
                      <a
                        href="#layanan"
                        className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-700"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span className="text-[9px]">Layanan</span>
                      </a>
                      <a
                        href="#sebaran"
                        className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-700"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span className="text-[9px]">Sebaran</span>
                      </a>
                      <a
                        href="#statistik"
                        className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-700"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span className="text-[9px]">Statistik</span>
                      </a>
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-teal-700"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span className="text-[9px]">Masuk</span>
                      </button>
                    </div>
                    <div aria-hidden="true" className="w-20 h-1 rounded-full bg-slate-300 mx-auto mt-2" />
                  </div>
                </div>
              </div>

              {/* Right Column: Clean Borderless 2x2 Grid with Soft Mint Rounded-Square Icon Boxes */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-10">
                {[
                  {
                    num: '01',
                    stage: 'TAHAP PENGHIMPUNAN',
                    icon: Database,
                    title: 'Konsolidasi & Validasi Data 16 Kolom',
                    desc: 'Penghimpunan, penyesuaian standar format, serta verifikasi struktur data kepegawaian dari seluruh satuan kerja secara terintegrasi guna mewujudkan satu data yang valid dan mutakhir.',
                  },
                  {
                    num: '02',
                    stage: 'TAHAP PENGENDALIAN',
                    icon: ShieldCheck,
                    title: 'Pemantauan Dini Hak & Masa Berlaku',
                    desc: 'Pengawasan berkala terhadap jatuh tempo Kenaikan Gaji Berkala (KGB), Kenaikan Pangkat (KP), masa berlaku STR Tenaga Kesehatan, kontrak PPPK, dan proyeksi Batas Usia Pensiun.',
                  },
                  {
                    num: '03',
                    stage: 'TAHAP PERENCANAAN',
                    icon: Scale,
                    title: 'Analisis Beban Kerja & Penataan SDMK',
                    desc: 'Penghitungan kebutuhan riil pegawai berbasis ABK dan Renbut dengan pengecualian status Tugas Belajar sebagai dasar perumusan kebijakan redistribusi dan pemerataan tenaga.',
                  },
                  {
                    num: '04',
                    stage: 'TAHAP PELAPORAN',
                    icon: Landmark,
                    title: 'Sinergi Administrasi & Sub Bagian Keuangan',
                    desc: 'Penerbitan nota pengantar penetapan KGB beserta rincian perbandingan gaji pokok yang terhubung langsung guna mendukung ketepatan pencairan hak pegawai oleh bendahara gaji.',
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <article key={step.num} className="group flex flex-col items-start">
                      {/* Soft pastel emerald/teal rounded-square icon box */}
                      <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-teal-100/90 text-teal-700 flex items-center justify-center mb-4 group-hover:bg-teal-700 group-hover:text-white group-hover:border-teal-700 transition-colors duration-200">
                        <Icon className="w-5 h-5 stroke-[1.9]" />
                      </div>
                      <p className="text-[11px] font-bold tracking-wider uppercase text-teal-700">
                        {step.num} · {step.stage}
                      </p>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1 leading-snug">
                        {step.title}
                      </h3>
                      <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                        {step.desc}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Peta Kaca Sebaran 36 Unit Kerja — Rich Emerald Glassmorphism Showcase */}
        <section
          id="sebaran"
          className="scroll-mt-28 relative overflow-hidden bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-950 text-white py-16 sm:py-20"
        >
          {/* Subtle architectural ambient glow */}
          <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-teal-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-amber-400/12 blur-3xl" />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-amber-400">
                  Struktur Organisasi Utuh · Real-Time
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 headline-balance tracking-tight">
                  Peta Kaca Sebaran 36 Unit Kerja Kabupaten Kupang
                </h2>
                <p className="text-xs sm:text-sm text-teal-100/85 mt-2 leading-relaxed">
                  Pemetaan transparan seluruh sumber daya manusia kesehatan mulai dari Dinas Kesehatan Induk,
                  UPTD Labkesda, hingga 26 UPTD Puskesmas dan jaringan pelayanan.
                </p>
              </div>

              {/* Cluster Filter Tabs */}
              <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 self-start lg:self-auto max-w-full">
                {(
                  [
                    ['ALL', 'Semua (36 Unit)'],
                    ['DINKES', 'Dinkes Induk (9)'],
                    ['UPTD', 'Labkesda & 26 Puskesmas'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setGlassTab(key)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      glassTab === key
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'text-teal-50/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Frosted Cluster Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-teal-100/85">Dinas Kesehatan Induk</p>
                  <p className="text-2xl font-extrabold text-white tabular-nums mt-0.5">
                    {stats.dinkes}{' '}
                    <span className="text-xs font-normal text-teal-200">pegawai · 9 unit</span>
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-teal-500/25 border border-teal-300/30 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-amber-300" />
                </div>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-teal-100/85">UPTD Labkesda</p>
                  <p className="text-2xl font-extrabold text-white tabular-nums mt-0.5">
                    {countByUnit.get('UPTD Labkesda Kabupaten Kupang') || 0}{' '}
                    <span className="text-xs font-normal text-teal-200">pegawai · 1 unit</span>
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5 text-amber-300" />
                </div>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-teal-100/85">26 UPTD Puskesmas</p>
                  <p className="text-2xl font-extrabold text-white tabular-nums mt-0.5">
                    {stats.nonDinkes - (countByUnit.get('UPTD Labkesda Kabupaten Kupang') || 0)}{' '}
                    <span className="text-xs font-normal text-teal-200">pegawai · 26 unit</span>
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-emerald-400/20 border border-emerald-300/35 flex items-center justify-center shrink-0">
                  <Hospital className="w-5 h-5 text-emerald-200" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Klaster 1: Dinkes Induk */}
              {(glassTab === 'ALL' || glassTab === 'DINKES') && (
                <div
                  className={`${
                    glassTab === 'DINKES' ? 'lg:col-span-12' : 'lg:col-span-5'
                  } rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5 sm:p-6 shadow-xl`}
                >
                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/15">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-amber-400/20 border border-amber-300/30 flex items-center justify-center">
                        <Building2 className="w-4 h-4 text-amber-300" />
                      </span>
                      <h3 className="text-sm font-bold text-white">
                        Klaster 1 · Dinas Kesehatan Induk (9 Unit)
                      </h3>
                    </div>
                  </div>
                  <div
                    className={`grid gap-2 ${
                      glassTab === 'DINKES' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'
                    }`}
                  >
                    {DINKES_UNITS.map((u, idx) => {
                      const c = countByUnit.get(u.name) || 0;
                      const pct = Math.min(100, Math.round((c / Math.max(1, stats.dinkes)) * 100 * 3));
                      return (
                        <div
                          key={u.id}
                          className="group rounded-xl bg-teal-950/45 hover:bg-teal-950/75 border border-white/10 hover:border-amber-400/50 px-3.5 py-2.5 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                            <span className="text-teal-50 font-medium truncate">
                              <span className="font-mono text-[11px] text-teal-300/80 mr-2 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              {u.name}
                            </span>
                            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                              {c} org
                            </span>
                          </div>
                          <div className="mt-1.5 h-1 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-teal-300 to-amber-300 transition-all"
                              style={{ width: `${Math.max(c > 0 ? 12 : 0, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Klaster 2: Labkesda + 26 Puskesmas */}
              {(glassTab === 'ALL' || glassTab === 'UPTD') && (
                <div
                  className={`${
                    glassTab === 'UPTD' ? 'lg:col-span-12' : 'lg:col-span-7'
                  } rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5 sm:p-6 shadow-xl`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-white/15">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center">
                        <Hospital className="w-4 h-4 text-emerald-200" />
                      </span>
                      <h3 className="text-sm font-bold text-white">
                        Klaster 2 · UPTD Labkesda &amp; 26 Puskesmas
                      </h3>
                    </div>
                    <span className="text-xs font-mono font-semibold text-amber-300 tabular-nums">
                      Labkesda: {countByUnit.get('UPTD Labkesda Kabupaten Kupang') || 0} org
                    </span>
                  </div>
                  <div
                    className={`grid gap-2.5 ${
                      glassTab === 'UPTD'
                        ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
                        : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'
                    }`}
                  >
                    {PUSKESMAS_UNITS.map((u) => {
                      const c = countByUnit.get(u.name) || 0;
                      return (
                        <div
                          key={u.id}
                          className="group rounded-xl bg-teal-950/45 hover:bg-white/15 border border-white/12 hover:border-amber-400/60 px-3 py-2.5 flex items-center justify-between gap-2 transition-all"
                        >
                          <span className="text-xs font-medium text-teal-50 group-hover:text-white truncate">
                            {u.shortName}
                          </span>
                          <span className="font-mono text-xs font-extrabold text-amber-300 tabular-nums shrink-0">
                            {c}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Pusat Analitik & Statistik Kepegawaian Eksekutif */}
        <section id="statistik" className="scroll-mt-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-6">
          {/* Header & Live Cluster Filter */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider uppercase text-teal-700">
                Analitik &amp; Statistik Kepegawaian Real-Time
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 headline-balance tracking-tight">
                Dasbor Statistik Eksekutif Sumber Daya Manusia Kesehatan
              </h2>
            </div>

            <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 border border-slate-300/70 self-start lg:self-auto max-w-full">
              {(
                [
                  ['ALL', 'Semua Unit'],
                  ['DINKES', 'Dinkes Induk'],
                  ['UPTD', 'UPTD & Puskesmas'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatFilter(key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    statFilter === key
                      ? 'bg-teal-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Executive Telemetry Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Rasio ASN Aktif</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-teal-900 tabular-nums mt-1">
                  {analyticsSummary.asnPct.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {analyticsSummary.pns + analyticsSummary.pppk} dari {analyticsSummary.total} pegawai
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Rasio Gender (P : L)</p>
                <p className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tabular-nums mt-1 whitespace-nowrap">
                  {analyticsSummary.femalePct.toFixed(1)}% : {analyticsSummary.malePct.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {analyticsSummary.female} Perempuan · {analyticsSummary.male} Laki-laki
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Kualifikasi D4 / S1+</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-teal-900 tabular-nums mt-1">
                  {analyticsSummary.highEdPct.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 mt-1">Sarjana, Profesi, &amp; Pascasarjana</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Rerata Usia SDMK</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
                  {analyticsSummary.avgAge > 0 ? analyticsSummary.avgAge.toFixed(1) : '—'}{' '}
                  <span className="text-sm font-semibold text-slate-500">thn</span>
                </p>
                <p className="text-xs text-slate-500 mt-1">Indikator produktivitas &amp; BUP</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Primary Analytics Row: Precision Ring Doughnut + Smooth Age Spline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Komposisi Status Kepegawaian</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Proporsi PNS/CPNS, PPPK, dan Non-ASN</p>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-800 bg-teal-50 border border-teal-200/70 px-2 py-1 rounded-md shrink-0">
                  Live
                </span>
              </div>

              <div className="relative flex-1 min-h-[210px] flex items-center justify-center">
                <ChartCanvas
                  config={compositionChartConfig}
                  height={210}
                  ariaLabel="Grafik donat presisi komposisi status kepegawaian"
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                    {analyticsSummary.total}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 mt-1">
                    Total Pegawai
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                {[
                  { label: 'PNS & CPNS', value: analyticsSummary.pns, barColor: 'bg-teal-700', dotColor: 'bg-teal-700' },
                  { label: 'PPPK', value: analyticsSummary.pppk, barColor: 'bg-amber-500', dotColor: 'bg-amber-500' },
                  { label: 'Non-ASN', value: analyticsSummary.nonAsn, barColor: 'bg-slate-400', dotColor: 'bg-slate-400' },
                ].map((row) => {
                  const pct = analyticsSummary.total > 0 ? Math.round((row.value / analyticsSummary.total) * 1000) / 10 : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <span className={`w-2.5 h-2.5 rounded-sm ${row.dotColor}`} />
                          {row.label}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {row.value} <span className="font-normal text-slate-500">({pct.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.barColor} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Profil Demografi Usia &amp; Gender SDMK</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Distribusi kurva generasi pegawai untuk memetakan regenerasi tenaga serta kesiapan pensiun (BUP)
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                  Kohort Usia 2026
                </span>
              </div>
              <div className="flex-1 min-h-[280px]">
                <ChartCanvas
                  config={ageSplineChartConfig}
                  height={295}
                  ariaLabel="Grafik kurva demografi usia dan gender pegawai"
                />
              </div>
            </div>
          </div>

          {/* Secondary Analytics Row: Stacked Cluster Education + Horizontal Rank Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-teal-700" />
                    Kualifikasi Pendidikan Lintas Klaster
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan jenjang pendidikan antar Dinkes Induk, Labkesda, dan 26 Puskesmas
                  </p>
                </div>
              </div>
              <ChartCanvas
                config={educationChartConfig}
                height={260}
                ariaLabel="Grafik batang bertumpuk kualifikasi pendidikan per klaster unit"
              />
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-600" />
                    Struktur Golongan &amp; Kepangkatan
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sebaran jenjang kepangkatan PNS, PPPK, dan pegawai Non-ASN aktif
                  </p>
                </div>
              </div>
              <ChartCanvas
                config={rankChartConfig}
                height={260}
                ariaLabel="Grafik batang horizontal sebaran golongan dan kepangkatan pegawai"
              />
            </div>
          </div>

          {/* Editorial Auto-rotating 5s Article Slider */}
          <div
            className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
            onMouseEnter={() => setSliderPaused(true)}
            onMouseLeave={() => setSliderPaused(false)}
          >
            {currentArticle ? (
              <div className="grid grid-cols-1 md:grid-cols-12">
                <div className="md:col-span-4 relative min-h-[190px] bg-teal-900 overflow-hidden">
                  <img
                    src={currentArticle.gambar}
                    alt={currentArticle.judul}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-white/95">
                    <span className="font-semibold">{currentArticle.kategori} · {formatIndoDate(currentArticle.tanggal)}</span>
                    <span className="font-mono tabular-nums">{slideIdx + 1}/{articles.length}</span>
                  </div>
                </div>
                <div className="md:col-span-8 p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                      Informasi &amp; Pengumuman Kepegawaian
                    </p>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug mt-1">
                      {currentArticle.judul}
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                      {currentArticle.ringkasan}
                    </p>
                  </div>
                  <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(currentArticle)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900"
                    >
                      Baca Selengkapnya <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSlideIdx((p) => (p - 1 + articles.length) % articles.length)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label="Artikel sebelumnya"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSlideIdx((p) => (p + 1) % articles.length)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label="Artikel berikutnya"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 text-sm text-slate-500">Belum ada artikel informasi.</div>
            )}
          </div>
        </section>

        {/* Peta Interaktif Lokasi Fasilitas Kesehatan */}
        <section id="peta" className="scroll-mt-28 bg-slate-100/70 border-y border-slate-200 py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-8">
              <p className="text-xs font-semibold text-teal-700">Pemetaan Geografis</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 headline-balance">
                Peta Interaktif Lokasi Fasilitas Kesehatan Kabupaten Kupang
              </h2>
            </div>
            <KupangFacilityMap
              employees={employees}
              onSelectUnit={() => onOpenLogin()}
            />
          </div>
        </section>

        {/* Galeri Dokumentasi Kegiatan */}
        <section id="galeri" className="scroll-mt-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-semibold text-teal-700">Dokumentasi Resmi</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5">
              Galeri Kegiatan Kepegawaian &amp; Pelayanan
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {gallery.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedGallery(item)}
                className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-teal-600/50 transition-colors"
              >
                <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                  <img
                    src={item.gambar}
                    alt={item.judul}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] text-slate-500">
                    {item.kategori} · {formatIndoDate(item.tanggal)}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 mt-1 line-clamp-2">{item.judul}</h3>
                  <p className="text-xs text-slate-500 mt-1 truncate">{item.lokasi}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Official Government Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center gap-3">
              <KupangCrestLogo className="w-10 h-10 shrink-0" />
              <PandawaLogo onDark className="w-10 h-10 shrink-0" />
              <div>
                <p className="text-sm font-bold text-white">PANDAWA</p>
                <p className="text-xs text-slate-400">
                  Pangkalan Data Pegawai · DinkesP2KB Kabupaten Kupang, NTT
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              {settings.namaInstansi}. {settings.alamatInstansi}.
            </p>
          </div>
          <div className="md:col-span-3 space-y-2 text-xs">
            <p className="font-semibold text-white mb-2">Navigasi</p>
            <a href="#layanan" className="block hover:text-amber-400 transition-colors">Alur Layanan Digital</a>
            <a href="#sebaran" className="block hover:text-amber-400 transition-colors">Sebaran 36 Unit Kerja</a>
            <a href="#peta" className="block hover:text-amber-400 transition-colors">Peta Fasilitas Kesehatan</a>
            <a href="#galeri" className="block hover:text-amber-400 transition-colors">Galeri Dokumentasi</a>
          </div>
          <div className="md:col-span-3 space-y-2 text-xs">
            <p className="font-semibold text-white mb-2">Akses Internal</p>
            <p className="text-slate-400">Di bawah koordinasi Sub Bagian Umum dan Kepegawaian · DinkesP2KB Kabupaten Kupang, NTT.</p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="mt-2 inline-flex items-center gap-1.5 text-amber-400 font-semibold hover:text-amber-300"
            >
              Masuk Ruang Kerja <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 text-center text-[11px] text-slate-500">
          © 2026 Dinas Kesehatan, Pengendalian Penduduk dan KB Kabupaten Kupang. Hak cipta dilindungi.
        </div>
      </footer>

      {/* Startup Announcement Splash Modal — Full-Bleed Edge-to-Edge Modern Showcase */}
      {showPromoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promo-popup-title"
          onClick={() => setShowPromoModal(false)}
        >
          <div
            className="relative w-full max-w-[860px] max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl border border-teal-400/25 bg-[#042f2e] text-white dashboard-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Floating Circular Close Action */}
            <button
              type="button"
              onClick={() => setShowPromoModal(false)}
              className="absolute top-3.5 right-3.5 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-950/65 hover:bg-amber-400 text-white hover:text-slate-950 border border-white/25 shadow-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              aria-label="Tutup pengumuman"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative sm:min-h-[430px] flex flex-col sm:flex-row sm:items-stretch">
              {/* Full-Bleed Visual Map Backdrop */}
              <div className="relative h-[225px] sm:h-auto sm:absolute sm:inset-0 overflow-hidden bg-gradient-to-br from-[#042f2e] via-[#0b4f4a] to-[#063735]">
                <img
                  src={ASSETS.popupTransformasi}
                  alt="Visualisasi Dashboard Satu Data Peta Kabupaten Kupang dan Keterhubungan Grafik Unit Kerja PANDAWA"
                  referrerPolicy="no-referrer"
                  className="w-[168%] max-w-none h-full object-cover object-left sm:w-full sm:max-w-full"
                />
                {/* Soft Bottom Blend on Mobile */}
                <div
                  aria-hidden="true"
                  className="sm:hidden absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#042f2e] via-[#042f2e]/65 to-transparent"
                />
                {/* Smooth Horizontal Atmospheric Emerald Scrim on Desktop */}
                <div
                  aria-hidden="true"
                  className="hidden sm:block absolute inset-0 bg-[linear-gradient(90deg,rgba(4,47,46,0)_0%,rgba(4,47,46,0)_43%,rgba(4,47,46,0.8)_55%,rgba(4,47,46,0.95)_65%,rgba(4,47,46,0.98)_100%)]"
                />
                {/* Crisp Top-Left Agency Emblem Strip */}
                <div className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 z-10 inline-flex items-center gap-2 rounded-xl bg-white/95 px-2.5 py-1.5 shadow-md ring-1 ring-black/10">
                  <KupangCrestLogo className="w-6 h-6 shrink-0" />
                  <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
                  <PandawaLogo className="w-6 h-6 shrink-0" />
                  <span className="text-[11px] font-extrabold text-teal-950 tracking-tight whitespace-nowrap">
                    DinkesP2KB · Kab. Kupang
                  </span>
                </div>
              </div>

              {/* Right Editorial Typography Column */}
              <div className="relative z-10 sm:ml-auto sm:w-[53%] bg-[#042f2e] sm:bg-transparent px-5 pb-6 pt-2 sm:py-10 sm:pr-8 sm:pl-4 sm:pt-14 flex flex-col justify-center items-start sm:items-end sm:text-right">
                <p className="text-[11px] sm:text-xs font-bold tracking-wider uppercase text-teal-300">
                  Informasi &amp; Pengumuman Kepegawaian
                </p>
                <h2
                  id="promo-popup-title"
                  className="text-xl sm:text-[26px] font-extrabold text-white leading-[1.18] tracking-tight headline-balance mt-2"
                >
                  Transformasi Satu Data Kepegawaian{' '}
                  <span className="text-amber-400 whitespace-nowrap">36 Unit Kerja</span> Kabupaten Kupang
                </h2>
                <p className="text-xs sm:text-[13.5px] text-teal-50/90 leading-relaxed mt-3 max-w-[390px] text-pretty">
                  Implementasi PANDAWA-DINKESP2KB menghapus disparitas format manual antar unit kerja. Melalui mesin aplikasi ini, seluruh perubahan status hingga Tugas Belajar terpantau langsung oleh Sub Bagian Umum &amp; Kepegawaian.
                </p>
                <div className="mt-5 flex flex-wrap items-center sm:justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={handleExplorePromoSection}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold shadow-md transition-colors whitespace-nowrap"
                  >
                    Cek Selengkapnya
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPromoArticle}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-white border border-white/25 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Baca Artikel Lengkap
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Full-Bleed Dual-Tone Bottom Accent Edge */}
            <div className="relative z-20 h-1.5 w-full flex" aria-hidden="true">
              <div className="w-2/3 bg-gradient-to-r from-teal-400 to-emerald-400" />
              <div className="w-1/3 bg-amber-400" />
            </div>
          </div>
        </div>
      )}

      {/* Article Reader Modal */}
      {selectedArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
          <div className="bg-white max-w-xl w-full rounded-2xl overflow-hidden border border-slate-200 shadow-2xl">
            <div className="relative h-52 bg-slate-900">
              <img
                src={selectedArticle.gambar}
                alt={selectedArticle.judul}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/60 text-white hover:bg-slate-900"
                aria-label="Tutup artikel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs text-slate-500">
                {selectedArticle.kategori} · {formatIndoDate(selectedArticle.tanggal)} · {selectedArticle.penulis}
              </p>
              <h3 className="text-lg font-bold text-slate-900">{selectedArticle.judul}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{selectedArticle.isi}</p>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Lightbox Modal */}
      {selectedGallery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4" role="dialog" aria-modal="true">
          <div className="bg-white max-w-2xl w-full rounded-2xl overflow-hidden shadow-2xl">
            <div className="relative bg-slate-950">
              <img
                src={selectedGallery.gambar}
                alt={selectedGallery.judul}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setSelectedGallery(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
                aria-label="Tutup foto"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{selectedGallery.judul}</h3>
                <p className="text-xs text-slate-500">
                  {selectedGallery.lokasi} · {formatIndoDate(selectedGallery.tanggal)}
                </p>
              </div>
              <span className="text-xs text-teal-700 font-medium">{selectedGallery.kategori}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

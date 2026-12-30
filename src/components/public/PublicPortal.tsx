import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  Lock,
  MapPin,
  Network,
  Wallet,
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

  const countByUnit = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of employees) {
      m.set(e.tempatBertugas, (m.get(e.tempatBertugas) || 0) + 1);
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
            data: [stats.pns, stats.pppk, stats.nonAsn],
            backgroundColor: ['#0F766E', '#F59E0B', '#94A3B8'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 12,
              padding: 16,
              font: { family: 'Plus Jakarta Sans', size: 12, weight: 500 },
              color: '#334155',
            },
          },
        },
      },
    }),
    [stats]
  );

  const educationChartConfig = useMemo<ChartConfiguration>(() => {
    const buckets: Record<string, number> = { 'D3': 0, 'D4/S1': 0, 'Profesi/Sp': 0, 'S2/S3': 0, 'Lainnya': 0 };
    for (const e of employees) {
      const p = e.pendidikan.toUpperCase();
      if (p.includes('D3')) buckets['D3']++;
      else if (p.includes('PROFESI') || p.includes('SP')) buckets['Profesi/Sp']++;
      else if (p.includes('S2') || p.includes('S3')) buckets['S2/S3']++;
      else if (p.includes('S1') || p.includes('D4')) buckets['D4/S1']++;
      else buckets['Lainnya']++;
    }
    return {
      type: 'bar',
      data: {
        labels: Object.keys(buckets),
        datasets: [
          {
            label: 'Jumlah Pegawai',
            data: Object.values(buckets),
            backgroundColor: '#0F766E',
            borderRadius: 6,
            maxBarThickness: 44,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
          x: { grid: { display: false }, ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 11, weight: 500 } } },
        },
      },
    };
  }, [employees]);

  const currentArticle = articles[slideIdx] || articles[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Official Header: Kupang Crest Left | Nav Center | PANDAWA Logo & Login Right */}
      <header className="sticky top-0 z-40 glass-panel border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#beranda" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <KupangCrestLogo className="w-9 h-9 shrink-0" />
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Kabupaten Kupang
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Navigasi Portal Publik">
            <a href="#layanan" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">Alur Layanan</a>
            <a href="#sebaran" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">36 Unit Kerja</a>
            <a href="#statistik" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">Statistik</a>
            <a href="#peta" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">Peta Faskes</a>
            <a href="#galeri" className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0">Galeri</a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PandawaLogo className="w-8 h-8 hidden sm:block shrink-0" />
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Masuk Ruang Kerja
            </button>
          </div>
        </div>

        {/* Running Text Ticker */}
        <div className="bg-teal-900 text-teal-50 border-t border-teal-800/80 overflow-hidden h-8 flex items-center">
          <div className="px-3 sm:px-4 h-full flex items-center bg-amber-500 text-slate-950 text-[11px] font-bold tracking-wide shrink-0 z-10">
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
                Pemetaan, Analisis, Data &amp; Wawasan Kepegawaian terpadu bagi 9 unit Dinas Kesehatan Induk,
                UPTD Labkesda, dan 26 UPTD Puskesmas se-Kabupaten Kupang.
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

        {/* Alur Layanan Digital Kepegawaian */}
        <section id="layanan" className="scroll-mt-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-teal-700">Alur Layanan Digital</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 headline-balance">
              Dari Pengumpulan Data Excel ke Keputusan Eksekutif
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                num: '01',
                icon: FileSpreadsheet,
                title: 'Integrasi 16 Kolom',
                desc: 'Impor universal Excel tahan segala format tanggal dan header dari 36 unit kerja tanpa input ulang manual.',
              },
              {
                num: '02',
                icon: ClipboardCheck,
                title: 'Radar Peringatan Dini',
                desc: 'Pemantauan otomatis jatuh tempo KGB 2 tahunan, KP 4 tahunan, STR Nakes, kontrak PPPK, dan pensiun BUP.',
              },
              {
                num: '03',
                icon: Network,
                title: 'ABK & Redistribusi SPPT',
                desc: 'Pengecualian otomatis pegawai Tugas Belajar dari angka eksisting serta rekomendasi mutasi surplus ke minus.',
              },
              {
                num: '04',
                icon: Wallet,
                title: 'Sinkronisasi Keuangan',
                desc: 'Nota pengantar KGB lengkap perbandingan gaji lama vs baru terhubung langsung untuk bendahara gaji.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">{step.num}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Peta Kaca Sebaran 36 Unit Kerja */}
        <section id="sebaran" className="scroll-mt-28 bg-white border-y border-slate-200 py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-teal-700">Struktur Organisasi Utuh</p>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 headline-balance">
                  Peta Kaca Sebaran 36 Unit Kerja Kabupaten Kupang
                </h2>
              </div>
              <p className="text-xs text-slate-500">9 Dinkes Induk · 1 UPTD Labkesda · 26 UPTD Puskesmas</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Klaster 1: Dinkes Induk */}
              <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-bold text-teal-900 mb-3">Klaster 1 · Dinas Kesehatan Induk (9 Unit)</h3>
                <div className="divide-y divide-slate-200">
                  {DINKES_UNITS.map((u) => (
                    <div key={u.id} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="text-slate-700 pr-3 truncate">{u.name}</span>
                      <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums shrink-0">
                        {countByUnit.get(u.name) || 0} org
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Klaster 2: Labkesda + 26 Puskesmas */}
              <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Klaster 2 · UPTD Labkesda &amp; 26 Puskesmas</h3>
                  <span className="text-xs font-mono text-amber-700 font-semibold tabular-nums">
                    Labkesda: {countByUnit.get('UPTD Labkesda Kabupaten Kupang') || 0} org
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {PUSKESMAS_UNITS.map((u) => (
                    <div
                      key={u.id}
                      className="bg-white border border-slate-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-medium text-slate-700 truncate">{u.shortName}</span>
                      <span className="font-mono text-xs font-bold text-teal-800 tabular-nums shrink-0">
                        {countByUnit.get(u.name) || 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Statistik Grafik Komposisi & Slider Artikel 5 Detik */}
        <section id="statistik" className="scroll-mt-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Komposisi Status Kepegawaian</h3>
              <p className="text-xs text-slate-500 mb-4">Sebaran PNS/CPNS, PPPK, dan Non-ASN aktif</p>
              <ChartCanvas
                config={compositionChartConfig}
                height={230}
                ariaLabel="Grafik donat komposisi ASN, PPPK, dan Non-ASN"
              />
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Kualifikasi Pendidikan SDMK</h3>
              <p className="text-xs text-slate-500 mb-4">Distribusi jenjang pendidikan seluruh unit kerja</p>
              <ChartCanvas
                config={educationChartConfig}
                height={230}
                ariaLabel="Grafik batang kualifikasi pendidikan pegawai"
              />
            </div>

            {/* Auto-rotating 5s Article Slider */}
            <div
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              onMouseEnter={() => setSliderPaused(true)}
              onMouseLeave={() => setSliderPaused(false)}
            >
              {currentArticle ? (
                <>
                  <div className="relative h-44 bg-teal-900 overflow-hidden">
                    <img
                      src={currentArticle.gambar}
                      alt={currentArticle.judul}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between text-[11px] text-white/95">
                      <span>{currentArticle.kategori} · {formatIndoDate(currentArticle.tanggal)}</span>
                      <span className="font-mono tabular-nums">{slideIdx + 1}/{articles.length}</span>
                    </div>
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {currentArticle.judul}
                      </h3>
                      <p className="text-xs text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                        {currentArticle.ringkasan}
                      </p>
                    </div>
                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedArticle(currentArticle)}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-900"
                      >
                        Baca Selengkapnya
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSlideIdx((p) => (p - 1 + articles.length) % articles.length)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          aria-label="Artikel sebelumnya"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSlideIdx((p) => (p + 1) % articles.length)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          aria-label="Artikel berikutnya"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6 text-sm text-slate-500">Belum ada artikel informasi.</div>
              )}
            </div>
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
            <KupangFacilityMap employees={employees} onSelectUnit={() => onOpenLogin()} />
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
              <KupangCrestLogo className="w-10 h-10" />
              <PandawaLogo className="w-9 h-9" />
              <div>
                <p className="text-sm font-bold text-white">PANDAWA-DINKESP2KB</p>
                <p className="text-xs text-slate-400">Pemerintah Kabupaten Kupang · Nusa Tenggara Timur</p>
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
            <p className="text-slate-400">Dikelola Sub Bagian Umum &amp; Kepegawaian (Urusan Kepegawaian).</p>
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

import { OFFICIAL_ANJAB_JABATAN_NAMES } from './databaseAnjabAsli';

/**
 * Katalog Lengkap Jenis Jabatan Resmi Dinas Kesehatan, Pengendalian Penduduk
 * dan Keluarga Berencana Kabupaten Kupang (Dinkes Induk, UPTD Labkesda, & 26 Puskesmas).
 * Digunakan untuk autocomplete, filter, Peta Jabatan, Anjab-ABK, dan Renbut SDMK.
 */
export const JABATAN_CATALOG: string[] = [
  // Jabatan Struktural & Pimpinan
  'Kepala Dinas',
  'Sekretaris Dinas',
  'Kepala Sub Bagian Umum dan Kepegawaian',
  'Kepala Sub Bagian Keuangan',
  'Kepala Sub Bagian Perencanaan, Evaluasi dan Pelaporan',
  'Kepala Bidang Kesehatan Masyarakat',
  'Kepala Bidang P2P',
  'Kepala Bidang Yankes',
  'Kepala Bidang SDK',
  'Kepala Bidang KB, Ketahanan dan Kesejahteraan',
  'Kepala UPTD Labkesda',
  'Kepala Puskesmas',
  'Kepala Sub Bagian Tata Usaha Puskesmas',

  // Jabatan Fungsional Kesehatan - Medis & Keperawatan
  'Dokter Ahli Utama',
  'Dokter Ahli Madya',
  'Dokter Ahli Muda',
  'Dokter Ahli Pertama',
  'Dokter Gigi Ahli Madya',
  'Dokter Gigi Ahli Muda',
  'Dokter Gigi Ahli Pertama',
  'Perawat Ahli Madya',
  'Perawat Ahli Muda',
  'Perawat Ahli Pertama',
  'Perawat Penyelia',
  'Perawat Mahir',
  'Perawat Terampil',
  'Bidan Ahli Madya',
  'Bidan Ahli Muda',
  'Bidan Ahli Pertama',
  'Bidan Penyelia',
  'Bidan Mahir',
  'Bidan Terampil',
  'Terapis Gigi dan Mulut Ahli Muda',
  'Terapis Gigi dan Mulut Ahli Pertama',
  'Terapis Gigi dan Mulut Penyelia',
  'Terapis Gigi dan Mulut Mahir',
  'Terapis Gigi dan Mulut Terampil',

  // Jabatan Fungsional Kesehatan - Farmasi, Gizi, Lab, Kesmas & Penunjang
  'Apoteker Ahli Madya',
  'Apoteker Ahli Muda',
  'Apoteker Pertama',
  'Asisten Apoteker Penyelia',
  'Asisten Apoteker Mahir',
  'Asisten Apoteker Terampil',
  'Nutrisionis Ahli Madya',
  'Nutrisionis Ahli Muda',
  'Nutrisionis Pertama',
  'Nutrisionis Penyelia',
  'Nutrisionis Mahir',
  'Nutrisionis Terampil',
  'Pranata Laboratorium Kesehatan Ahli Madya',
  'Pranata Laboratorium Kesehatan Ahli Muda',
  'Pranata Laboratorium Kesehatan Ahli Pertama',
  'Pranata Laboratorium Kesehatan Penyelia',
  'Pranata Laboratorium Kesehatan Mahir',
  'Pranata Laboratorium Kesehatan Terampil',
  'Tenaga Sanitasi Lingkungan Ahli Muda',
  'Tenaga Sanitasi Lingkungan Ahli Pertama',
  'Tenaga Sanitasi Lingkungan Penyelia',
  'Tenaga Sanitasi Lingkungan Mahir',
  'Tenaga Sanitasi Lingkungan Terampil',
  'Epidemiolog Kesehatan Madya',
  'Epidemiolog Kesehatan Muda',
  'Epidemiolog Kesehatan Pertama',
  'Epidemiolog Kesehatan Terampil',
  'Tenaga Promosi Kesehatan dan Ilmu Perilaku Ahli Muda',
  'Tenaga Promosi Kesehatan dan Ilmu Perilaku Ahli Pertama',
  'Tenaga Promosi Kesehatan dan Ilmu Perilaku Terampil',
  'Entomolog Kesehatan Ahli Muda',
  'Entomolog Kesehatan Ahli Pertama',
  'Pembimbing Kesehatan Kerja Ahli Muda',
  'Pembimbing Kesehatan Kerja Ahli Pertama',
  'Administrator Kesehatan Ahli Madya',
  'Administrator Kesehatan Ahli Muda',
  'Administrator Kesehatan Ahli Pertama',
  'Perekam Medis Penyelia',
  'Perekam Medis Mahir',
  'Perekam Medis Terampil',
  'Radiografer Terampil',
  'Teknisi Elektromedis Terampil',

  // Jabatan Fungsional Umum, KB & Administrasi Pemerintahan
  'Penyuluh KB Ahli Madya',
  'Penyuluh KB Ahli Muda',
  'Penyuluh KB Ahli Pertama',
  'Penyuluh KB Terampil',
  'Penata Kependudukan dan KB Ahli Muda',
  'Penata Kependudukan dan KB Ahli Pertama',
  'Analis Kepegawaian Madya',
  'Analis Kepegawaian Muda',
  'Analis SDM Aparatur Ahli Pertama',
  'Perencana Ahli Madya',
  'Perencana Ahli Muda',
  'Perencana Ahli Pertama',
  'Analis Keuangan',
  'Bendahara Gaji',
  'Pranata Komputer Ahli Muda',
  'Pranata Komputer Pertama',
  'Pranata Komputer Terampil',
  'Arsiparis Ahli Pertama',
  'Arsiparis Terampil',
  'Statistisi Ahli Pertama',
  'Penata Kelola Sistem dan Teknologi Informasi',
  'Penata Layanan Operasional',
  'Pengolah Data dan Informasi',
  'Pengadministrasi Kepegawaian',
  'Pengadministrasi Perkantoran',
  'Operator Layanan Operasional',
];

/**
 * Menggabungkan katalog standar, seluruh nama formasi resmi dari
 * DATABASE_ANJAB_211_UTUH.json (191 formasi Kepbup Kupang 652/KEP/HK/2025),
 * serta nama jabatan aktif pada Master Pegawai & Peta Jabatan (tanpa duplikasi huruf besar/kecil).
 */
export function buildUnifiedJabatanOptions(
  employees: ReadonlyArray<{ jabatan?: string }> = [],
  abkPositions: ReadonlyArray<{ jabatan?: string }> = []
): string[] {
  const byLower = new Map<string, string>();
  const add = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean || clean === '-') return;
    const key = clean.toLowerCase().replace(/\s+/g, ' ');
    if (!byLower.has(key)) {
      byLower.set(key, clean);
    }
  };

  OFFICIAL_ANJAB_JABATAN_NAMES.forEach(add);
  JABATAN_CATALOG.forEach(add);
  abkPositions.forEach((p) => add(p.jabatan));
  employees.forEach((e) => add(e.jabatan));

  return Array.from(byLower.values()).sort((a, b) => a.localeCompare(b, 'id'));
}

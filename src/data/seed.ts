import { AbkPosition, AppState, Employee } from '../types';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from './units';
import { ensureOfficialPetaPositions } from './petaJabatanResmi';

// Exact paths returned by generate_image in Phase 1
export const ASSETS = {
  heroKupang: '/assets/aistudio/image_acd63e35.png',
  galleryPuskesmas: '/src/assets/images/gallery_puskesmas_service_1798615102630.jpg',
  galleryRakor: '/src/assets/images/gallery_rakor_sdmk_1798615101833.jpg',
  galleryLabkesda: '/src/assets/images/gallery_labkesda_1798615103370.jpg',
  articleDigitalHr: '/src/assets/images/article_digital_hr_1798615102928.jpg',
  popupTransformasi: '/src/assets/images/popup_peta_kupang_fullbleed_1798747405706.jpg',
};

// Master Pegawai sengaja dikosongkan pada seed awal agar nama dummy/lama
// tidak pernah muncul kembali di perangkat baru atau saat cache browser dibersihkan.
const SEED_EMPLOYEES: Employee[] = [];

function buildSeedAbk(): AbkPosition[] {
  const rows: AbkPosition[] = [];
  // Dinkes 9 units
  const dinkesDefs = [
    { unit: DINKES_UNITS[0], jabatan: 'Kepala Dinas Kesehatan', kl: 14, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[0], jabatan: 'Epidemiolog Kesehatan Madya', kl: 11, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Analis Kepegawaian Muda', kl: 9, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Pranata Komputer Pertama', kl: 8, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Pengadministrasi Kepegawaian', kl: 5, k: 2, kuota: 1 },
    { unit: DINKES_UNITS[2], jabatan: 'Bendahara Gaji', kl: 7, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[2], jabatan: 'Analis Keuangan', kl: 8, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[3], jabatan: 'Perencana Ahli Muda', kl: 10, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[4], jabatan: 'Kepala Bidang Kesehatan Masyarakat', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[4], jabatan: 'Nutrisionis Pertama', kl: 8, k: 3, kuota: 2 },
    { unit: DINKES_UNITS[5], jabatan: 'Kepala Bidang P2P', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[6], jabatan: 'Kepala Bidang Yankes', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[7], jabatan: 'Kepala Bidang SDK', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[8], jabatan: 'Kepala Bidang KB, Ketahanan dan Kesejahteraan', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[8], jabatan: 'Penyuluh KB Ahli Pertama', kl: 8, k: 4, kuota: 3 },
  ];
  dinkesDefs.forEach((d, i) => {
    rows.push({
      id: `abk-dk-${i}`,
      unitId: d.unit.id,
      unitName: d.unit.name,
      cluster: 'DINKES',
      jabatan: d.jabatan,
      kelasJabatan: d.kl,
      standarAbk: d.k,
      kuotaKemenkes: d.kuota,
      usulanFormasi: Math.max(0, d.k - 1),
    });
  });

  // UPTD Labkesda
  const lab = UNITS.find((u) => u.cluster === 'LABKESDA')!;
  rows.push(
    { id: 'abk-lab-0', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Kepala UPTD Labkesda', kelasJabatan: 9, standarAbk: 1, kuotaKemenkes: 1, usulanFormasi: 0 },
    { id: 'abk-lab-1', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Pranata Laboratorium Kesehatan Terampil', kelasJabatan: 6, standarAbk: 3, kuotaKemenkes: 3, usulanFormasi: 2 },
    { id: 'abk-lab-2', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Pranata Laboratorium Kesehatan Ahli Pertama', kelasJabatan: 8, standarAbk: 2, kuotaKemenkes: 2, usulanFormasi: 1 }
  );

  // 26 Puskesmas
  PUSKESMAS_UNITS.forEach((pkm, idx) => {
    const isSurplusPerawat = pkm.id === 'pkm-tarus';
    const isSurplusBidan = pkm.id === 'pkm-naibonat';
    rows.push(
      {
        id: `abk-${pkm.id}-dr`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Dokter Ahli Muda',
        kelasJabatan: 10,
        standarAbk: idx < 10 ? 2 : 1,
        kuotaKemenkes: idx < 10 ? 2 : 1,
        usulanFormasi: idx < 10 ? 1 : 0,
      },
      {
        id: `abk-${pkm.id}-prw`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Perawat Mahir',
        kelasJabatan: 7,
        standarAbk: isSurplusPerawat ? 1 : idx % 3 === 0 ? 3 : 2,
        kuotaKemenkes: idx % 3 === 0 ? 3 : 2,
        usulanFormasi: isSurplusPerawat ? 0 : idx % 3 === 0 ? 2 : 1,
      },
      {
        id: `abk-${pkm.id}-bdn`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Bidan Terampil',
        kelasJabatan: 6,
        standarAbk: isSurplusBidan ? 1 : idx % 2 === 0 ? 2 : 3,
        kuotaKemenkes: idx % 2 === 0 ? 2 : 3,
        usulanFormasi: isSurplusBidan ? 0 : idx % 2 === 0 ? 1 : 2,
      },
      {
        id: `abk-${pkm.id}-apt`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Apoteker Pertama',
        kelasJabatan: 8,
        standarAbk: 1,
        kuotaKemenkes: 1,
        usulanFormasi: idx >= 6 ? 1 : 0,
      }
    );
  });

  return ensureOfficialPetaPositions(rows);
}

export function createSeedState(): AppState {
  return {
    employees: SEED_EMPLOYEES,
    abkPositions: buildSeedAbk(),
    cutiRecords: [],
    mutasiRecords: [],
    kpLogs: [],
    kgbRecords: [],
    articles: [
      {
        id: 'art-1',
        judul: 'Transformasi Satu Data Kepegawaian 36 Unit Kerja Kabupaten Kupang',
        ringkasan:
          'PANDAWA-DINKESP2KB menyatukan rekapitulasi manual dari Dinas Kesehatan Induk, UPTD Labkesda, dan 26 Puskesmas menjadi satu basis data real-time.',
        isi: 'Implementasi PANDAWA-DINKESP2KB menghapus disparitas format Excel antar unit kerja. Melalui mesin impor universal 16 kolom standar, seluruh perubahan status KGB, KP, STR, hingga Tugas Belajar terpantau langsung oleh Sub Bagian Umum & Kepegawaian serta Keuangan.',
        kategori: 'Digitalisasi ASN',
        tanggal: '2026-12-21',
        penulis: 'Tim Umum & Kepegawaian',
        gambar: ASSETS.articleDigitalHr,
      },
      {
        id: 'art-2',
        judul: 'Pemetaan ABK & Redistribusi Nakes Wilayah Amfoang dan Semau',
        ringkasan:
          'Analisis beban kerja terbaru secara otomatis mengecualikan pegawai Tugas Belajar untuk menampilkan kekosongan layanan riil di Puskesmas perbatasan.',
        isi: 'Rapat koordinasi SDMK tahun 2026 menekankan pentingnya redistribusi berbasis data melalui Surat Perintah Penugasan Tugas (SPPT). Unit kerja perkotaan yang surplus perawat dan bidan diprioritaskan membantu Puskesmas terpencil.',
        kategori: 'Perencanaan SDMK',
        tanggal: '2026-12-14',
        penulis: 'Bidang SDK',
        gambar: ASSETS.galleryRakor,
      },
      {
        id: 'art-3',
        judul: 'Layanan Pengajuan KGB Otomatis Terintegrasi Sub Bagian Keuangan',
        ringkasan:
          'Radar peringatan dini 90 hari memastikan tidak ada lagi keterlambatan penyesuaian gaji berkala bagi ASN di seluruh Kabupaten Kupang.',
        isi: 'Nota pengantar KGB kini diterbitkan langsung dari sistem beserta perbandingan gaji pokok lama dan baru, mempermudah bendahara gaji melakukan rekonsiliasi SIPD tepat waktu.',
        kategori: 'Kesejahteraan ASN',
        tanggal: '2026-12-05',
        penulis: 'Sekretariat Keuangan',
        gambar: ASSETS.galleryPuskesmas,
      },
    ],
    gallery: [
      {
        id: 'gal-1',
        judul: 'Rapat Koordinasi Renbut & ABK SDMK 2026',
        lokasi: 'Aula DinkesP2KB Oelamasi',
        tanggal: '2026-12-10',
        kategori: 'Koordinasi',
        gambar: ASSETS.galleryRakor,
      },
      {
        id: 'gal-2',
        judul: 'Supervisi Layanan Kesehatan Primer & Nakes',
        lokasi: 'Puskesmas Tarus, Kupang Tengah',
        tanggal: '2026-11-28',
        kategori: 'Pelayanan',
        gambar: ASSETS.galleryPuskesmas,
      },
      {
        id: 'gal-3',
        judul: 'Uji Kualitas Sampel & Kalibrasi Labkesda',
        lokasi: 'UPTD Labkesda Kabupaten Kupang',
        tanggal: '2026-11-15',
        kategori: 'Laboratorium',
        gambar: ASSETS.galleryLabkesda,
      },
      {
        id: 'gal-4',
        judul: 'Peluncuran Arsip Digital 16 Kolom Standar',
        lokasi: 'Sub Bag Umum & Kepegawaian',
        tanggal: '2026-11-02',
        kategori: 'Digitalisasi',
        gambar: ASSETS.articleDigitalHr,
      },
    ],
    users: [
      {
        id: 'usr-1',
        username: 'superadmin',
        password: '123',
        nama: 'Maryati',
        nip: '199011032019031009',
        jabatan: 'Super Admin Kepegawaian',
        role: 'super_admin',
        aktif: true,
      },
      {
        id: 'usr-2',
        username: 'kepegawaian',
        password: '123',
        nama: 'Admin Kepegawaian',
        nip: '-',
        jabatan: 'Kasubag Umum & Kepegawaian',
        role: 'admin_kepegawaian',
        aktif: true,
      },
      {
        id: 'usr-3',
        username: 'keuangan',
        password: '123',
        nama: 'Bendahara Gaji / Keuangan',
        nip: '-',
        jabatan: 'Bendahara Gaji / Keuangan',
        role: 'keuangan',
        aktif: true,
      },
      {
        id: 'usr-4',
        username: 'pimpinan',
        password: '123',
        nama: 'Kepala Dinas Kesehatan P2KB',
        nip: '-',
        jabatan: 'Kepala Dinas Kesehatan P2KB',
        role: 'pimpinan',
        aktif: true,
      },
    ],
    activityLogs: [],
    settings: {
      runningText:
        'Pengumuman Kepegawaian: Batas akhir verifikasi usulan Kenaikan Pangkat periode April 2027 adalah 25 Januari 2027 · Seluruh Kepala Puskesmas harap memperbarui masa berlaku STR Tenaga Kesehatan · Rekonsiliasi KGB terintegrasi langsung dengan Sub Bagian Keuangan.',
      namaInstansi:
        'Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang',
      alamatInstansi: 'Jl. Timor Raya Km. 36, Oelamasi, Kabupaten Kupang, Nusa Tenggara Timur',
      namaKadis: '',
      nipKadis: '',
      namaKasubag: '',
      nipKasubag: '',
      namaBendahara: '',
      nipBendahara: '',
      lastAutoBackup: '',
    },
  };
}

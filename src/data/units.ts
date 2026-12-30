import { UnitWork } from '../types';

/**
 * Struktur organisasi resmi Dinas Kesehatan, Pengendalian Penduduk dan
 * Keluarga Berencana Kabupaten Kupang (36 Unit Kerja):
 * - 9 Unit Kerja Dinas Kesehatan Induk
 * - 1 UPTD Labkesda Kabupaten Kupang
 * - 26 UPTD Puskesmas se-Kabupaten Kupang
 */
export const UNITS: UnitWork[] = [
  // === Klaster 1: Dinas Kesehatan Induk (9 Unit Kerja) ===
  {
    id: 'dk-jf',
    name: 'JF di bawah Kadinkesp2KB',
    shortName: 'JF Kadinkesp2KB',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1235,
    lng: 123.8685,
  },
  {
    id: 'dk-sek-umpeg',
    name: 'Sekretariat (Umum dan Kepegawaian)',
    shortName: 'Sekretariat Umpeg',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1238,
    lng: 123.8692,
  },
  {
    id: 'dk-sek-keu',
    name: 'Sekretariat (Keuangan)',
    shortName: 'Sekretariat Keuangan',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1241,
    lng: 123.8699,
  },
  {
    id: 'dk-sek-pep',
    name: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)',
    shortName: 'Sekretariat PEP',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1245,
    lng: 123.8705,
  },
  {
    id: 'dk-kesmas',
    name: 'Bidang Kesehatan Masyarakat',
    shortName: 'Bidang Kesmas',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1248,
    lng: 123.8711,
  },
  {
    id: 'dk-p2p',
    name: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)',
    shortName: 'Bidang P2P',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1252,
    lng: 123.8718,
  },
  {
    id: 'dk-yankes',
    name: 'Bidang Pelayanan Kesehatan (Yankes)',
    shortName: 'Bidang Yankes',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1255,
    lng: 123.8725,
  },
  {
    id: 'dk-sdk',
    name: 'Bidang Sumber Daya Kesehatan (SDK)',
    shortName: 'Bidang SDK',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1258,
    lng: 123.8732,
  },
  {
    id: 'dk-kb',
    name: 'Bidang KB, Ketahanan dan Kesejahteraan',
    shortName: 'Bidang KB & KS',
    cluster: 'DINKES',
    district: 'Kupang Timur',
    address: 'Jl. Timor Raya Km. 36 Oelamasi',
    lat: -10.1262,
    lng: 123.8739,
  },

  // === Klaster 2: UPTD Labkesda (1 Unit Kerja) ===
  {
    id: 'uptd-labkesda',
    name: 'UPTD Labkesda Kabupaten Kupang',
    shortName: 'UPTD Labkesda',
    cluster: 'LABKESDA',
    district: 'Kupang Timur',
    address: 'Kompleks Perkantoran Civic Center Oelamasi',
    lat: -10.119,
    lng: 123.854,
  },

  // === Klaster 2: 26 UPTD Puskesmas se-Kabupaten Kupang ===
  { id: 'pkm-tarus', name: 'Puskesmas Tarus', shortName: 'Tarus', cluster: 'PUSKESMAS', district: 'Kupang Tengah', address: 'Kel. Tarus, Kec. Kupang Tengah', lat: -10.132, lng: 123.694 },
  { id: 'pkm-naibonat', name: 'Puskesmas Naibonat', shortName: 'Naibonat', cluster: 'PUSKESMAS', district: 'Kupang Timur', address: 'Kel. Naibonat, Kec. Kupang Timur', lat: -10.094, lng: 123.845 },
  { id: 'pkm-oesao', name: 'Puskesmas Oesao', shortName: 'Oesao', cluster: 'PUSKESMAS', district: 'Kupang Timur', address: 'Kel. Oesao, Kec. Kupang Timur', lat: -10.145, lng: 123.802 },
  { id: 'pkm-camplong', name: 'Puskesmas Camplong', shortName: 'Camplong', cluster: 'PUSKESMAS', district: 'Fatuleu', address: 'Kel. Camplong I, Kec. Fatuleu', lat: -10.048, lng: 123.941 },
  { id: 'pkm-takari', name: 'Puskesmas Takari', shortName: 'Takari', cluster: 'PUSKESMAS', district: 'Takari', address: 'Kel. Takari, Kec. Takari', lat: -9.979, lng: 124.084 },
  { id: 'pkm-baun', name: 'Puskesmas Baun', shortName: 'Baun', cluster: 'PUSKESMAS', district: 'Amarasi Barat', address: 'Kel. Teunbaun, Kec. Amarasi Barat', lat: -10.278, lng: 123.702 },
  { id: 'pkm-oekabiti', name: 'Puskesmas Oekabiti', shortName: 'Oekabiti', cluster: 'PUSKESMAS', district: 'Amarasi', address: 'Kel. Nonbes, Kec. Amarasi', lat: -10.262, lng: 123.848 },
  { id: 'pkm-sonraen', name: 'Puskesmas Sonraen', shortName: 'Sonraen', cluster: 'PUSKESMAS', district: 'Amarasi Selatan', address: 'Kel. Sonraen, Kec. Amarasi Selatan', lat: -10.338, lng: 123.892 },
  { id: 'pkm-buraen', name: 'Puskesmas Buraen', shortName: 'Buraen', cluster: 'PUSKESMAS', district: 'Amarasi Selatan', address: 'Kel. Buraen, Kec. Amarasi Selatan', lat: -10.312, lng: 123.952 },
  { id: 'pkm-batakte', name: 'Puskesmas Batakte', shortName: 'Batakte', cluster: 'PUSKESMAS', district: 'Kupang Barat', address: 'Kel. Batakte, Kec. Kupang Barat', lat: -10.228, lng: 123.514 },
  { id: 'pkm-uitao', name: 'Puskesmas Uitao', shortName: 'Uitao', cluster: 'PUSKESMAS', district: 'Semau', address: 'Desa Uitao, Pulau Semau', lat: -10.171, lng: 123.384 },
  { id: 'pkm-sulamu', name: 'Puskesmas Sulamu', shortName: 'Sulamu', cluster: 'PUSKESMAS', district: 'Sulamu', address: 'Kel. Sulamu, Kec. Sulamu', lat: -10.032, lng: 123.622 },
  { id: 'pkm-fatuleu', name: 'Puskesmas Fatuleu', shortName: 'Fatuleu', cluster: 'PUSKESMAS', district: 'Fatuleu', address: 'Desa Tolnaku, Kec. Fatuleu', lat: -9.962, lng: 123.912 },
  { id: 'pkm-oelbiteno', name: 'Puskesmas Oelbiteno', shortName: 'Oelbiteno', cluster: 'PUSKESMAS', district: 'Fatuleu Tengah', address: 'Desa Oelbiteno, Kec. Fatuleu Tengah', lat: -9.852, lng: 123.938 },
  { id: 'pkm-poto', name: 'Puskesmas Poto', shortName: 'Poto', cluster: 'PUSKESMAS', district: 'Fatuleu Barat', address: 'Desa Poto, Kec. Fatuleu Barat', lat: -9.794, lng: 123.816 },
  { id: 'pkm-bokong', name: 'Puskesmas Bokong', shortName: 'Bokong', cluster: 'PUSKESMAS', district: 'Taebenu', address: 'Desa Bokong, Kec. Taebenu', lat: -10.205, lng: 123.712 },
  { id: 'pkm-lelogama', name: 'Puskesmas Lelogama', shortName: 'Lelogama', cluster: 'PUSKESMAS', district: 'Amfoang Selatan', address: 'Kel. Lelogama, Kec. Amfoang Selatan', lat: -9.718, lng: 123.998 },
  { id: 'pkm-naikliu', name: 'Puskesmas Naikliu', shortName: 'Naikliu', cluster: 'PUSKESMAS', district: 'Amfoang Utara', address: 'Kel. Naikliu, Kec. Amfoang Utara', lat: -9.496, lng: 123.884 },
  { id: 'pkm-soliu', name: 'Puskesmas Soliu', shortName: 'Soliu', cluster: 'PUSKESMAS', district: 'Amfoang Barat Laut', address: 'Desa Soliu, Kec. Amfoang Barat Laut', lat: -9.524, lng: 123.768 },
  { id: 'pkm-manubelon', name: 'Puskesmas Manubelon', shortName: 'Manubelon', cluster: 'PUSKESMAS', district: 'Amfoang Barat Daya', address: 'Desa Manubelon, Kec. Amfoang Barat Daya', lat: -9.634, lng: 123.748 },
  { id: 'pkm-pakubaun', name: 'Puskesmas Pakubaun', shortName: 'Pakubaun', cluster: 'PUSKESMAS', district: 'Amarasi Timur', address: 'Desa Pakubaun, Kec. Amarasi Timur', lat: -10.194, lng: 124.062 },
  { id: 'pkm-akle', name: 'Puskesmas Akle', shortName: 'Akle', cluster: 'PUSKESMAS', district: 'Semau Selatan', address: 'Desa Akle, Pulau Semau', lat: -10.268, lng: 123.368 },
  { id: 'pkm-oepoli', name: 'Puskesmas Oepoli', shortName: 'Oepoli', cluster: 'PUSKESMAS', district: 'Amfoang Timur', address: 'Desa Netemnanu Utara, Perbatasan RI-RDTL', lat: -9.354, lng: 124.006 },
  { id: 'pkm-netemnanu', name: 'Puskesmas Netemnanu', shortName: 'Netemnanu', cluster: 'PUSKESMAS', district: 'Amfoang Timur', address: 'Desa Netemnanu, Kec. Amfoang Timur', lat: -9.412, lng: 124.054 },
  { id: 'pkm-fatumonas', name: 'Puskesmas Fatumonas', shortName: 'Fatumonas', cluster: 'PUSKESMAS', district: 'Amfoang Tengah', address: 'Desa Fatumonas, Kec. Amfoang Tengah', lat: -9.598, lng: 123.952 },
  { id: 'pkm-bijaepasu', name: 'Puskesmas Bijaepasu', shortName: 'Bijaepasu', cluster: 'PUSKESMAS', district: 'Miomaffo/Timor Tengah', address: 'Desa Bijaepasu, Wil. Layanan Kupang', lat: -9.674, lng: 124.088 },
];

export const DINKES_UNITS = UNITS.filter((u) => u.cluster === 'DINKES');
export const NON_DINKES_UNITS = UNITS.filter((u) => u.cluster !== 'DINKES');
export const PUSKESMAS_UNITS = UNITS.filter((u) => u.cluster === 'PUSKESMAS');

export function findUnitByName(name: string): UnitWork | undefined {
  const lower = name.trim().toLowerCase();
  return UNITS.find(
    (u) =>
      u.name.toLowerCase() === lower ||
      u.shortName.toLowerCase() === lower ||
      lower.includes(u.shortName.toLowerCase())
  );
}

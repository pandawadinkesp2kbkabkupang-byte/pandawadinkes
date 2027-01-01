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

export interface ExtraUnitOption {
  id: string;
  name: string;
  cluster: 'DINKES';
  aliases: string[];
}

/**
 * Opsi induk/pimpinan tambahan untuk dropdown & pemetaan otomatis dokumen Anjab-ABK
 * tanpa mengubah struktur baku 36 Unit Kerja resmi.
 */
export const EXTRA_DINKES_UNIT_OPTIONS: ExtraUnitOption[] = [
  {
    id: 'dk-induk',
    name: 'Dinas Kesehatan',
    cluster: 'DINKES',
    aliases: ['dinas kesehatan', 'dinkes', 'dinkes kab kupang', 'dinkes kabupaten kupang'],
  },
  {
    id: 'dk-sekretaris',
    name: 'Sekretaris Dinas Kesehatan',
    cluster: 'DINKES',
    aliases: ['sekretaris dinas kesehatan', 'sekretaris dinas', 'sekdin', 'sekdinkes'],
  },
  {
    id: 'dk-dalduk',
    name: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan',
    cluster: 'DINKES',
    aliases: [
      'bidang pengendalian penduduk penyuluhan dan penggerakan',
      'kepala bidang pengendalian penduduk penyuluhan dan penggerakan',
      'bidang pengendalian penduduk',
      'bidang dalduk dan penyuluhan',
      'bidang dalduk',
      'dalduk',
    ],
  },
  {
    id: 'dk-p2kb',
    name: 'Dinas Kesehatan Pengendalian Penduduk dan Keluarga Berencana',
    cluster: 'DINKES',
    aliases: [
      'dinas kesehatan pengendalian penduduk dan keluarga berencana',
      'dinas kesehatan p2kb',
      'dinkes p2kb',
      'dinkesp2kb',
    ],
  },
];

export interface ResolvedUnitOption {
  id: string;
  name: string;
  cluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS';
}

export const ALL_ABK_UNIT_OPTIONS: ResolvedUnitOption[] = [
  ...EXTRA_DINKES_UNIT_OPTIONS.map((u) => ({ id: u.id, name: u.name, cluster: u.cluster })),
  ...UNITS.map((u) => ({ id: u.id, name: u.name, cluster: u.cluster })),
];

function normalizeUnitLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[,.;:/()_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findUnitByName(name: string): UnitWork | undefined {
  const lower = name.trim().toLowerCase();
  if (!lower) return undefined;
  return UNITS.find(
    (u) =>
      u.name.toLowerCase() === lower ||
      u.shortName.toLowerCase() === lower ||
      lower.includes(u.shortName.toLowerCase())
  );
}

const UNIT_FOLDER_ALIASES: Array<{ unitId: string; alias: string; wordBoundary?: boolean }> = [
  { unitId: 'uptd-labkesda', alias: 'laboratorium kesehatan daerah' },
  { unitId: 'uptd-labkesda', alias: 'labkesda' },
  { unitId: 'dk-jf', alias: 'jf di bawah kadinkesp2kb' },
  { unitId: 'dk-jf', alias: 'jf di bawah kadinkes' },
  { unitId: 'dk-jf', alias: 'kadinkesp2kb' },
  { unitId: 'dk-sek-umpeg', alias: 'umum dan kepegawaian' },
  { unitId: 'dk-sek-keu', alias: 'sub bagian keuangan' },
  { unitId: 'dk-sek-keu', alias: 'sekretariat keuangan' },
  { unitId: 'dk-sek-pep', alias: 'perencanaan evaluasi dan pelaporan' },
  { unitId: 'dk-kesmas', alias: 'kesehatan masyarakat' },
  { unitId: 'dk-kesmas', alias: 'kesmas', wordBoundary: true },
  { unitId: 'dk-p2p', alias: 'pencegahan dan pengendalian penyakit' },
  { unitId: 'dk-p2p', alias: 'p2p', wordBoundary: true },
  { unitId: 'dk-yankes', alias: 'pelayanan kesehatan' },
  { unitId: 'dk-yankes', alias: 'yankes', wordBoundary: true },
  { unitId: 'dk-sdk', alias: 'sumber daya kesehatan' },
  { unitId: 'dk-sdk', alias: 'sdk', wordBoundary: true },
  { unitId: 'dk-kb', alias: 'ketahanan dan kesejahteraan' },
  { unitId: 'dk-kb', alias: 'bidang kb', wordBoundary: true },
];

function matchPhrase(normText: string, phrase: string, wordBoundary = false): boolean {
  if (!phrase) return false;
  if (!wordBoundary) return normText.includes(phrase);
  return ` ${normText} `.includes(` ${phrase} `);
}

/**
 * Mencocokkan nama Unit Kerja dari berkas Anjab-ABK, nama folder, maupun dropdown dengan
 * memprioritaskan kecocokan spesifik 36 Unit Resmi lalu opsi induk/pimpinan Dinkes.
 */
export function findUnitOptionByName(name: string): ResolvedUnitOption | undefined {
  const lower = name.trim().toLowerCase();
  const norm = normalizeUnitLookup(name);
  if (!norm) return undefined;

  // 1. Exact match on EXTRA_DINKES_UNIT_OPTIONS or UNITS
  const exactExtra = EXTRA_DINKES_UNIT_OPTIONS.find(
    (u) => normalizeUnitLookup(u.name) === norm
  );
  if (exactExtra) return { id: exactExtra.id, name: exactExtra.name, cluster: exactExtra.cluster };

  const exactUnit = UNITS.find(
    (u) =>
      u.name.toLowerCase() === lower ||
      u.shortName.toLowerCase() === lower ||
      normalizeUnitLookup(u.name) === norm ||
      normalizeUnitLookup(u.shortName) === norm
  );
  if (exactUnit) return { id: exactUnit.id, name: exactUnit.name, cluster: exactUnit.cluster };

  // 2. Specific 36-unit substring match (skip generic short names <= 4 chars without boundary)
  const partialUnit = UNITS.find((u) => {
    const sn = u.shortName.toLowerCase();
    return sn.length >= 4 ? lower.includes(sn) : matchPhrase(norm, normalizeUnitLookup(sn), true);
  });
  if (partialUnit) {
    return { id: partialUnit.id, name: partialUnit.name, cluster: partialUnit.cluster };
  }

  // 3. Real folder & organizational aliases for 36 official units
  for (const entry of UNIT_FOLDER_ALIASES) {
    if (matchPhrase(norm, entry.alias, entry.wordBoundary)) {
      const target = UNITS.find((u) => u.id === entry.unitId);
      if (target) return { id: target.id, name: target.name, cluster: target.cluster };
    }
  }

  // 4. Special handling for "sekretariat dinkesp2kb" / "sekretariat dinas" -> Sekretaris Dinas Kesehatan
  if (
    norm.includes('sekretariat dinkesp2kb') ||
    norm.includes('sekretariat dinkes') ||
    norm.includes('sekretariat dinas')
  ) {
    const sek = EXTRA_DINKES_UNIT_OPTIONS.find((u) => u.id === 'dk-sekretaris');
    if (sek) return { id: sek.id, name: sek.name, cluster: sek.cluster };
  }

  // 5. Longest alias match on EXTRA_DINKES_UNIT_OPTIONS (so P2KB & Sekretaris win over generic Dinas Kesehatan)
  const aliasCandidates = EXTRA_DINKES_UNIT_OPTIONS.flatMap((u) =>
    u.aliases.map((alias) => ({ unit: u, alias: normalizeUnitLookup(alias) }))
  ).sort((a, b) => b.alias.length - a.alias.length);

  for (const cand of aliasCandidates) {
    if (cand.alias && norm.includes(cand.alias)) {
      return { id: cand.unit.id, name: cand.unit.name, cluster: cand.unit.cluster };
    }
  }

  return undefined;
}



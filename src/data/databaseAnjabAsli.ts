import rawDatabase from './databaseAnjabAsli.json';

export interface OfficialAnjabTaskJson {
  no: number;
  uraian: string;
  hasil: string;
  jumlah: number;
  waktu: number;
  wke: number;
}

export interface OfficialAnjabRecord {
  jabatan: string;
  file_sumber?: string;
  unit_sumber: string;
  iktisar: string;
  pendidikan: string;
  pengalaman?: string;
  kelas_jabatan: string;
  satuan_default: string;
  total_desimal: number;
  abk_bulat: number;
  tugas: OfficialAnjabTaskJson[];
}

export interface RekapPetaJabatanSheet {
  file: string;
  folder: string;
  sheet: string;
  rows: number;
}

interface RawDatabaseUtuh {
  anjab_detail: Record<string, OfficialAnjabRecord>;
  rekap_peta_jabatan: RekapPetaJabatanSheet[];
}

export interface OfficialAnjabEntry extends OfficialAnjabRecord {
  key: string;
  raw_jabatan: string;
}

const RAW_DB = rawDatabase as unknown as RawDatabaseUtuh;
const RAW_DETAIL_MAP: Record<string, OfficialAnjabRecord> = RAW_DB?.anjab_detail || {};

/**
 * Daftar 22 metadata sheet Rekap Peta Jabatan dari file lampiran
 * DATABASE_ANJAB_211_UTUH.json (Keputusan Bupati Kupang Nomor 652/KEP/HK/2025).
 */
export const REKAP_PETA_JABATAN_SHEETS: RekapPetaJabatanSheet[] = Array.isArray(
  RAW_DB?.rekap_peta_jabatan
)
  ? RAW_DB.rekap_peta_jabatan
  : [];

/**
 * Nama sumber resmi database yang tertanam sebagai Single Source of Truth.
 */
export const OFFICIAL_ANJAB_SOURCE_FILE = 'DATABASE_ANJAB_211_UTUH.json';
export const OFFICIAL_ANJAB_DECREE_REF = 'Kepbup Kupang 652/KEP/HK/2025';
export const OFFICIAL_ANJAB_TOTAL_FILES = 211;

const LOWERCASE_WORDS = new Set(['dan', 'di', 'ke', 'dari', 'pada', 'untuk', 'yang', 'serta']);
const UPPERCASE_WORDS = new Set(['uptd', 'kkb', 'kb', 'sdm', 'p2kb', 'p2p', 'sp']);
const LEVEL_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /^ahli\s+utama\s*[-–_:]\s*(.+)$/i, label: 'Ahli Utama' },
  { re: /^ahli\s+madya\s*[-–_:]\s*(.+)$/i, label: 'Ahli Madya' },
  { re: /^ahli\s+muda\s*[-–_:]\s*(.+)$/i, label: 'Ahli Muda' },
  { re: /^ahli\s+pertama\s*[-–_:]\s*(.+)$/i, label: 'Ahli Pertama' },
  { re: /^penyelia\s*[-–_:]\s*(.+)$/i, label: 'Penyelia' },
  { re: /^mahir\s*[-–_:]\s*(.+)$/i, label: 'Mahir' },
  { re: /^terampil\s*[-–_:]\s*(.+)$/i, label: 'Terampil' },
  { re: /^pemula\s*[-–_:]\s*(.+)$/i, label: 'Pemula' },
];

function applyTypoAndCanonicalFixes(text: string): string {
  return text
    .replace(/\bpemyelia\b/gi, 'Penyelia')
    .replace(/\belektormedis\b/gi, 'Elektromedis')
    .replace(/\boprasional\b/gi, 'Operasional')
    .replace(/\boprerasional\b/gi, 'Operasional')
    .replace(/\boeprasional\b/gi, 'Operasional')
    .replace(/\bprilaku\b/gi, 'Perilaku')
    .replace(/\bnutisionis\b/gi, 'Nutrisionis')
    .replace(/\badminitrasi\b/gi, 'Administrasi')
    .replace(/\bpromosi\s+ilmu\s+kesehatan\s+dan\s+perilaku\b/gi, 'Promosi Kesehatan dan Ilmu Perilaku')
    .replace(/\bpsikologi\s+klinis\b/gi, 'Psikolog Klinis')
    .replace(/\bterapis\s+gigi$/i, 'Terapis Gigi dan Mulut')
    .replace(/\bpranata\s+laboratorium$/i, 'Pranata Laboratorium Kesehatan')
    .replace(/\bepidemiolog$/i, 'Epidemiolog Kesehatan')
    .replace(/\bentomolog$/i, 'Entomolog Kesehatan')
    .replace(/\bperencana\s+ahli\s+madya\b/gi, 'Perencana')
    .replace(/\b(?<!tenaga\s)sanitasi\s+lingkungan\b/gi, 'Tenaga Sanitasi Lingkungan')
    .replace(/\bdokter\s+sp\s+kedokteran\s+keluarga\s+layanan\s+primer\b/gi, 'Dokter Spesialis Kedokteran Keluarga Layanan Primer');
}

function toSmartTitleCase(raw: string): string {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  return words
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (UPPERCASE_WORDS.has(lower)) {
        if (lower === 'kkb') return 'KKB';
        return lower.toUpperCase();
      }
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Menurunkan nama jabatan resmi yang bersih dari `file_sumber` ketika field
 * `jabatan` pada JSON mentah berisi teks header nyasar seperti "DALAM HAL".
 */
export function deriveJabatanFromFileSumber(
  fileSumber?: string,
  rawJabatan?: string,
  fallbackKey?: string
): string {
  const cleanRaw = String(rawJabatan || '').trim();
  if (cleanRaw && cleanRaw.toUpperCase() !== 'DALAM HAL' && cleanRaw.length >= 4) {
    return cleanRaw;
  }

  const base = String(fileSumber || fallbackKey || '')
    .replace(/\.(xlsx|xls|csv)$/i, '')
    .trim();
  if (!base) return cleanRaw || 'Jabatan';

  // Buang nomor urut di awal nama file: "1.a ", "2.19 ", "10.12. ", "43 .", "24 "
  let stem = base
    .replace(/^\d+(?:\.\d+|\.[a-z])*\s*\.?\s+/i, '')
    .replace(/^\d+\s*\.\s*(?=[a-zA-Z])/i, '')
    .replace(/^[.\s\-–_]+/, '')
    .replace(/\s*[-–_]+\s*$/, '')
    .replace(/_/g, ' _ ')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalisasi spasi di sekitar pemisah "-" atau "_" untuk pencocokan pola jenjang
  stem = stem.replace(/\s*([\-–_])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();
  // Rapikan typo sebelum memisahkan jenjang
  stem = stem.replace(/\bpemyelia\b/gi, 'Penyelia');

  for (const { re, label } of LEVEL_PATTERNS) {
    const m = stem.match(re);
    if (m && m[1]) {
      const core = applyTypoAndCanonicalFixes(
        m[1].replace(/^[-–_\s]+/, '').replace(/[-–_\s]+$/, '').trim()
      );
      if (core) {
        return `${toSmartTitleCase(core)} ${label}`;
      }
    }
  }

  const fixed = applyTypoAndCanonicalFixes(
    stem.replace(/\s*[-–_]\s*/g, ' ').replace(/\s+/g, ' ').trim()
  );

  // Rapikan urutan "Penata KKB ahli pertama" -> "Penata KKB Ahli Pertama"
  const titled = toSmartTitleCase(fixed);
  return titled.replace(/\bKkb\b/g, 'KKB');
}

/**
 * Seluruh 191 rekaman Anjab-ABK detail resmi dari lampiran
 * DATABASE_ANJAB_211_UTUH.json (Keputusan Bupati Kupang Nomor 652/KEP/HK/2025).
 */
export const DATABASE_ANJAB_ASLI_ENTRIES: OfficialAnjabEntry[] = Object.entries(
  RAW_DETAIL_MAP
).map(([key, value]) => ({
  ...value,
  key,
  raw_jabatan: value.jabatan,
  jabatan: deriveJabatanFromFileSumber(value.file_sumber, value.jabatan, key),
}));

/**
 * Daftar nama jabatan unik dari 191 formasi resmi untuk saran dropdown.
 */
export const OFFICIAL_ANJAB_JABATAN_NAMES: string[] = Array.from(
  new Set(DATABASE_ANJAB_ASLI_ENTRIES.map((e) => e.jabatan.trim()).filter(Boolean))
).sort((a, b) => a.localeCompare(b, 'id'));

/**
 * Menormalkan nama jabatan secara fleksibel:
 * - huruf kecil
 * - abaikan awalan "JF " / "Jabatan Fungsional "
 * - selaraskan singkatan resmi (KB, KKB, Dokter/Dokter Umum, Sanitarian, Promkes, Pranata Lab, Adminkes)
 */
export function normalizeAnjabMatchKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^\s*(?:jabatan\s+fungsional|jf\.?)\s+/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\bkkb\b/g, 'kependudukan dan keluarga berencana')
    .replace(/\bkb\b/g, 'keluarga berencana')
    .replace(/\badminkes\b/g, 'administrator kesehatan')
    .replace(/\bsanitarian\b/g, 'sanitasi lingkungan')
    .replace(/\btenaga\s+sanitasi\s+lingkungan\b/g, 'sanitasi lingkungan')
    .replace(/\btenaga\s+promosi\s+(?:ilmu\s+)?kesehatan\s+dan\s+(?:ilmu\s+)?pr(?:i|e)laku\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\btenaga\s+promosi\s+kesehatan\s+dan\s+ilmu\s+perilaku\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\bpenyuluh\s+kesmas\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\bpromkes(?:\s+(?:dan\s+)?ilmu\s+perilaku)?\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\bpromosi\s+ilmu\s+kesehatan\s+dan\s+pr(?:i|e)laku\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\bpromosi\s+ilmu\s+kesehatan\s+dan\s+perilaku\b/g, 'promosi kesehatan dan ilmu perilaku')
    .replace(/\bpranata\s+lab(?:kes|oratorium)?(?:\s+kesehatan)?\b/g, 'pranata laboratorium kesehatan')
    .replace(/\bnutrisionis\s+kesehatan\b/g, 'nutrisionis')
    .replace(/\bterapis\s+gigi(?:\s+dan\s+mulut)?\b/g, 'terapis gigi dan mulut')
    .replace(/\bpsikologi\s+klinis\b/g, 'psikolog klinis')
    .replace(/\belectromedis\b/g, 'elektromedis')
    .replace(/\belektormedis\b/g, 'elektromedis')
    .replace(/\boprasional\b/g, 'operasional')
    .replace(/\boprerasional\b/g, 'operasional')
    .replace(/\boeprasional\b/g, 'operasional')
    .replace(/\bprilaku\b/g, 'perilaku')
    .replace(/\bpemyelia\b/g, 'penyelia')
    .replace(/\bdokter\s+umum\b/g, 'dokter')
    .replace(/\bepidemiolog(?:i)?(?!\s+kesehatan)\b/g, 'epidemiolog kesehatan')
    .replace(/\bentomolog(?:i)?(?!\s+kesehatan)\b/g, 'entomolog kesehatan')
    .replace(/\btata\s+usaha\s+uptd\s+puskesmas\b/g, 'tata usaha puskesmas')
    .replace(/\bsat\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Kunci token-set terurut untuk mencocokkan variasi urutan kata dan kata sambung
 * seperti "Perawat Pertama" <-> "Perawat Ahli Pertama"
 * atau "Penata Kependudukan dan KB Ahli Pertama" <-> "Penata KKB Ahli Pertama".
 */
export function tokenizeAnjabKey(raw: string): string {
  const normalized = normalizeAnjabMatchKey(raw)
    .replace(/\bahli\b/g, ' ')
    .replace(/\bdan\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return '';
  return Array.from(new Set(normalized.split(' ').filter(Boolean)))
    .sort()
    .join(' ');
}

function normalizeUnitKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreUnitMatch(unitSumber: string, targetUnit?: string): number {
  if (!targetUnit) return 0;
  const a = normalizeUnitKey(unitSumber);
  const b = normalizeUnitKey(targetUnit);
  if (!a || !b) return 0;
  if (a === b) return 200;
  if (a.includes(b) || b.includes(a)) return 160;

  let score = 0;

  // Prioritas utama klaster unit kerja agar Puskesmas, Labkesda, Sekretariat & Bidang tidak tertukar
  const isSourcePkm = a.includes('puskesmas');
  const isTargetPkm = b.includes('puskesmas');
  if (isSourcePkm && isTargetPkm) score += 140;
  else if (isSourcePkm !== isTargetPkm) score -= 40;

  const isSourceLab = a.includes('laboratorium');
  const isTargetLab = b.includes('labkesda') || b.includes('laboratorium');
  if (isSourceLab && isTargetLab) score += 140;

  const keywords: Array<[string, string[]]> = [
    ['fatukanutu', ['fatukanutu']],
    ['sekretariat', ['sekretariat', 'sekretaris']],
    ['keuangan', ['keuangan']],
    ['umum dan kepegawaian', ['umum dan kepegawaian', 'kepegawaian']],
    ['kesehatan masyarakat', ['kesehatan masyarakat', 'kesmas']],
    ['pencegahan dan pengendalian penyakit', ['pencegahan', 'p2p']],
    ['pelayanan dan sumber daya kesehatan', ['pelayanan', 'yankes', 'sumber daya kesehatan', 'sdk']],
    ['ketahanan dan kesejahteraan', ['ketahanan', 'kesejahteraan', 'bidang kb']],
    ['pengendalian penduduk', ['pengendalian penduduk', 'penyuluhan dan penggerakan']],
    ['kadinkesp2kb', ['kadinkes', 'kepala dinas', 'dinas kesehatan']],
  ];
  for (const [srcKw, tgtKws] of keywords) {
    if (a.includes(srcKw) && tgtKws.some((t) => b.includes(t))) {
      score += 90;
    }
  }

  return score;
}

/**
 * Memastikan string pendidikan pada JSON bukan angka/label header nyasar
 * hasil ekstraksi Excel (contoh: "0.0576", "0.022", "0.0192", "Laporan", "Pendidikan Formal", "0").
 */
export function isLikelyValidPendidikan(raw?: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean || clean === '-') return false;
  if (/^[0-9.,\s]+$/.test(clean)) return false;
  if (/^(laporan|dokumen|berkas|kegiatan|pasien|pendidikan\s+formal)$/i.test(clean)) return false;
  return clean.length >= 3;
}

/**
 * Mencari rekaman resmi DATABASE_ANJAB_211_UTUH.json (191 formasi) secara fleksibel
 * (abaikan huruf besar/kecil, awalan "JF ", singkatan KB/KKB/Sanitarian/Promkes/Adminkes,
 * serta prioritas unit sumber Puskesmas vs Labkesda vs Sekretariat vs Bidang).
 * Tidak pernah mencocokkan lintas rumpun atau jenjang jabatan berbeda.
 */
interface IndexedOfficialAnjabEntry {
  entry: OfficialAnjabEntry;
  norm: string;
  token: string;
  nonZeroTasksBonus: number;
  entryKl: number;
}

const INDEXED_OFFICIAL_ENTRIES: IndexedOfficialAnjabEntry[] = DATABASE_ANJAB_ASLI_ENTRIES.map(
  (entry) => ({
    entry,
    norm: normalizeAnjabMatchKey(entry.jabatan),
    token: tokenizeAnjabKey(entry.jabatan),
    nonZeroTasksBonus: Math.min(10, entry.tugas.filter((t) => Number(t.jumlah) > 0).length * 0.1),
    entryKl: Number(entry.kelas_jabatan),
  })
);

const OFFICIAL_BY_NORM = new Map<string, IndexedOfficialAnjabEntry[]>();
const OFFICIAL_BY_TOKEN = new Map<string, IndexedOfficialAnjabEntry[]>();
const OFFICIAL_KEPALA_UPTD: IndexedOfficialAnjabEntry[] = [];

for (const item of INDEXED_OFFICIAL_ENTRIES) {
  if (item.norm) {
    const bucket = OFFICIAL_BY_NORM.get(item.norm);
    if (bucket) bucket.push(item);
    else OFFICIAL_BY_NORM.set(item.norm, [item]);
  }
  if (item.token) {
    const bucket = OFFICIAL_BY_TOKEN.get(item.token);
    if (bucket) bucket.push(item);
    else OFFICIAL_BY_TOKEN.set(item.token, [item]);
  }
  if (item.norm === 'kepala uptd') {
    OFFICIAL_KEPALA_UPTD.push(item);
  }
}

const OFFICIAL_LOOKUP_CACHE = new Map<string, OfficialAnjabEntry | null>();

export function findOfficialAnjabEntry(
  jabatan: string,
  unitName?: string,
  kelasJabatan?: number
): OfficialAnjabEntry | null {
  const cacheKey = `${jabatan || ''}|${unitName || ''}|${kelasJabatan || ''}`;
  if (OFFICIAL_LOOKUP_CACHE.has(cacheKey)) {
    return OFFICIAL_LOOKUP_CACHE.get(cacheKey) ?? null;
  }

  const targetNorm = normalizeAnjabMatchKey(jabatan);
  const targetToken = tokenizeAnjabKey(jabatan);
  const targetUnitNorm = normalizeUnitKey(unitName || '');
  if (!targetNorm && !targetToken) {
    OFFICIAL_LOOKUP_CACHE.set(cacheKey, null);
    return null;
  }

  const candidateScores = new Map<IndexedOfficialAnjabEntry, number>();
  const recordCandidate = (item: IndexedOfficialAnjabEntry, titleScore: number) => {
    const prev = candidateScores.get(item);
    if (prev === undefined || titleScore > prev) {
      candidateScores.set(item, titleScore);
    }
  };

  const exactBucket = OFFICIAL_BY_NORM.get(targetNorm);
  if (exactBucket) {
    for (const item of exactBucket) recordCandidate(item, 1000);
  }
  const tokenBucket = OFFICIAL_BY_TOKEN.get(targetToken);
  if (tokenBucket) {
    for (const item of tokenBucket) recordCandidate(item, 920);
  }
  const isPuskesmasContext =
    targetNorm.includes('puskesmas') || targetUnitNorm.includes('puskesmas');

  if (
    isPuskesmasContext &&
    (targetNorm === 'kepala uptd puskesmas' ||
      targetNorm === 'kepala puskesmas' ||
      targetNorm === 'kepala uptd')
  ) {
    for (const item of OFFICIAL_KEPALA_UPTD) recordCandidate(item, 900);
  }
  if (
    isPuskesmasContext &&
    (targetNorm === 'kepala sub bagian tata usaha' ||
      targetNorm === 'kepala sub bagian tata usaha uptd' ||
      targetNorm === 'kasubag tata usaha' ||
      targetNorm === 'kasubag tu')
  ) {
    const kasubagPkmBucket = OFFICIAL_BY_NORM.get('kepala sub bagian tata usaha puskesmas');
    if (kasubagPkmBucket) {
      for (const item of kasubagPkmBucket) recordCandidate(item, 900);
    }
  }

  let best: { entry: OfficialAnjabEntry; score: number } | null = null;
  for (const [item, titleScore] of candidateScores) {
    const unitScore = scoreUnitMatch(item.entry.unit_sumber, unitName);
    const klScore =
      kelasJabatan && Number.isFinite(item.entryKl) && item.entryKl === kelasJabatan ? 25 : 0;
    const totalScore = titleScore + unitScore + klScore + item.nonZeroTasksBonus;
    if (!best || totalScore > best.score) {
      best = { entry: item.entry, score: totalScore };
    }
  }

  const result = best ? best.entry : null;
  if (OFFICIAL_LOOKUP_CACHE.size > 2000) OFFICIAL_LOOKUP_CACHE.clear();
  OFFICIAL_LOOKUP_CACHE.set(cacheKey, result);
  return result;
}

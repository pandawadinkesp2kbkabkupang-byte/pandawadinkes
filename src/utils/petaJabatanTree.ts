import { Employee } from '../types';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from '../data/units';
import {
  ALL_OFFICIAL_PETA_ROWS,
  mergeLiveWithOfficialPetaRows,
  OFFICIAL_PETA_LABKESDA_ROWS,
} from '../data/petaJabatanResmi';
import {
  isPuskesmasJfMadyaJabatan,
  normPuskesmasTitle,
  OFFICIAL_PUSKESMAS_ALL_TEMPLATE,
} from '../data/petaJabatanPuskesmas';
import { ComputedAbkRow, computeUsulanFormasi, normalizeJabatan } from './calculations';

export interface OrgNodeCard {
  id: string;
  title: string;
  subtitle?: string;
  kelasJabatan: number;
  eksisting: number;
  tubel: number;
  abk: number;
  selisih: number;
  row?: ComputedAbkRow;
  /** Fallback metadata if clicking a structural box without an existing row in abkPositions */
  fallbackUnitName: string;
  fallbackCluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS';
}

export interface OrgGroupCard {
  id: string;
  title: string;
  subtitle?: string;
  headNode?: OrgNodeCard | null;
  rows: ComputedAbkRow[];
  /** Pemisahan tabel bertumpuk resmi Lampiran II: Kelompok Jabatan Fungsional & Jabatan Pelaksana */
  fungsionalRows?: ComputedAbkRow[];
  pelaksanaRows?: ComputedAbkRow[];
  accent: 'teal' | 'sky' | 'amber' | 'slate';
}

export interface KekuatanPegawaiSummary {
  totalPegawai: number;
  pnsRows: Array<{ label: string; count: number }>;
  pnsTotal: number;
  pppkRows: Array<{ label: string; count: number }>;
  pppkTotal: number;
  nonAsnTotal: number;
  jenisJabatan: Array<{ label: string; count: number }>;
}

export interface KelasJabatanRecapRow {
  kelas: number;
  label: string;
  b: number;
  k: number;
  s: number;
}

export interface KelasJabatanRecap {
  rows: KelasJabatanRecapRow[];
  totalB: number;
  totalK: number;
  totalS: number;
  otherCount: number;
}

export type PetaUnitSelection = 'DINKES_INDUK' | 'UPTD_LABKESDA' | string;

export function getPetaUnitLabel(selection: PetaUnitSelection): string {
  if (selection === 'DINKES_INDUK') {
    return 'DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA KABUPATEN KUPANG';
  }
  if (selection === 'UPTD_LABKESDA') {
    return 'UPTD LABORATORIUM KESEHATAN DAERAH KABUPATEN KUPANG';
  }
  const unit = UNITS.find((u) => u.name === selection || u.id === selection);
  if (unit) return unit.name.toUpperCase();
  return selection.toUpperCase();
}

export function filterRowsForPetaUnit(
  allRows: ComputedAbkRow[],
  selection: PetaUnitSelection
): ComputedAbkRow[] {
  if (selection === 'DINKES_INDUK') {
    return allRows.filter((r) => r.cluster === 'DINKES');
  }
  if (selection === 'UPTD_LABKESDA') {
    return allRows.filter((r) => r.cluster === 'LABKESDA');
  }
  const lower = selection.trim().toLowerCase();
  return allRows.filter(
    (r) =>
      r.unitName.trim().toLowerCase() === lower ||
      r.unitId.trim().toLowerCase() === lower
  );
}

export function filterEmployeesForPetaUnit(
  employees: Employee[],
  selection: PetaUnitSelection
): Employee[] {
  if (selection === 'DINKES_INDUK') {
    return employees.filter((e) => {
      const lower = (e.tempatBertugas || '').toLowerCase();
      return !lower.includes('puskesmas') && !lower.includes('labkesda');
    });
  }
  if (selection === 'UPTD_LABKESDA') {
    return employees.filter((e) => (e.tempatBertugas || '').toLowerCase().includes('labkesda'));
  }
  const lower = selection.trim().toLowerCase();
  return employees.filter((e) => (e.tempatBertugas || '').trim().toLowerCase() === lower);
}

export function isStructuralJabatan(jabatan: string): boolean {
  const j = normalizeJabatan(jabatan);
  return (
    /^kepala\s+(dinas|bidang|sub\s*bagian|kasubag|uptd|puskesmas|seksi)/.test(j) ||
    /^sekretaris(\s+dinas)?$/.test(j) ||
    /^kasubag\b/.test(j)
  );
}

export function isPelaksanaJabatan(jabatan: string): boolean {
  const raw = jabatan.trim();
  if (/^(jf\.?|jabatan\s+fungsional)\s+/i.test(raw)) return false;
  const j = normalizeJabatan(jabatan);
  if (isStructuralJabatan(jabatan)) return false;
  return (
    /(pengadministrasi|pengolah\s+data|operator|penelaah|penata\s+(?:layanan|kelola)|pengelola\s+layanan|pramu|pengemudi|sopir|petugas\s+keamanan|penjaga|bendahara|verifikator|analis\s+(keuangan|data|program|perencanaan|kepegawaian)|penyusun|pelaksana|administrasi\s+umum)/.test(
      j
    )
  );
}

export function classifyJenisJabatan(
  jabatan: string
): 'JPT' | 'Administrator' | 'Pengawas' | 'Jfung' | 'Jpel' {
  const j = normalizeJabatan(jabatan);
  if (j.includes('kepala dinas')) return 'JPT';
  if (j.includes('sekretaris dinas') || j.includes('kepala bidang') || j === 'sekretaris') {
    return 'Administrator';
  }
  if (
    j.includes('kepala sub bagian') ||
    j.includes('kasubag') ||
    j.includes('kepala seksi') ||
    j.includes('kepala uptd') ||
    j.includes('kepala puskesmas')
  ) {
    return 'Pengawas';
  }
  if (isPelaksanaJabatan(jabatan)) return 'Jpel';
  return 'Jfung';
}

const PNS_RANK_BANDS = ['IV/e', 'IV/d', 'IV/c', 'IV/b', 'IV/a', 'III/d', 'III/c', 'III/b', 'III/a', 'II/d', 'II/c', 'II/b', 'II/a', 'I/d', 'I/c', 'I/b', 'I/a'];
const PPPK_RANK_BANDS = ['X', 'IX', 'VIII', 'VII', 'VI', 'V', 'IV', 'III'];

export function computeKekuatanPegawaiSummary(
  employees: Employee[],
  unitRows: ComputedAbkRow[]
): KekuatanPegawaiSummary {
  const pnsCount = new Map<string, number>();
  const pppkCount = new Map<string, number>();
  let nonAsnTotal = 0;

  const jenisMap = {
    JPT: 0,
    Administrator: 0,
    Pengawas: 0,
    Jfung: 0,
    Jpel: 0,
  };

  for (const emp of employees) {
    const gol = String(emp.golRuang || '').trim();
    if (emp.statusKepegawaian === 'PNS' || emp.statusKepegawaian === 'CPNS') {
      const normalized = gol.replace(/\s+/g, '');
      pnsCount.set(normalized, (pnsCount.get(normalized) || 0) + 1);
    } else if (emp.statusKepegawaian === 'PPPK') {
      const normalized = gol.replace(/^gol\.?\s*/i, '').toUpperCase();
      pppkCount.set(normalized, (pppkCount.get(normalized) || 0) + 1);
    } else {
      nonAsnTotal++;
    }
    const kind = classifyJenisJabatan(emp.jabatan);
    jenisMap[kind]++;
  }

  // Fallback jika belum ada pegawai di unit tapi ada formasi ABK: tetap tampilkan 0 yang akurat
  const pnsRows = PNS_RANK_BANDS.map((label) => ({
    label,
    count: pnsCount.get(label) || 0,
  }));
  const pnsTotal = pnsRows.reduce((s, r) => s + r.count, 0);

  const pppkRows = PPPK_RANK_BANDS.map((label) => ({
    label,
    count: pppkCount.get(label) || 0,
  }));
  let extraPppk = 0;
  for (const [k, v] of pppkCount) {
    if (!PPPK_RANK_BANDS.includes(k)) extraPppk += v;
  }
  const pppkTotal = pppkRows.reduce((s, r) => s + r.count, 0) + extraPppk;

  // Hitung formasi struktural bila pegawai kosong agar ringkasan tetap informatif
  void unitRows;

  return {
    totalPegawai: employees.length,
    pnsRows,
    pnsTotal,
    pppkRows,
    pppkTotal,
    nonAsnTotal,
    jenisJabatan: [
      { label: 'JPT Pratama', count: jenisMap.JPT },
      { label: 'Administrator', count: jenisMap.Administrator },
      { label: 'Pengawas', count: jenisMap.Pengawas },
      { label: 'Fungsional (Jfung)', count: jenisMap.Jfung },
      { label: 'Pelaksana (Jpel)', count: jenisMap.Jpel },
    ],
  };
}

/**
 * Rekapitulasi Kelas Jabatan resmi (Kelas 14 s/d Kelas 5) yang terhitung ulang otomatis
 * setiap kali nilai KL atau ABK (K) berubah di mana pun.
 */
export function computeKelasJabatanRecap(
  rows: ComputedAbkRow[],
  options?: {
    minKelas?: number;
    maxKelas?: number;
    hideEmptyKelas13?: boolean;
    hideEmptyAboveKelas?: number;
  }
): KelasJabatanRecap {
  const minKelas = options?.minKelas ?? 5;
  const maxKelas = options?.maxKelas ?? 14;
  const byKelas = new Map<number, { b: number; k: number; s: number }>();
  for (let kl = maxKelas; kl >= minKelas; kl--) {
    byKelas.set(kl, { b: 0, k: 0, s: 0 });
  }

  let totalB = 0;
  let totalK = 0;
  let totalS = 0;
  let otherCount = 0;

  for (const row of rows) {
    const kl = Math.max(1, Math.min(20, Math.round(Number(row.kelasJabatan) || 7)));
    const bucketKl = kl >= minKelas && kl <= maxKelas ? kl : kl > maxKelas ? maxKelas : minKelas;
    if (kl < minKelas || kl > maxKelas) otherCount++;
    const cur = byKelas.get(bucketKl)!;
    cur.b += row.eksistingAktif;
    cur.k += row.standarAbk;
    cur.s += row.selisih;
    totalB += row.eksistingAktif;
    totalK += row.standarAbk;
    totalS += row.selisih;
  }

  const recapRows: KelasJabatanRecapRow[] = [];
  for (let kl = maxKelas; kl >= minKelas; kl--) {
    const cur = byKelas.get(kl)!;
    if (
      options?.hideEmptyKelas13 &&
      kl === 13 &&
      cur.b === 0 &&
      cur.k === 0 &&
      cur.s === 0
    ) {
      continue;
    }
    if (
      typeof options?.hideEmptyAboveKelas === 'number' &&
      kl > options.hideEmptyAboveKelas &&
      cur.k === 0 &&
      cur.b === 0 &&
      cur.s === 0
    ) {
      continue;
    }
    recapRows.push({
      kelas: kl,
      label: `Kelas ${kl}`,
      b: cur.b,
      k: cur.k,
      s: cur.s,
    });
  }

  return { rows: recapRows, totalB, totalK, totalS, otherCount };
}

function makeNode(
  id: string,
  title: string,
  defaultKl: number,
  fallbackUnitName: string,
  fallbackCluster: 'DINKES' | 'LABKESDA' | 'PUSKESMAS',
  matched?: ComputedAbkRow,
  subtitle?: string
): OrgNodeCard {
  return {
    id,
    title: matched?.jabatan || title,
    subtitle,
    kelasJabatan: matched?.kelasJabatan ?? defaultKl,
    eksisting: matched?.eksistingAktif ?? 0,
    tubel: matched?.jumlahTubel ?? 0,
    abk: matched?.standarAbk ?? 1,
    selisih: matched ? matched.selisih : -1,
    row: matched,
    fallbackUnitName: matched?.unitName || fallbackUnitName,
    fallbackCluster: matched?.cluster || fallbackCluster,
  };
}

export interface DinkesIndukTree {
  kepalaDinas: OrgNodeCard;
  sekretaris: OrgNodeCard;
  jfKadinkes: OrgGroupCard;
  sekretariatGroups: OrgGroupCard[];
  bidangGroups: OrgGroupCard[];
  uptdLabkesda: UptdTree;
  dinkesRecap: KelasJabatanRecap;
  labkesdaRecap: KelasJabatanRecap;
}

export function buildDinkesIndukTree(
  allRows: ComputedAbkRow[],
  options?: { includeOfficialBaseline?: boolean }
): DinkesIndukTree {
  const effectiveRows = options?.includeOfficialBaseline
    ? mergeLiveWithOfficialPetaRows(allRows, ALL_OFFICIAL_PETA_ROWS)
    : allRows;
  const dinkesRows = filterRowsForPetaUnit(effectiveRows, 'DINKES_INDUK');

  const findRow = (predicate: (r: ComputedAbkRow) => boolean) =>
    dinkesRows.find(predicate);

  const kadisRow = findRow((r) => normalizeJabatan(r.jabatan).includes('kepala dinas'));
  const sekRow = findRow(
    (r) =>
      normalizeJabatan(r.jabatan).includes('sekretaris dinas') ||
      normalizeJabatan(r.jabatan) === 'sekretaris'
  );

  const kepalaDinas = makeNode(
    'node-kadis',
    'Kepala Dinas Kesehatan, P2KB',
    14,
    'Dinas Kesehatan',
    'DINKES',
    kadisRow,
    'JPT Pratama'
  );

  const sekretaris = makeNode(
    'node-sekdin',
    'Sekretaris Dinas',
    12,
    'Sekretaris Dinas Kesehatan',
    'DINKES',
    sekRow,
    'Administrator'
  );

  const jfKadisRows = dinkesRows.filter(
    (r) =>
      r.id !== kadisRow?.id &&
      (r.unitId === 'dk-jf' || r.unitName.toLowerCase().includes('kadinkesp2kb'))
  );

  const umpegRows = dinkesRows.filter(
    (r) =>
      r.unitId === 'dk-sek-umpeg' ||
      r.unitName.toLowerCase().includes('umum dan kepegawaian')
  );
  const keuRows = dinkesRows.filter(
    (r) =>
      r.unitId === 'dk-sek-keu' ||
      r.unitName.toLowerCase().includes('keuangan')
  );
  const pepRows = dinkesRows.filter(
    (r) =>
      r.unitId === 'dk-sek-pep' ||
      r.unitName.toLowerCase().includes('perencanaan') ||
      r.unitName.toLowerCase().includes('sekretaris dinas')
  ).filter((r) => r.id !== sekRow?.id && r.id !== kadisRow?.id);

  const kasubagKeuRow = keuRows.find((r) => /kasubag|kepala sub bagian/i.test(r.jabatan));
  const kasubagUmpegRow = umpegRows.find((r) => /kasubag|kepala sub bagian/i.test(r.jabatan));

  const kesmasRows = dinkesRows.filter(
    (r) => r.unitId === 'dk-kesmas' || r.unitName.toLowerCase().includes('kesehatan masyarakat')
  );
  const p2pRows = dinkesRows.filter(
    (r) => r.unitId === 'dk-p2p' || r.unitName.toLowerCase().includes('p2p') || r.unitName.toLowerCase().includes('pencegahan')
  );
  const yankesSdkRows = dinkesRows.filter(
    (r) =>
      r.unitId === 'dk-yankes' ||
      r.unitId === 'dk-sdk' ||
      r.unitName.toLowerCase().includes('pelayanan kesehatan') ||
      r.unitName.toLowerCase().includes('sumber daya kesehatan')
  );
  const daldukRows = dinkesRows.filter((r) => {
    const u = r.unitName.toLowerCase();
    if (u.includes('dinas kesehatan pengendalian') || u.includes('dinkes p2kb') || u.includes('dinkesp2kb')) {
      return false;
    }
    return (
      r.unitId === 'dk-dalduk' ||
      u.includes('bidang pengendalian penduduk') ||
      u.includes('dalduk') ||
      u.includes('penyuluhan dan penggerakan')
    );
  });
  const kbRows = dinkesRows.filter((r) => {
    const u = r.unitName.toLowerCase();
    if (u.includes('dinas kesehatan pengendalian') || u.includes('dinkes p2kb') || u.includes('dinkesp2kb')) {
      return false;
    }
    return r.unitId === 'dk-kb' || u.includes('bidang kb') || u.includes('ketahanan') || u.includes('keluarga berencana');
  });

  const splitJfPelaksana = (rows: ComputedAbkRow[]) => ({
    fungsionalRows: rows.filter((r) => !isPelaksanaJabatan(r.jabatan)),
    pelaksanaRows: rows.filter((r) => isPelaksanaJabatan(r.jabatan)),
  });

  const makeBidang = (
    id: string,
    title: string,
    headTitle: string,
    unitName: string,
    rows: ComputedAbkRow[],
    accent: OrgGroupCard['accent']
  ): OrgGroupCard => {
    const headRow = rows.find((r) => /kepala\s+bidang/i.test(r.jabatan));
    const memberRows = rows.filter((r) => r.id !== headRow?.id);
    const { fungsionalRows, pelaksanaRows } = splitJfPelaksana(memberRows);
    return {
      id,
      title,
      headNode: makeNode(`${id}-head`, headTitle, 11, unitName, 'DINKES', headRow, 'Administrator'),
      rows: memberRows,
      fungsionalRows,
      pelaksanaRows,
      accent,
    };
  };

  const pepSplit = splitJfPelaksana(pepRows);
  const keuMembers = keuRows.filter((r) => r.id !== kasubagKeuRow?.id);
  const umpegMembers = umpegRows.filter((r) => r.id !== kasubagUmpegRow?.id);
  const labRows = filterRowsForPetaUnit(effectiveRows, 'UPTD_LABKESDA');
  const uptdLabkesda = buildUptdTree(effectiveRows, 'UPTD_LABKESDA');
  const dinkesRecap = computeKelasJabatanRecap(dinkesRows, {
    minKelas: 5,
    maxKelas: 14,
    hideEmptyKelas13: true,
  });
  const labkesdaRecap = computeKelasJabatanRecap(
    labRows.filter((r) => !/kepala\s+(uptd|sub\s*bagian|kasubag)/i.test(r.jabatan)),
    { minKelas: 5, maxKelas: 9 }
  );

  return {
    kepalaDinas,
    sekretaris,
    jfKadinkes: {
      id: 'grp-jf-kadis',
      title: 'Kelompok Jabatan Fungsional',
      subtitle: 'Di bawah Kepala Dinas',
      rows: jfKadisRows,
      fungsionalRows: jfKadisRows,
      pelaksanaRows: [],
      accent: 'teal',
    },
    sekretariatGroups: [
      {
        id: 'grp-sek-pep',
        title: 'Sekretariat',
        subtitle: 'Kelompok Jabatan Fungsional & Pelaksana',
        rows: pepRows,
        fungsionalRows: pepSplit.fungsionalRows,
        pelaksanaRows: pepSplit.pelaksanaRows,
        accent: 'slate',
      },
      {
        id: 'grp-sek-keu',
        title: 'Jabatan Pelaksana',
        headNode: makeNode(
          'node-kasubag-keu',
          'Kepala Sub Bagian Keuangan',
          9,
          DINKES_UNITS[2].name,
          'DINKES',
          kasubagKeuRow,
          'Pengawas'
        ),
        rows: keuMembers,
        fungsionalRows: [],
        pelaksanaRows: keuMembers,
        accent: 'slate',
      },
      {
        id: 'grp-sek-umpeg',
        title: 'Jabatan Pelaksana',
        headNode: makeNode(
          'node-kasubag-umpeg',
          'Kepala Sub Bagian Umum dan Kepegawaian',
          9,
          DINKES_UNITS[1].name,
          'DINKES',
          kasubagUmpegRow,
          'Pengawas'
        ),
        rows: umpegMembers,
        fungsionalRows: [],
        pelaksanaRows: umpegMembers,
        accent: 'slate',
      },
    ],
    bidangGroups: [
      makeBidang(
        'bid-kesmas',
        'Bidang Kesehatan Masyarakat',
        'Kepala Bidang Kesehatan Masyarakat',
        DINKES_UNITS[4].name,
        kesmasRows,
        'slate'
      ),
      makeBidang(
        'bid-p2p',
        'Bidang P2P',
        'Kepala Bidang Pencegahan dan Pengendalian Penyakit',
        DINKES_UNITS[5].name,
        p2pRows,
        'slate'
      ),
      makeBidang(
        'bid-yankes-sdk',
        'Bidang Yankes & SDK',
        'Kepala Bidang Pelayanan Kesehatan dan Sumber Daya Kesehatan',
        DINKES_UNITS[6].name,
        yankesSdkRows,
        'slate'
      ),
      makeBidang(
        'bid-dalduk',
        'Bidang Dalduk & Penyuluhan',
        'Kepala Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan',
        'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan',
        daldukRows,
        'slate'
      ),
      makeBidang(
        'bid-kb',
        'Bidang KB & Ketahanan',
        'Kepala Bidang Keluarga Berencana, Ketahanan dan Kesejahteraan',
        DINKES_UNITS[8].name,
        kbRows,
        'slate'
      ),
    ],
    uptdLabkesda,
    dinkesRecap,
    labkesdaRecap,
  };
}

export interface UptdTree {
  kepalaDinas: OrgNodeCard;
  kepalaUptd: OrgNodeCard;
  kasubagTu: OrgNodeCard;
  fungsionalMadyaGroup?: OrgGroupCard;
  fungsionalGroup: OrgGroupCard;
  pelaksanaGroup: OrgGroupCard;
}

function mergePuskesmasWithTemplate(
  unitRows: ComputedAbkRow[],
  unitId: string,
  unitName: string
): ComputedAbkRow[] {
  const merged = [...unitRows];
  const seen = new Set(unitRows.map((r) => normPuskesmasTitle(r.jabatan)));
  for (const spec of OFFICIAL_PUSKESMAS_ALL_TEMPLATE) {
    const norm = normPuskesmasTitle(spec.jabatan);
    if (seen.has(norm)) continue;
    const selisih = 0 - spec.defaultK;
    merged.push({
      id: `official-${unitId}-${spec.key}`,
      unitId,
      unitName,
      cluster: 'PUSKESMAS',
      jabatan: spec.jabatan,
      kelasJabatan: spec.kelasJabatan,
      standarAbk: spec.defaultK,
      kuotaKemenkes: 0,
      usulanFormasi: computeUsulanFormasi(selisih, 0),
      eksistingAktif: 0,
      jumlahTubel: 0,
      selisih,
      fillRate: spec.defaultK > 0 ? 0 : 100,
      akanPensiun1Tahun: 0,
      statusAbk: selisih < 0 ? 'Kurang' : 'Ideal',
      occupants: [],
      tubelOccupants: [],
    });
    seen.add(norm);
  }
  return merged;
}

export function buildUptdTree(
  allRows: ComputedAbkRow[],
  selection: PetaUnitSelection,
  options?: { includeOfficialBaseline?: boolean }
): UptdTree {
  const isLab = selection === 'UPTD_LABKESDA';
  const effectiveRows =
    options?.includeOfficialBaseline && isLab
      ? mergeLiveWithOfficialPetaRows(allRows, OFFICIAL_PETA_LABKESDA_ROWS)
      : allRows;
  const unitObj = isLab
    ? UNITS.find((u) => u.cluster === 'LABKESDA')
    : PUSKESMAS_UNITS.find((u) => u.name === selection || u.id === selection);
  const unitId = unitObj?.id || 'unit-pkm';
  const unitName = unitObj?.name || selection;
  const cluster: 'LABKESDA' | 'PUSKESMAS' = isLab ? 'LABKESDA' : 'PUSKESMAS';
  const rawRows = filterRowsForPetaUnit(effectiveRows, selection);
  const rows =
    !isLab && options?.includeOfficialBaseline
      ? mergePuskesmasWithTemplate(rawRows, unitId, unitName)
      : rawRows;

  const kadisRow = allRows.find(
    (r) => r.cluster === 'DINKES' && normalizeJabatan(r.jabatan).includes('kepala dinas')
  );
  const kepalaUptdRow = rows.find((r) =>
    /kepala\s+(uptd|puskesmas)/i.test(r.jabatan)
  );
  const kasubagRow = rows.find((r) =>
    /kepala\s+sub\s*bagian|kasubag|tata\s+usaha/i.test(r.jabatan)
  );

  const rest = rows.filter(
    (r) => r.id !== kepalaUptdRow?.id && r.id !== kasubagRow?.id
  );
  const pelaksanaRows = rest.filter((r) => isPelaksanaJabatan(r.jabatan));
  const jfAllRows = rest.filter((r) => !isPelaksanaJabatan(r.jabatan));
  const fungsionalMadyaRows = isLab
    ? []
    : jfAllRows.filter((r) => isPuskesmasJfMadyaJabatan(r.jabatan));
  const fungsionalUtamaRows = isLab
    ? jfAllRows
    : jfAllRows.filter((r) => !isPuskesmasJfMadyaJabatan(r.jabatan));

  return {
    kepalaDinas: makeNode(
      'uptd-kadis',
      isLab ? 'Kepala Dinas Kesehatan, P2KB' : 'Kepala Dinas Kesehatan',
      14,
      'Dinas Kesehatan',
      'DINKES',
      kadisRow,
      isLab ? 'JPT Pratama' : 'IV/c - S1'
    ),
    kepalaUptd: makeNode(
      `uptd-head-${unitObj?.id || 'unit'}`,
      isLab ? 'Kepala UPTD Labkesda' : `Kepala ${unitName}`,
      9,
      unitName,
      cluster,
      kepalaUptdRow,
      isLab ? 'Pengawas / Kepala UPTD' : 'III/b - D3/S1'
    ),
    kasubagTu: makeNode(
      `uptd-tu-${unitObj?.id || 'unit'}`,
      'Kepala Sub Bagian Tata Usaha',
      8,
      unitName,
      cluster,
      kasubagRow,
      isLab ? 'Pengawas' : 'IV/b - D3'
    ),
    ...(!isLab
      ? {
          fungsionalMadyaGroup: {
            id: `uptd-jfm-${unitObj?.id || 'unit'}`,
            title: 'Kelompok Jabatan Fungsional Ahli Madya',
            subtitle: `${fungsionalMadyaRows.length} jenis jabatan`,
            rows: fungsionalMadyaRows,
            accent: 'sky' as const,
          },
        }
      : {}),
    fungsionalGroup: {
      id: `uptd-jf-${unitObj?.id || 'unit'}`,
      title: isLab ? 'Kelompok Jabatan Fungsional' : 'Kelompok Jabatan Fungsional Utama',
      subtitle: `${fungsionalUtamaRows.length} jenis jabatan`,
      rows: fungsionalUtamaRows,
      accent: 'teal',
    },
    pelaksanaGroup: {
      id: `uptd-jp-${unitObj?.id || 'unit'}`,
      title: 'Jabatan Pelaksana',
      subtitle: `${pelaksanaRows.length} jenis jabatan`,
      rows: pelaksanaRows,
      accent: 'amber',
    },
  };
}

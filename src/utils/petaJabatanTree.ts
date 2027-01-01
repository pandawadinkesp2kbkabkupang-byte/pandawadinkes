import { Employee } from '../types';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from '../data/units';
import { ComputedAbkRow, normalizeJabatan } from './calculations';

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
  const j = normalizeJabatan(jabatan);
  if (isStructuralJabatan(jabatan)) return false;
  return (
    /(pengadministrasi|pengolah\s+data|operator|penelaah|penata\s+layanan|pengelola\s+layanan|pramu|pengemudi|sopir|petugas\s+keamanan|penjaga|bendahara|verifikator|analis\s+(keuangan|data|program|perencanaan|kepegawaian)|penyusun|pelaksana|administrasi\s+umum)/.test(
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
export function computeKelasJabatanRecap(rows: ComputedAbkRow[]): KelasJabatanRecap {
  const byKelas = new Map<number, { b: number; k: number; s: number }>();
  for (let kl = 14; kl >= 5; kl--) {
    byKelas.set(kl, { b: 0, k: 0, s: 0 });
  }

  let totalB = 0;
  let totalK = 0;
  let totalS = 0;
  let otherCount = 0;

  for (const row of rows) {
    const kl = Math.max(1, Math.min(20, Math.round(Number(row.kelasJabatan) || 7)));
    const bucketKl = kl >= 5 && kl <= 14 ? kl : kl > 14 ? 14 : 5;
    if (kl < 5 || kl > 14) otherCount++;
    const cur = byKelas.get(bucketKl)!;
    cur.b += row.eksistingAktif;
    cur.k += row.standarAbk;
    cur.s += row.selisih;
    totalB += row.eksistingAktif;
    totalK += row.standarAbk;
    totalS += row.selisih;
  }

  const recapRows: KelasJabatanRecapRow[] = [];
  for (let kl = 14; kl >= 5; kl--) {
    const cur = byKelas.get(kl)!;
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
}

export function buildDinkesIndukTree(allRows: ComputedAbkRow[]): DinkesIndukTree {
  const dinkesRows = filterRowsForPetaUnit(allRows, 'DINKES_INDUK');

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
  const daldukRows = dinkesRows.filter(
    (r) =>
      r.unitName.toLowerCase().includes('pengendalian penduduk') ||
      r.unitName.toLowerCase().includes('dalduk') ||
      r.unitName.toLowerCase().includes('penyuluhan')
  );
  const kbRows = dinkesRows.filter(
    (r) =>
      (r.unitId === 'dk-kb' || r.unitName.toLowerCase().includes('bidang kb') || r.unitName.toLowerCase().includes('ketahanan')) &&
      !r.unitName.toLowerCase().includes('dinas kesehatan pengendalian')
  );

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
    return {
      id,
      title,
      headNode: makeNode(`${id}-head`, headTitle, 11, unitName, 'DINKES', headRow, 'Administrator'),
      rows: memberRows,
      accent,
    };
  };

  return {
    kepalaDinas,
    sekretaris,
    jfKadinkes: {
      id: 'grp-jf-kadis',
      title: 'Kelompok Jabatan Fungsional',
      subtitle: 'Di bawah Kepala Dinas',
      rows: jfKadisRows,
      accent: 'teal',
    },
    sekretariatGroups: [
      {
        id: 'grp-sek-pep',
        title: 'JFT & Pelaksana Sekretariat',
        subtitle: 'Perencanaan, Evaluasi & Pelaporan',
        rows: pepRows,
        accent: 'sky',
      },
      {
        id: 'grp-sek-keu',
        title: 'Sub Bagian Keuangan',
        headNode: makeNode(
          'node-kasubag-keu',
          'Kasubag Keuangan',
          9,
          DINKES_UNITS[2].name,
          'DINKES',
          kasubagKeuRow,
          'Pengawas'
        ),
        rows: keuRows.filter((r) => r.id !== kasubagKeuRow?.id),
        accent: 'amber',
      },
      {
        id: 'grp-sek-umpeg',
        title: 'Sub Bagian Umum & Kepegawaian',
        headNode: makeNode(
          'node-kasubag-umpeg',
          'Kasubag Umum & Kepegawaian',
          9,
          DINKES_UNITS[1].name,
          'DINKES',
          kasubagUmpegRow,
          'Pengawas'
        ),
        rows: umpegRows.filter((r) => r.id !== kasubagUmpegRow?.id),
        accent: 'teal',
      },
    ],
    bidangGroups: [
      makeBidang(
        'bid-kesmas',
        'Bidang Kesmas',
        'Kepala Bidang Kesehatan Masyarakat',
        DINKES_UNITS[4].name,
        kesmasRows,
        'teal'
      ),
      makeBidang(
        'bid-p2p',
        'Bidang P2P',
        'Kepala Bidang P2P',
        DINKES_UNITS[5].name,
        p2pRows,
        'sky'
      ),
      makeBidang(
        'bid-yankes-sdk',
        'Bidang Yankes & SDK',
        'Kepala Bidang Yankes & SDK',
        DINKES_UNITS[6].name,
        yankesSdkRows,
        'amber'
      ),
      makeBidang(
        'bid-dalduk',
        'Bidang Dalduk & Penyuluhan',
        'Kepala Bidang Dalduk & Penyuluhan',
        'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan',
        daldukRows,
        'slate'
      ),
      makeBidang(
        'bid-kb',
        'Bidang KB & Ketahanan',
        'Kepala Bidang KB & Ketahanan',
        DINKES_UNITS[8].name,
        kbRows,
        'teal'
      ),
    ],
  };
}

export interface UptdTree {
  kepalaDinas: OrgNodeCard;
  kepalaUptd: OrgNodeCard;
  kasubagTu: OrgNodeCard;
  fungsionalGroup: OrgGroupCard;
  pelaksanaGroup: OrgGroupCard;
}

export function buildUptdTree(
  allRows: ComputedAbkRow[],
  selection: PetaUnitSelection
): UptdTree {
  const isLab = selection === 'UPTD_LABKESDA';
  const unitObj = isLab
    ? UNITS.find((u) => u.cluster === 'LABKESDA')
    : PUSKESMAS_UNITS.find((u) => u.name === selection || u.id === selection);
  const unitName = unitObj?.name || selection;
  const cluster: 'LABKESDA' | 'PUSKESMAS' = isLab ? 'LABKESDA' : 'PUSKESMAS';
  const rows = filterRowsForPetaUnit(allRows, selection);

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
  const fungsionalRows = rest.filter((r) => !isPelaksanaJabatan(r.jabatan));

  return {
    kepalaDinas: makeNode(
      'uptd-kadis',
      'Kepala Dinas Kesehatan, P2KB',
      14,
      'Dinas Kesehatan',
      'DINKES',
      kadisRow,
      'JPT Pratama'
    ),
    kepalaUptd: makeNode(
      `uptd-head-${unitObj?.id || 'unit'}`,
      isLab ? 'Kepala UPTD Labkesda' : `Kepala ${unitName}`,
      9,
      unitName,
      cluster,
      kepalaUptdRow,
      'Pengawas / Kepala UPTD'
    ),
    kasubagTu: makeNode(
      `uptd-tu-${unitObj?.id || 'unit'}`,
      'Kepala Sub Bagian Tata Usaha',
      8,
      unitName,
      cluster,
      kasubagRow,
      'Pengawas'
    ),
    fungsionalGroup: {
      id: `uptd-jf-${unitObj?.id || 'unit'}`,
      title: 'Kelompok Jabatan Fungsional',
      subtitle: `${fungsionalRows.length} jenis jabatan`,
      rows: fungsionalRows,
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

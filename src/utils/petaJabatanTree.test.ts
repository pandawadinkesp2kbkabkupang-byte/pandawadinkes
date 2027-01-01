import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  computePreviewReconciliation,
  parseAnjabWorksheet,
} from './anjabParser';
import {
  buildDinkesIndukTree,
  buildUptdTree,
  computeKelasJabatanRecap,
} from './petaJabatanTree';
import { AbkPosition, Employee } from '../types';
import { computeAbkRows } from './calculations';
import {
  ALL_OFFICIAL_PETA_ROWS,
  ensureOfficialPetaPositions,
} from '../data/petaJabatanResmi';
import {
  OFFICIAL_PUSKESMAS_ALL_TEMPLATE,
  OFFICIAL_PUSKESMAS_FORMASI_71,
  OFFICIAL_PUSKESMAS_JF_MADYA,
  OFFICIAL_PUSKESMAS_JF_UTAMA,
  OFFICIAL_PUSKESMAS_PELAKSANA,
} from '../data/petaJabatanPuskesmas';
import { PUSKESMAS_UNITS } from '../data/units';

function makeWorkbookSheet(rows: (string | number | null)[][]): XLSX.WorkSheet {
  return XLSX.utils.aoa_to_sheet(rows);
}

test('parseAnjabWorksheet adaptively parses 2-3 column Puskesmas Peta Jabatan layout with blank B/S', () => {
  const ws = makeWorkbookSheet([
    ['LAMPIRAN II KEPUTUSAN BUPATI KUPANG'],
    ['PETA JABATAN UPTD PUSKESMAS FATUMONAS'],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    ['Dokter Ahli Pertama', 9, '', 2, ''],
    ['Perawat Terampil', 6, '', 5, ''],
    ['Bidan Terampil', 6, '', 6, ''],
    ['JUMLAH', '', '', 13, ''],
  ]);
  const items = parseAnjabWorksheet(ws, 'Peta_Fatumonas.xlsx', 'Fatumonas', null, '');
  assert.ok(items.length >= 3, `expected >= 3 items, got ${items.length}`);
  const dokter = items.find((i) => i.namaJabatan.includes('Dokter Ahli Pertama'));
  assert.ok(dokter, 'should detect Dokter Ahli Pertama');
  assert.equal(dokter.mode, 'peta_jabatan');
  assert.equal(dokter.kelasJabatan, 9);
  assert.equal(dokter.pembulatanAbk, 2);
  assert.equal(dokter.unitName, 'Puskesmas Fatumonas');
});

test('parseAnjabWorksheet adaptively parses wide multi-column Dinkes Induk Peta Jabatan layout', () => {
  const ws = makeWorkbookSheet([
    ['LAMPIRAN II KEPUTUSAN BUPATI KUPANG'],
    ['PETA JABATAN DINAS KESEHATAN, P2KB KABUPATEN KUPANG'],
    [''],
    ['BIDANG KESEHATAN MASYARAKAT', '', '', '', '', '', 'BIDANG PENCEGAHAN DAN PENGENDALIAN PENYAKIT', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S', '', 'NAMA JABATAN', 'KL', 'B', 'K'],
    ['Nutrisionis Ahli Muda', 9, '', 2, '', '', 'Epidemiolog Kesehatan Ahli Muda', 9, '', 3],
    ['Tenaga Promosi Kesehatan Ahli Pertama', 8, '', 4, '', '', 'Entomolog Kesehatan Ahli Pertama', 8, '', 1],
  ]);
  const items = parseAnjabWorksheet(ws, 'Peta_Dinkes_Induk.xlsx', 'Induk', null, '');
  assert.ok(items.length >= 4, `expected >= 4 items, got ${items.length}`);
  const nutri = items.find((i) => i.namaJabatan.includes('Nutrisionis Ahli Muda'));
  const epi = items.find((i) => i.namaJabatan.includes('Epidemiolog Kesehatan Ahli Muda'));
  assert.ok(nutri, 'should parse left block');
  assert.equal(nutri.kelasJabatan, 9);
  assert.equal(nutri.pembulatanAbk, 2);
  assert.ok(epi, 'should parse right block');
  assert.equal(epi.kelasJabatan, 9);
  assert.equal(epi.pembulatanAbk, 3);
});

test('computePreviewReconciliation reports oldKelas, oldAbk, and berubah status', () => {
  const existing: AbkPosition[] = [
    {
      id: 'abk-1',
      unitId: 'pkm-fatumonas',
      unitName: 'Puskesmas Fatumonas',
      cluster: 'PUSKESMAS',
      jabatan: 'Dokter Ahli Pertama',
      kelasJabatan: 9,
      standarAbk: 2,
      kuotaKemenkes: 0,
      usulanFormasi: 2,
    },
  ];
  const employees: Employee[] = [];
  const rec = computePreviewReconciliation(
    {
      previewId: 'p1',
      sourceFileName: 'Peta.xlsx',
      sheetName: 'Sheet1',
      mode: 'peta_jabatan',
      namaJabatan: 'Dokter Ahli Pertama',
      unitName: 'Puskesmas Fatumonas',
      kelasJabatan: 10,
      totalDesimal: 3,
      pembulatanAbk: 3,
      kuotaKemenkes: 0,
      timeUnit: 'PETA_JABATAN',
      taskCount: 0,
      status: 'valid',
      warnings: [],
      include: true,
    },
    employees,
    existing,
    '2026-12-29'
  );
  assert.equal(rec.isUpdate, true);
  assert.equal(rec.oldKelas, 9);
  assert.equal(rec.oldAbk, 2);
  assert.equal(rec.changeStatus, 'berubah');
});

test('computeKelasJabatanRecap and tree builders dynamically reflect updated KL and ABK', () => {
  const positions: AbkPosition[] = [
    {
      id: 'abk-kadis',
      unitId: 'dk-sek-umpeg',
      unitName: 'Dinas Kesehatan',
      cluster: 'DINKES',
      jabatan: 'Kepala Dinas Kesehatan',
      kelasJabatan: 14,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    },
    {
      id: 'abk-pkm-dok',
      unitId: 'pkm-fatumonas',
      unitName: 'Puskesmas Fatumonas',
      cluster: 'PUSKESMAS',
      jabatan: 'Dokter Ahli Pertama',
      kelasJabatan: 10,
      standarAbk: 3,
      kuotaKemenkes: 0,
      usulanFormasi: 3,
    },
  ];
  const rows = computeAbkRows(positions, [], '2026-12-29');
  const recap = computeKelasJabatanRecap(rows);
  const kl14 = recap.rows.find((r) => r.kelas === 14);
  const kl10 = recap.rows.find((r) => r.kelas === 10);
  assert.equal(kl14?.k, 1);
  assert.equal(kl10?.k, 3);
  assert.equal(recap.totalK, 4);

  const dinkes = buildDinkesIndukTree(rows);
  assert.equal(dinkes.kepalaDinas.kelasJabatan, 14);
  assert.ok(dinkes.uptdLabkesda, 'should embed UPTD Labkesda in Dinkes Induk tree');
  assert.equal(dinkes.labkesdaRecap.rows[0].kelas, 9);
  assert.equal(dinkes.labkesdaRecap.rows[dinkes.labkesdaRecap.rows.length - 1].kelas, 5);

  const hidden13 = computeKelasJabatanRecap(rows, { hideEmptyKelas13: true });
  assert.equal(hidden13.rows.some((r) => r.kelas === 13), false);

  const uptd = buildUptdTree(rows, 'Puskesmas Fatumonas');
  assert.equal(uptd.fungsionalGroup.rows.length, 1);
  assert.equal(uptd.fungsionalGroup.rows[0].kelasJabatan, 10);
});

test('daldukRows excludes dk-p2kb parent rows and splits Bidang JF vs Pelaksana', () => {
  const positions: AbkPosition[] = [
    {
      id: 'abk-p2kb',
      unitId: 'dk-p2kb',
      unitName: 'Dinas Kesehatan Pengendalian Penduduk dan Keluarga Berencana',
      cluster: 'DINKES',
      jabatan: 'Kepala Dinas Kesehatan',
      kelasJabatan: 14,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    },
    {
      id: 'abk-kesmas-jf',
      unitId: 'dk-kesmas',
      unitName: 'Bidang Kesehatan Masyarakat',
      cluster: 'DINKES',
      jabatan: 'Nutrisionis Ahli Pertama',
      kelasJabatan: 8,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 1,
    },
    {
      id: 'abk-kesmas-jp',
      unitId: 'dk-kesmas',
      unitName: 'Bidang Kesehatan Masyarakat',
      cluster: 'DINKES',
      jabatan: 'Operator Layanan Operasional',
      kelasJabatan: 5,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 1,
    },
    {
      id: 'abk-dalduk-jf',
      unitId: 'dk-dalduk',
      unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan',
      cluster: 'DINKES',
      jabatan: 'Statistisi Ahli Pertama',
      kelasJabatan: 8,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 1,
    },
  ];
  const rows = computeAbkRows(positions, [], '2026-12-29');
  const dinkes = buildDinkesIndukTree(rows);
  const kesmas = dinkes.bidangGroups.find((g) => g.id === 'bid-kesmas');
  const dalduk = dinkes.bidangGroups.find((g) => g.id === 'bid-dalduk');
  assert.ok(kesmas && dalduk);
  assert.equal(kesmas.fungsionalRows?.length, 1);
  assert.equal(kesmas.pelaksanaRows?.length, 1);
  assert.equal(dalduk.fungsionalRows?.length, 1);
  assert.equal(dalduk.fungsionalRows?.[0].jabatan, 'Statistisi Ahli Pertama');
});

test('parseAnjabWorksheet inherits parent Bidang unit for stacked Jabatan Pelaksana tables', () => {
  const ws = makeWorkbookSheet([
    ['PETA JABATAN DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA'],
    [''],
    ['KEPALA BIDANG KESEHATAN MASYARAKAT', 11],
    ['Kelompok Jabatan Fungsional', '', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    ['Nutrisionis Ahli Pertama', 8, 1, 1, 0],
    [''],
    ['Jabatan Pelaksana', '', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    ['Penata Layanan Operasional', 7, 1, 2, -1],
  ]);
  const items = parseAnjabWorksheet(ws, 'Peta_Dinkes.xlsx', 'Induk', null, '');
  const op = items.find((i) => i.namaJabatan.includes('Penata Layanan Operasional'));
  assert.ok(op, 'should detect stacked Jabatan Pelaksana row');
  assert.equal(op.unitName, 'Bidang Kesehatan Masyarakat');
  assert.equal(op.kelasJabatan, 7);
  assert.equal(op.pembulatanAbk, 2);
});

test('buildDinkesIndukTree includeOfficialBaseline renders all photo formations with valid KL and live overrides win', () => {
  const liveOverride: AbkPosition[] = [
    {
      id: 'live-kadis',
      unitId: 'dk-induk',
      unitName: 'Dinas Kesehatan',
      cluster: 'DINKES',
      jabatan: 'Kepala Dinas Kesehatan',
      kelasJabatan: 15,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    },
  ];
  const liveRows = computeAbkRows(liveOverride, [], '2026-12-29');
  const tree = buildDinkesIndukTree(liveRows, { includeOfficialBaseline: true });

  // Live override takes priority over static baseline
  assert.equal(tree.kepalaDinas.kelasJabatan, 15);
  assert.equal(tree.sekretaris.kelasJabatan, 12);
  assert.equal(tree.jfKadinkes.rows.length, 10);

  const sekPep = tree.sekretariatGroups[0];
  const sekKeu = tree.sekretariatGroups[1];
  const sekUmpeg = tree.sekretariatGroups[2];
  assert.equal(sekPep.fungsionalRows?.length, 9);
  assert.equal(sekPep.pelaksanaRows?.length, 4);
  assert.equal(sekKeu.pelaksanaRows?.length, 4);
  assert.equal(sekUmpeg.pelaksanaRows?.length, 5);

  const counts = tree.bidangGroups.map((b) => [
    b.headNode?.kelasJabatan,
    b.fungsionalRows?.length,
    b.pelaksanaRows?.length,
  ]);
  assert.deepEqual(counts, [
    [11, 7, 3],
    [11, 13, 4],
    [11, 11, 4],
    [11, 4, 3],
    [11, 4, 5],
  ]);

  assert.equal(tree.uptdLabkesda.kepalaUptd.kelasJabatan, 9);
  assert.equal(tree.uptdLabkesda.kasubagTu.kelasJabatan, 8);
  assert.equal(tree.uptdLabkesda.fungsionalGroup.rows.length, 17);
  assert.equal(tree.uptdLabkesda.pelaksanaGroup.rows.length, 2);
  assert.equal(tree.labkesdaRecap.totalB, 8);
  assert.equal(tree.labkesdaRecap.totalK, 23);
  assert.equal(tree.labkesdaRecap.totalS, -15);
});

test('ensureOfficialPetaPositions corrects legacy seed KLs, preserves user edits and Puskesmas rows, and is idempotent', () => {
  const legacy: AbkPosition[] = [
    {
      id: 'abk-dk-0',
      unitId: 'dk-induk',
      unitName: 'Dinas Kesehatan',
      cluster: 'DINKES',
      jabatan: 'Kepala Dinas',
      kelasJabatan: 12,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    },
    {
      id: 'abk-lab-0',
      unitId: 'uptd-labkesda',
      unitName: 'UPTD Labkesda',
      cluster: 'LABKESDA',
      jabatan: 'Kepala UPTD Labkesda',
      kelasJabatan: 10,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    },
    {
      id: 'abk-dk-7',
      unitId: 'dk-sek-pep',
      unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)',
      cluster: 'DINKES',
      jabatan: 'JF Perencana Ahli Muda',
      kelasJabatan: 9,
      standarAbk: 2,
      kuotaKemenkes: 0,
      usulanFormasi: 2,
    },
    {
      id: 'abk-pkm-custom',
      unitId: 'pkm-fatumonas',
      unitName: 'Puskesmas Fatumonas',
      cluster: 'PUSKESMAS',
      jabatan: 'Dokter Ahli Pertama',
      kelasJabatan: 9,
      standarAbk: 3,
      kuotaKemenkes: 0,
      usulanFormasi: 3,
    },
    {
      id: 'custom-user-edit',
      unitId: 'dk-kesmas',
      unitName: 'Bidang Kesehatan Masyarakat',
      cluster: 'DINKES',
      jabatan: 'JF Nutrisionis Ahli Pertama',
      kelasJabatan: 10,
      standarAbk: 5,
      kuotaKemenkes: 0,
      usulanFormasi: 5,
    },
  ];

  const migrated = ensureOfficialPetaPositions(legacy);

  const kadis = migrated.find((p) => p.id === 'abk-dk-0');
  const lab = migrated.find((p) => p.id === 'abk-lab-0');
  const perencana = migrated.find((p) => p.id === 'abk-dk-7');
  const pkm = migrated.find((p) => p.id === 'abk-pkm-custom');
  const customEdit = migrated.find((p) => p.id === 'custom-user-edit');

  assert.equal(kadis?.jabatan, 'Kepala Dinas Kesehatan');
  assert.equal(kadis?.kelasJabatan, 14);
  assert.equal(lab?.kelasJabatan, 9);
  assert.equal(perencana?.kelasJabatan, 10);
  assert.deepEqual(pkm, legacy[3]);
  assert.deepEqual(customEdit, legacy[4]);

  // All official rows should now be present in some form (either existing or appended)
  assert.ok(migrated.length >= ALL_OFFICIAL_PETA_ROWS.length);

  // Idempotent on second run
  const migratedAgain = ensureOfficialPetaPositions(migrated);
  assert.equal(migratedAgain.length, migrated.length);
});

test('Official Puskesmas template contains exact 11 Ahli Madya + 7 Pelaksana + 53 JF Utama = 71 formations (+ 2 structural) across all 26 Puskesmas', () => {
  assert.equal(OFFICIAL_PUSKESMAS_JF_MADYA.length, 11);
  assert.equal(OFFICIAL_PUSKESMAS_PELAKSANA.length, 7);
  assert.equal(OFFICIAL_PUSKESMAS_JF_UTAMA.length, 53);
  assert.equal(OFFICIAL_PUSKESMAS_FORMASI_71.length, 71);
  assert.equal(OFFICIAL_PUSKESMAS_ALL_TEMPLATE.length, 73);

  // Verify Operator Layanan Operasional (KL 5) & Operator Layanan Kesehatan (KL 5) both present
  assert.ok(
    OFFICIAL_PUSKESMAS_PELAKSANA.some(
      (p) => p.jabatan === 'Operator Layanan Operasional' && p.kelasJabatan === 5
    )
  );
  assert.ok(
    OFFICIAL_PUSKESMAS_PELAKSANA.some(
      (p) => p.jabatan === 'Operator Layanan Kesehatan' && p.kelasJabatan === 5
    )
  );
  // Verify Terapis Gigi Ahli Pertama & Muda KL 8 are not missed
  assert.ok(
    OFFICIAL_PUSKESMAS_JF_UTAMA.some(
      (p) => p.jabatan === 'JF Terapis Gigi Ahli Pertama' && p.kelasJabatan === 8
    )
  );
  assert.ok(
    OFFICIAL_PUSKESMAS_JF_UTAMA.some(
      (p) => p.jabatan === 'JF Terapis Gigi Ahli Muda' && p.kelasJabatan === 8
    )
  );

  // Run migration on empty array -> must populate all 26 Puskesmas cleanly
  const allPositions = ensureOfficialPetaPositions([]);
  for (const pkm of PUSKESMAS_UNITS) {
    const unitRows = allPositions.filter((p) => p.unitId === pkm.id);
    assert.equal(unitRows.length, 73, `${pkm.name} should have 73 rows (2 structural + 71 formations)`);
  }

  // Verify buildUptdTree splits Ahli Madya (11), JF Utama (53), Pelaksana (6) & leadership KL
  const samplePkm = PUSKESMAS_UNITS[0];
  const sampleEmp: Employee = {
    id: 'emp-test-pkm-1',
    no: 1,
    nama: 'dr. Tes Puskesmas',
    tanggalLahir: '1990-01-01',
    jenisKelamin: 'L',
    nip: '199001012020011001',
    pangkat: 'Penata Muda Tk. I',
    golRuang: 'III/b',
    jabatan: 'JF Dokter Ahli Pertama',
    pendidikan: 'S1 Profesi',
    jurusan: 'Kedokteran',
    tmtCpns: '2020-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: samplePkm.name,
    keterangan: '',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2024-01-01',
    tmtPangkatTerakhir: '2020-01-01',
    strBerlakuSampai: '2029-01-01',
    kontrakBerakhir: '',
    gajiPokok: 3200000,
    telepon: '081234567890',
  };
  const computed = computeAbkRows(allPositions, [sampleEmp], '2026-12-31');
  const tree = buildUptdTree(computed, samplePkm.name, { includeOfficialBaseline: true });

  assert.equal(tree.kepalaDinas.kelasJabatan, 14);
  assert.equal(tree.kepalaDinas.subtitle, 'IV/c - S1');
  assert.equal(tree.kepalaUptd.kelasJabatan, 9);
  assert.equal(tree.kepalaUptd.subtitle, 'III/b - D3/S1');
  assert.equal(tree.kasubagTu.kelasJabatan, 8);
  assert.equal(tree.kasubagTu.subtitle, 'IV/b - D3');

  assert.equal(tree.fungsionalMadyaGroup?.rows.length, 11);
  assert.equal(tree.fungsionalGroup.rows.length, 53);
  assert.equal(tree.pelaksanaGroup.rows.length, 7);
  assert.ok(
    tree.pelaksanaGroup.rows.some((r) => r.jabatan === 'Penata Kelola Layanan Kesehatan'),
    'Penata Kelola Layanan Kesehatan must be grouped under Jabatan Pelaksana'
  );
  assert.ok(
    tree.pelaksanaGroup.rows.some((r) => r.jabatan === 'Operator Layanan Operasional'),
    'Operator Layanan Operasional must be grouped under Jabatan Pelaksana'
  );

  // Dynamic B calculation for matched employee
  const dokterPertama = tree.fungsionalGroup.rows.find((r) => r.jabatan === 'JF Dokter Ahli Pertama');
  assert.equal(dokterPertama?.eksistingAktif, 1);
  assert.equal(dokterPertama?.selisih, 1);

  // Conditional Kelas 10-12 recap (only KL 9-5 shown when K=0 & B=0 for KL 10-12)
  const pkmRows = [
    tree.kepalaUptd.row!,
    tree.kasubagTu.row!,
    ...tree.fungsionalMadyaGroup!.rows,
    ...tree.fungsionalGroup.rows,
    ...tree.pelaksanaGroup.rows,
  ];
  const recapNoHigh = computeKelasJabatanRecap(pkmRows, {
    minKelas: 5,
    maxKelas: 12,
    hideEmptyAboveKelas: 9,
  });
  assert.deepEqual(
    recapNoHigh.rows.map((r) => r.kelas),
    [9, 8, 7, 6, 5]
  );

  // When KL 10 has K > 0, Kelas 10 appears automatically
  const boosted = pkmRows.map((r) =>
    r.jabatan === 'JF Dokter Ahli Muda' ? { ...r, standarAbk: 2, selisih: -2 } : r
  );
  const recapWithKl10 = computeKelasJabatanRecap(boosted, {
    minKelas: 5,
    maxKelas: 12,
    hideEmptyAboveKelas: 9,
  });
  assert.deepEqual(
    recapWithKl10.rows.map((r) => r.kelas),
    [10, 9, 8, 7, 6, 5]
  );
  assert.equal(recapWithKl10.totalB, 1);
  assert.equal(recapWithKl10.totalK, 4); // 1 Kadis? No: Kepala UPTD (1) + Kasubag TU (1) + Dokter Muda (2) = 4
  assert.equal(recapWithKl10.totalS, -3);
});

test('parseAnjabWorksheet prioritizes Model 2 (with S column) over Model 1 (3-column) on stacked duplicates in either order', () => {
  // Case A: Model 1 block first (K=5), Model 2 final block second (KL=9, K=3, S=-2)
  const wsModel1First = makeWorkbookSheet([
    ['LAMPIRAN II KEPUTUSAN BUPATI KUPANG'],
    ['PETA JABATAN UPTD PUSKESMAS FATUMONAS'],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K'],
    ['Dokter Ahli Pertama', 8, 1, 5],
    ['Perawat Terampil', 6, 2, 4],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    ['Dokter Ahli Pertama', 9, 1, 3, -2],
  ]);
  const parsedA = parseAnjabWorksheet(wsModel1First, 'Peta_Dual_A.xlsx', 'Sheet1', null, '');
  const dokA = parsedA.find((i) => i.namaJabatan.includes('Dokter Ahli Pertama'));
  const prwA = parsedA.find((i) => i.namaJabatan.includes('Perawat Terampil'));
  assert.ok(dokA && prwA);
  assert.equal(dokA.petaModel, 'model_2');
  assert.equal(dokA.kelasJabatan, 9);
  assert.equal(dokA.pembulatanAbk, 3);
  assert.equal(prwA.petaModel, 'model_1');
  assert.equal(prwA.pembulatanAbk, 4);

  // Case B: Model 2 block first (KL=9, K=3, S=-2), Model 1 older block second (KL=8, K=7)
  const wsModel2First = makeWorkbookSheet([
    ['LAMPIRAN II KEPUTUSAN BUPATI KUPANG'],
    ['PETA JABATAN UPTD PUSKESMAS FATUMONAS'],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    ['Dokter Ahli Pertama', 9, 1, 3, -2],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K'],
    ['Dokter Ahli Pertama', 8, 1, 7],
  ]);
  const parsedB = parseAnjabWorksheet(wsModel2First, 'Peta_Dual_B.xlsx', 'Sheet1', null, '');
  const dokB = parsedB.find((i) => i.namaJabatan.includes('Dokter Ahli Pertama'));
  assert.ok(dokB);
  assert.equal(dokB.petaModel, 'model_2');
  assert.equal(dokB.kelasJabatan, 9);
  assert.equal(dokB.pembulatanAbk, 3);
});

test('parseAnjabWorksheet detects standalone Model 1 (3-column KL|B|K) format accurately', () => {
  const ws = makeWorkbookSheet([
    ['PETA JABATAN UPTD LABKESDA KABUPATEN KUPANG'],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', ''],
    ['NAMA JABATAN', 'KL', 'B', 'K'],
    ['Pranata Laboratorium Kesehatan Ahli Pertama', 8, 2, 4],
  ]);
  const parsed = parseAnjabWorksheet(ws, 'Peta_Lab_M1.xlsx', 'Sheet1', null, '');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].petaModel, 'model_1');
  assert.equal(parsed[0].kelasJabatan, 8);
  assert.equal(parsed[0].pembulatanAbk, 4);
  assert.equal(parsed[0].unitName, 'UPTD Labkesda Kabupaten Kupang');
});

test('parseAnjabWorksheet parses tables with NO sequence column (3-55) in both Model 1 and Model 2', () => {
  const ws = makeWorkbookSheet([
    ['LAMPIRAN II KEPUTUSAN BUPATI KUPANG'],
    ['PETA JABATAN UPTD PUSKESMAS OESAO'],
    [''],
    ['KELOMPOK JABATAN FUNGSIONAL', '', '', '', '', ''],
    ['NO', 'NAMA JABATAN', 'KL', 'B', 'K', 'S'],
    [3, 'JF Dokter Ahli Pertama', 9, 1, 2, -1],
    [39, 'JF Terapis Gigi Ahli Pertama', 8, 0, 1, -1],
    [40, 'JF Terapis Gigi Ahli Muda', 8, 0, 1, -1],
    [55, 'JF Teknisi Elektromedis Ahli Muda', 8, 0, 1, -1],
  ]);
  const parsed = parseAnjabWorksheet(ws, 'Peta_Oesao_NO.xlsx', 'Sheet1', null, '');
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].unitName, 'Puskesmas Oesao');
  assert.equal(parsed[0].petaModel, 'model_2');
  assert.equal(parsed[1].namaJabatan, 'JF Terapis Gigi Ahli Pertama');
  assert.equal(parsed[1].kelasJabatan, 8);
  assert.equal(parsed[3].namaJabatan, 'JF Teknisi Elektromedis Ahli Muda');
  assert.equal(parsed[3].pembulatanAbk, 1);
});



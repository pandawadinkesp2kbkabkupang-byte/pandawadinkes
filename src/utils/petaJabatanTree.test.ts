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

  const uptd = buildUptdTree(rows, 'Puskesmas Fatumonas');
  assert.equal(uptd.fungsionalGroup.rows.length, 1);
  assert.equal(uptd.fungsionalGroup.rows[0].kelasJabatan, 10);
});

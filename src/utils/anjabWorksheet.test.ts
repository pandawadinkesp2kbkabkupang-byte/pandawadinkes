import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { AbkPosition, AnjabTaskRow } from '../types';
import {
  WKE_JAM,
  WKE_MENIT,
  buildAnjab17ButirWorkbook,
  buildDefaultWorksheet,
  computeTaskPegawaiNeeded,
  computeWorksheetTotals,
  convertWorksheetTimeUnit,
} from './anjabWorksheet';
import {
  DATABASE_ANJAB_ASLI_ENTRIES,
  OFFICIAL_ANJAB_JABATAN_NAMES,
  REKAP_PETA_JABATAN_SHEETS,
  findOfficialAnjabEntry,
  isLikelyValidPendidikan,
} from '../data/databaseAnjabAsli';
import { parseAnjabWorkbookBuffer } from './anjabParser';

const makePos = (overrides: Partial<AbkPosition> = {}): AbkPosition => ({
  id: 'abk-test-1',
  unitId: 'pkm-camplong',
  unitName: 'Puskesmas Camplong',
  cluster: 'PUSKESMAS',
  jabatan: 'Dokter Ahli Muda',
  kelasJabatan: 10,
  standarAbk: 2,
  kuotaKemenkes: 0,
  usulanFormasi: 2,
  ...overrides,
});

test('DATABASE_ANJAB_211_UTUH.json embeds all 191 authentic formations and 22 Peta Jabatan sheets in JAM (1.250)', () => {
  assert.equal(DATABASE_ANJAB_ASLI_ENTRIES.length, 191);
  assert.equal(REKAP_PETA_JABATAN_SHEETS.length, 22);
  assert.ok(OFFICIAL_ANJAB_JABATAN_NAMES.length >= 80);

  for (const entry of DATABASE_ANJAB_ASLI_ENTRIES) {
    assert.notEqual(
      entry.jabatan.trim().toUpperCase(),
      'DALAM HAL',
      `Failed to derive job title for ${entry.file_sumber}`
    );
    assert.ok(
      !/^[.\d_-]|\.(xls|xlsx|csv)$/i.test(entry.jabatan),
      `Malformed derived title "${entry.jabatan}" for ${entry.file_sumber}`
    );
    assert.ok(entry.tugas.length > 0, `Expected non-empty tasks for ${entry.file_sumber}`);

    const ws = buildDefaultWorksheet(
      makePos({
        jabatan: entry.jabatan,
        unitName: entry.unit_sumber,
        kelasJabatan: Number(entry.kelas_jabatan) || 8,
      })
    );
    assert.equal(ws.sourceKind, 'json_resmi');
    assert.equal(ws.timeUnitMode, 'JAM');
    assert.equal(ws.wke, WKE_JAM);
    assert.equal(ws.tugasPokok.length, entry.tugas.length);
    assert.equal(ws.tugasPokok[0].uraian, entry.tugas[0].uraian);
    assert.equal(ws.tugasPokok[0].hasilKerja, entry.tugas[0].hasil || 'Dokumen');
    assert.equal(ws.tugasPokok[0].jumlahHasil, entry.tugas[0].jumlah);
    assert.equal(ws.tugasPokok[0].waktuPenyelesaian, entry.tugas[0].waktu);
    if (entry.iktisar?.trim()) {
      assert.equal(ws.ikhtisarJabatan, entry.iktisar.trim());
    }
  }
});

test('Perawat Ahli Pertama loads all 17 authentic tasks verbatim starting with skrining & komunikasi terapeutik', () => {
  const ws = buildDefaultWorksheet(
    makePos({
      jabatan: 'Perawat Ahli Pertama',
      unitName: 'Puskesmas Tarus',
      kelasJabatan: 8,
      standarAbk: 3,
    })
  );
  assert.equal(ws.sourceKind, 'json_resmi');
  assert.equal(ws.timeUnitMode, 'JAM');
  assert.equal(ws.wke, WKE_JAM);
  assert.equal(ws.tugasPokok.length, 17);
  assert.match(ws.tugasPokok[0].uraian, /^melakukan skrining pada individu/i);
  assert.match(ws.tugasPokok[1].uraian, /^melakukan komunikasi terapeutik/i);
  assert.equal(ws.tugasPokok[0].jumlahHasil, 100);
  assert.equal(ws.tugasPokok[0].waktuPenyelesaian, 8);
});

test('findOfficialAnjabEntry matches flexibly across units, synonyms, JF prefix, KB/KKB, and KL without crossing families', () => {
  // Puskesmas core clinical professions
  const dokterMuda = findOfficialAnjabEntry('Dokter Ahli Muda', 'Puskesmas Oesao', 10);
  assert.ok(dokterMuda);
  assert.match(dokterMuda.unit_sumber, /PUSKESMAS/i);
  assert.equal(dokterMuda.tugas.length, 17);

  const bidanTerampil = findOfficialAnjabEntry('Bidan Terampil', 'Puskesmas Naibonat', 6);
  assert.ok(bidanTerampil);
  assert.match(bidanTerampil.unit_sumber, /PUSKESMAS/i);
  assert.equal(bidanTerampil.tugas.length, 10);

  const apotekerPertama = findOfficialAnjabEntry('Apoteker Pertama', 'Puskesmas Camplong', 8);
  assert.ok(apotekerPertama);
  assert.match(apotekerPertama.unit_sumber, /PUSKESMAS/i);
  assert.equal(apotekerPertama.tugas.length, 17);

  const perawatMahir = findOfficialAnjabEntry('Perawat Mahir', 'Puskesmas Camplong', 7);
  assert.ok(perawatMahir);
  assert.equal(perawatMahir.tugas.length, 7);

  const nutrisionis = findOfficialAnjabEntry('Nutrisionis Pertama', 'Puskesmas Camplong', 8);
  assert.ok(nutrisionis);
  assert.equal(nutrisionis.tugas.length, 17);

  const nutrisionisPenyelia = findOfficialAnjabEntry('Nutrisionis Penyelia', 'Puskesmas Camplong', 8);
  assert.ok(nutrisionisPenyelia);
  assert.equal(nutrisionisPenyelia.jabatan, 'Nutrisionis Penyelia');

  const sanitarian = findOfficialAnjabEntry('Sanitarian Ahli Pertama', 'Puskesmas Camplong', 8);
  assert.ok(sanitarian);
  assert.match(sanitarian.unit_sumber, /PUSKESMAS/i);
  assert.equal(sanitarian.tugas.length, 10);

  // Kasubag TU Puskesmas
  const kasubagTu = findOfficialAnjabEntry(
    'Kepala Sub Bagian Tata Usaha Puskesmas',
    'Puskesmas Camplong',
    8
  );
  assert.ok(kasubagTu);
  assert.match(kasubagTu.file_sumber || '', /Kepala Sub Bagian tata Usaha/i);

  // Labkesda vs Puskesmas disambiguation
  const labTerampil = findOfficialAnjabEntry(
    'Pranata Laboratorium Kesehatan Terampil',
    'UPTD Labkesda',
    6
  );
  assert.ok(labTerampil);
  assert.match(labTerampil.unit_sumber, /LABORATORIUM/i);

  const pkmLabTerampil = findOfficialAnjabEntry(
    'Pranata Laboratorium Kesehatan Terampil',
    'Puskesmas Camplong',
    6
  );
  assert.ok(pkmLabTerampil);
  assert.match(pkmLabTerampil.unit_sumber, /PUSKESMAS/i);

  // Bidang 7 vs Bidang 8 KKB disambiguation
  const kbPertama7 = findOfficialAnjabEntry(
    'penata kependudukan dan keluarga berencana pertama',
    'Bidang KB, Ketahanan dan Kesejahteraan'
  );
  assert.ok(kbPertama7);
  assert.equal(kbPertama7.unit_sumber, '7.BIDANG KB, KETAHANAN DAN KESEJAHTERAAN');
  assert.equal(kbPertama7.tugas.length, 61);

  const kbPertama8 = findOfficialAnjabEntry(
    'Penata Kependudukan dan KB Ahli Pertama',
    '8. BIDANG PENGENDALIAN PENDUDUK, PENYULUHAN DAN PENGGERAKAN'
  );
  assert.ok(kbPertama8);
  assert.equal(
    kbPertama8.unit_sumber,
    '8. BIDANG PENGENDALIAN PENDUDUK, PENYULUHAN DAN PENGGERAKAN'
  );

  // Statistisi Ahli Pertama (KL 8) vs Statistisi Ahli Muda (KL 9)
  const statPertama = findOfficialAnjabEntry('JF Statistisi Ahli Pertama', undefined, 8);
  const statMuda = findOfficialAnjabEntry('Statistisi Ahli Muda', undefined, 9);
  assert.ok(statPertama && statMuda);
  assert.equal(statPertama.kelas_jabatan, '8');
  assert.equal(statPertama.tugas.length, 12);
  assert.equal(statMuda.kelas_jabatan, '9');
  assert.equal(statMuda.tugas.length, 8);

  // Kepala Puskesmas Fatukanutu
  const fatukanutu = findOfficialAnjabEntry('Kepala Puskesmas', 'Puskesmas Fatukanutu');
  assert.ok(fatukanutu);
  assert.equal(fatukanutu.tugas.length, 3);
  assert.equal(fatukanutu.total_desimal, 0.8096);

  // Jobs genuinely absent from the 191 formations must return null (no fabricated cross-match)
  assert.equal(findOfficialAnjabEntry('Jabatan Khusus Inovasi Daerah', 'Dinas Kesehatan'), null);
  assert.equal(findOfficialAnjabEntry('Epidemiolog Kesehatan Madya', 'Bidang P2P'), null);
  assert.equal(findOfficialAnjabEntry('Bendahara Gaji', 'Sub Bagian Keuangan'), null);
});

test('isLikelyValidPendidikan filters numeric/header extraction artifacts while keeping real degrees', () => {
  assert.equal(isLikelyValidPendidikan('S-1 (Strata-Satu)'), true);
  assert.equal(isLikelyValidPendidikan('S-1 (Strata-Satu) Kesehatan, statistik, Administrasi'), true);
  assert.equal(isLikelyValidPendidikan('D3 Gizi'), true);
  assert.equal(isLikelyValidPendidikan('0.0576'), false);
  assert.equal(isLikelyValidPendidikan('0.022'), false);
  assert.equal(isLikelyValidPendidikan('0.0192'), false);
  assert.equal(isLikelyValidPendidikan('0'), false);
  assert.equal(isLikelyValidPendidikan('Laporan'), false);
  assert.equal(isLikelyValidPendidikan('Pendidikan Formal'), false);
  assert.equal(isLikelyValidPendidikan('-'), false);
});

test('computeTaskPegawaiNeeded & computeWorksheetTotals handle MENIT (75000) and JAM (1250)', () => {
  const tasksMenit: AnjabTaskRow[] = [
    { id: 't1', uraian: 'Pelayanan pasien', hasilKerja: 'Dokumen', jumlahHasil: 1500, waktuPenyelesaian: 30 },
    { id: 't2', uraian: 'Visite & rujukan', hasilKerja: 'Laporan', jumlahHasil: 600, waktuPenyelesaian: 50 },
  ];
  assert.equal(computeTaskPegawaiNeeded(tasksMenit[0], WKE_MENIT), 0.6);
  assert.equal(computeTaskPegawaiNeeded(tasksMenit[1], WKE_MENIT), 0.4);

  const totalsMenit = computeWorksheetTotals(tasksMenit, 'MENIT');
  assert.equal(totalsMenit.wke, WKE_MENIT);
  assert.equal(totalsMenit.totalJumlahHasil, 2100);
  assert.equal(totalsMenit.totalBebanWaktu, 75000);
  assert.equal(totalsMenit.totalDesimal, 1);
  assert.equal(totalsMenit.pembulatanAbk, 1);

  const tasksJam: AnjabTaskRow[] = [
    { id: 'j1', uraian: 'Koordinasi program', hasilKerja: 'Dokumen', jumlahHasil: 500, waktuPenyelesaian: 2 },
    { id: 'j2', uraian: 'Evaluasi tahunan', hasilKerja: 'Laporan', jumlahHasil: 250, waktuPenyelesaian: 3 },
  ];
  assert.equal(computeTaskPegawaiNeeded(tasksJam[0], WKE_JAM), 0.8);
  const totalsJam = computeWorksheetTotals(tasksJam, 'JAM');
  assert.equal(totalsJam.wke, WKE_JAM);
  assert.equal(totalsJam.totalDesimal, 1.4);
  assert.equal(totalsJam.pembulatanAbk, 1);
});

test('convertWorksheetTimeUnit preserves totalDesimal and pembulatanAbk between JAM and MENIT', () => {
  const wsJam = buildDefaultWorksheet(
    makePos({ jabatan: 'Perawat Ahli Pertama', kelasJabatan: 8, standarAbk: 1 })
  );
  assert.equal(wsJam.timeUnitMode, 'JAM');
  assert.equal(wsJam.wke, WKE_JAM);
  assert.equal(wsJam.sourceKind, 'json_resmi');
  const before = computeWorksheetTotals(wsJam.tugasPokok, wsJam.timeUnitMode);

  const converted = convertWorksheetTimeUnit(wsJam, 'MENIT');
  const after = computeWorksheetTotals(converted.tugasPokok, converted.timeUnitMode);

  assert.equal(converted.timeUnitMode, 'MENIT');
  assert.equal(converted.wke, WKE_MENIT);
  assert.ok(Math.abs(before.totalDesimal - after.totalDesimal) < 0.01);
  assert.equal(before.pembulatanAbk, after.pembulatanAbk);

  const roundTrip = convertWorksheetTimeUnit(converted, 'JAM');
  const afterRoundTrip = computeWorksheetTotals(roundTrip.tugasPokok, roundTrip.timeUnitMode);
  assert.ok(Math.abs(before.totalDesimal - afterRoundTrip.totalDesimal) < 0.02);
});

test('buildDefaultWorksheet defaults all job families (official & fallback) to JAM (1.250) with complete 17-Butir fields', () => {
  const jobs = [
    makePos({ jabatan: 'Dokter Ahli Muda', kelasJabatan: 10, standarAbk: 2 }),
    makePos({ jabatan: 'Perawat Ahli Pertama', kelasJabatan: 8, standarAbk: 3 }),
    makePos({ jabatan: 'Kepala Sub Bagian Tata Usaha UPTD Puskesmas', kelasJabatan: 8, standarAbk: 1 }),
    makePos({ jabatan: 'Jabatan Khusus Inovasi Daerah', kelasJabatan: 7, standarAbk: 1, unitName: 'Dinas Kesehatan' }),
  ];

  for (const job of jobs) {
    const ws = buildDefaultWorksheet(job);
    assert.equal(ws.namaJabatan, job.jabatan);
    assert.equal(ws.timeUnitMode, 'JAM');
    assert.equal(ws.wke, WKE_JAM);
    assert.ok(ws.tugasPokok.length >= 3, `Expected tasks for ${job.jabatan}`);
    assert.ok(ws.ikhtisarJabatan.length > 10);
    assert.ok(ws.kualifikasiJabatan.pendidikanFormal.length > 2);
    assert.ok(ws.hasilKerjaRingkasan.length > 5);
    assert.equal(ws.isCustomSaved, false);
  }
});

test('buildAnjab17ButirWorkbook exports authentic JSON rows with official 1.0–17.0 labels and live Excel formulas', () => {
  const pos = makePos({
    unitName: '8. BIDANG PENGENDALIAN PENDUDUK, PENYULUHAN DAN PENGGERAKAN',
    jabatan: 'Penata Kependudukan dan Keluarga Berencana Muda',
    kelasJabatan: 9,
    standarAbk: 2,
  });
  const wsData = buildDefaultWorksheet(pos);
  assert.equal(wsData.sourceKind, 'json_resmi');
  assert.equal(wsData.tugasPokok.length, 15);

  const wb = buildAnjab17ButirWorkbook(wsData, {
    unitName: pos.unitName,
    eksistingAktif: 1,
    kuotaKemenkes: 0,
    settings: {
      namaKadis: 'dr. Contoh Kadis',
      nipKadis: '197001012000011001',
    },
  });

  assert.equal(wb.SheetNames.length, 1);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const codes = new Set(rows.map((r) => String(r[0] ?? '')));

  for (const requiredCode of ['1.0', '2.0', '3.0', '4.0', '5.0', '6.0', '7.0', '8.0', '9.0', '10.0', '11.0', '12.0', '13.0', '14.0', '15.0', '16.0', '17.0']) {
    assert.ok(codes.has(requiredCode), `Missing official Anjab section code ${requiredCode}`);
  }

  const formulaList: string[] = [];
  for (const key of Object.keys(sheet)) {
    if (!/^G\d+$/.test(key)) continue;
    const cell = sheet[key] as XLSX.CellObject;
    if (cell?.f) formulaList.push(cell.f);
  }

  assert.ok(
    formulaList.some((f) => /^ROUND\(\(D\d+\*E\d+\)\/F\d+,4\)$/.test(f)),
    'Expected row-level ROUND((D*E)/F,4) Excel formula'
  );
  assert.ok(
    formulaList.some((f) => /^SUM\(G\d+:G\d+\)$/.test(f)),
    'Expected SUM(G...:G...) Excel formula'
  );
  assert.ok(
    formulaList.some((f) => /^ROUND\(SUM\(G\d+:G\d+\),0\)$/.test(f)),
    'Expected ROUND(SUM(G...:G...),0) Excel formula'
  );
});

test('parseAnjabWorkbookBuffer extracts tugas pokok rows and ikhtisar for 17-Butir worksheet', async () => {
  const aoa: unknown[][] = [
    ['NAMA JABATAN', 'Apoteker Ahli Muda'],
    ['KODE JABATAN', 'APT-09'],
    ['UNIT KERJA', 'Puskesmas Camplong'],
    ['KELAS JABATAN', '9'],
    ['IKHTISAR JABATAN', 'Melaksanakan pelayanan kefarmasian sesuai standar profesi.'],
    [],
    ['NO', 'URAIAN TUGAS', 'SATUAN HASIL', 'JUMLAH HASIL', 'WAKTU PENYELESAIAN (MENIT)', 'WAKTU EFEKTIF', 'KEBUTUHAN PEGAWAI'],
    [1, 'Menyusun rencana kebutuhan obat', 'Dokumen', 500, 60, 75000, 0.4],
    [2, 'Melakukan pelayanan resep dan konseling', 'Resep', 1500, 30, 75000, 0.6],
    ['', 'JUMLAH', '', 2000, '', 75000, 1],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'Apoteker');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = await parseAnjabWorkbookBuffer(buf, '19 Ahli Muda Apoteker.xlsx');
  assert.equal(parsed.items.length, 1);
  const item = parsed.items[0];
  assert.equal(item.namaJabatan, 'Apoteker Ahli Muda');
  assert.equal(item.unitName, 'Puskesmas Camplong');
  assert.equal(item.kelasJabatan, 9);
  assert.equal(item.timeUnit, 'MENIT');
  assert.equal(item.totalDesimal, 1);
  assert.equal(item.pembulatanAbk, 1);
  assert.equal(item.extractedKodeJabatan, 'APT-09');
  assert.equal(item.extractedIkhtisar, 'Melaksanakan pelayanan kefarmasian sesuai standar profesi.');
  assert.equal(item.extractedTasks?.length, 2);
  assert.equal(item.extractedTasks?.[0].hasilKerja, 'Dokumen');
  assert.equal(item.extractedTasks?.[1].jumlahHasil, 1500);
});

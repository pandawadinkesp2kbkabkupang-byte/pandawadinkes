import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { AbkPosition, Employee } from '../types';
import {
  cleanAnjabFilename,
  computePreviewReconciliation,
  mergeAnjabItemsIntoAbk,
  parseAnjabWorkbookBuffer,
  parseSmartNumber,
} from './anjabParser';

test('parseSmartNumber handles Indonesian decimals, thousand separators, and unit text', () => {
  assert.equal(parseSmartNumber(120), 120);
  assert.equal(parseSmartNumber('2,5'), 2.5);
  assert.equal(parseSmartNumber('1.500'), 1500);
  assert.equal(parseSmartNumber('1.250,50'), 1250.5);
  assert.equal(parseSmartNumber('60 menit'), 60);
  assert.equal(parseSmartNumber('-'), 0);
});

test('parseAnjabWorkbookBuffer adapts to varied layouts, merged cells, MENIT (/75000) & JAM (/1250)', async () => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Shifted metadata, merged cells, MENIT header, blank & separator rows, TOTAL summary row
  const ws1Rows: unknown[][] = [
    ['PEMERINTAH KABUPATEN KUPANG'],
    [],
    ['NAMA JABATAN', '', ':', 'Perawat Ahli Pertama'], // merged label A3:B3
    ['KELAS JABATAN', '', 'KL 8'], // merged label A4:B4
    ['UNIT KERJA', '', 'Puskesmas Naibonat'],
    [],
    ['NO', 'URAIAN TUGAS', 'SATUAN HASIL', 'JUMLAH HASIL', 'WAKTU PENYELESAIAN (MENIT)'],
    ['---', '----------------', '---', '---', '---'],
    [1, 'Melakukan pengkajian keperawatan dasar', 'Pasien', 1500, 30], // 45,000 / 75,000 = 0.6
    [], // blank row
    [2, 'Melakukan tindakan keperawatan lanjutan', 'Tindakan', 1000, 90], // 90,000 / 75,000 = 1.2
    ['', '', '', '', ''], // empty row
    ['', 'TOTAL KEBUTUHAN PEGAWAI', '', 2500, 120], // must NOT be added again!
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(ws1Rows);
  ws1['!merges'] = [
    { s: { r: 2, c: 0 }, e: { r: 2, c: 1 } }, // NAMA JABATAN A3:B3
    { s: { r: 3, c: 0 }, e: { r: 3, c: 1 } }, // KELAS JABATAN A4:B4
    { s: { r: 4, c: 0 }, e: { r: 4, c: 1 } }, // UNIT KERJA A5:B5
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Anjab Perawat');

  // Sheet 2: Stacked 2-row header, inline colon metadata, JAM unit (/ 1250), value-below KELAS JABATAN
  const ws2Rows: unknown[][] = [
    ['', 'NAMA JABATAN : Bidan Mahir'],
    ['', 'KELAS JABATAN'],
    ['', 7],
    ['', 'UNIT KERJA : Puskesmas Tarus'],
    [],
    ['NO', 'URAIAN KEGIATAN', 'HASIL KERJA', 'NORMA WAKTU'],
    ['', '', 'VOLUME TAHUNAN', '(JAM)'],
    [1, 'Pelayanan antenatal terpadu', 500, 2], // 1000 / 1250 = 0.8
    [2, 'Kunjungan nifas dan edukasi', 250, '1,5'], // 375 / 1250 = 0.3 -> total = 1.1
    ['JUMLAH', '', 750, 3.5],
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(ws2Rows);
  ws2['!merges'] = [
    { s: { r: 5, c: 1 }, e: { r: 6, c: 1 } }, // stacked URAIAN
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Anjab Bidan');

  // Sheet 3: Blank cover/notes sheet should be cleanly ignored
  const ws3 = XLSX.utils.aoa_to_sheet([['Catatan'], ['Lampiran resmi']]);
  XLSX.utils.book_append_sheet(wb, ws3, 'Catatan');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = await parseAnjabWorkbookBuffer(out, 'ANJAB_GABUNGAN_2026.xlsx');

  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.skippedSheets, 1);

  const s1 = parsed.items[0];
  assert.equal(s1.namaJabatan, 'Perawat Ahli Pertama');
  assert.equal(s1.kelasJabatan, 8);
  assert.equal(s1.unitName, 'Puskesmas Naibonat');
  assert.equal(s1.timeUnit, 'MENIT');
  assert.equal(s1.taskCount, 2);
  assert.equal(s1.totalDesimal, 1.8);
  assert.equal(s1.pembulatanAbk, 2);
  assert.equal(s1.status, 'valid');

  const s2 = parsed.items[1];
  assert.equal(s2.namaJabatan, 'Bidan Mahir');
  assert.equal(s2.kelasJabatan, 7);
  assert.equal(s2.unitName, 'Puskesmas Tarus');
  assert.equal(s2.timeUnit, 'JAM');
  assert.equal(s2.taskCount, 2);
  assert.equal(s2.totalDesimal, 1.1);
  assert.equal(s2.pembulatanAbk, 1);
  assert.equal(s2.status, 'valid');
});

test('mergeAnjabItemsIntoAbk updates matching positions and adds new ones without erasing other units', () => {
  const existing: AbkPosition[] = [
    {
      id: 'abk-pkm-tarus-dr',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Dokter Ahli Muda',
      kelasJabatan: 10,
      standarAbk: 2,
      kuotaKemenkes: 1,
      usulanFormasi: 1,
    },
    {
      id: 'abk-pkm-oesao-dr',
      unitId: 'pkm-oesao',
      unitName: 'Puskesmas Oesao',
      cluster: 'PUSKESMAS',
      jabatan: 'Dokter Ahli Muda',
      kelasJabatan: 10,
      standarAbk: 2,
      kuotaKemenkes: 1,
      usulanFormasi: 1,
    },
  ];

  const merged = mergeAnjabItemsIntoAbk(existing, [
    {
      previewId: '1',
      sourceFileName: 'anjab.xlsx',
      sheetName: 'Dokter',
      mode: 'anjab',
      namaJabatan: 'Dokter Ahli Muda',
      unitName: 'Puskesmas Tarus',
      kelasJabatan: 10,
      totalDesimal: 2.8,
      pembulatanAbk: 3,
      kuotaKemenkes: 0,
      timeUnit: 'MENIT',
      taskCount: 5,
      status: 'valid',
      warnings: [],
      include: true,
    },
    {
      previewId: '2',
      sourceFileName: 'anjab.xlsx',
      sheetName: 'Perawat',
      mode: 'anjab',
      namaJabatan: 'Perawat Ahli Pertama',
      unitName: 'Puskesmas Naibonat',
      kelasJabatan: 8,
      totalDesimal: 1.6,
      pembulatanAbk: 2,
      kuotaKemenkes: 0,
      timeUnit: 'JAM',
      taskCount: 4,
      status: 'valid',
      warnings: [],
      include: true,
    },
  ]);

  assert.equal(merged.positions.length, 3);
  assert.equal(merged.touchedPositions.length, 2);
  // Existing Oesao remains untouched
  assert.ok(merged.positions.some((p) => p.id === 'abk-pkm-oesao-dr' && p.standarAbk === 2));
  // Tarus Dokter updated to 3
  assert.ok(merged.positions.some((p) => p.id === 'abk-pkm-tarus-dr' && p.standarAbk === 3));
  // Naibonat Perawat Ahli Pertama added with Firestore-safe ID
  const added = merged.positions.find((p) => p.jabatan === 'Perawat Ahli Pertama');
  assert.ok(added);
  assert.equal(added.unitName, 'Puskesmas Naibonat');
  assert.equal(added.standarAbk, 2);
  assert.match(added.id, /^[a-zA-Z0-9_-]+$/);
});

test('parseAnjabWorkbookBuffer supports CSV Anjab, 6-column templates, and warning validation for missing metadata', async () => {
  // 1. CSV Anjab missing UNIT KERJA and KELAS JABATAN -> status warning (Kuning)
  const csvAnjab = [
    'NAMA JABATAN,Sanitarian Terampil',
    '',
    'NO,URAIAN TUGAS,VOLUME HASIL,WAKTU (MENIT)',
    '1,Inspeksi kesehatan lingkungan sarana air minum,500,60',
    '2,Pengambilan sampel kualitas udara,500,90',
  ].join('\n');
  const csvBuf = new TextEncoder().encode(csvAnjab).buffer;
  const csvParsed = await parseAnjabWorkbookBuffer(csvBuf, 'sanitarian.csv');

  assert.equal(csvParsed.items.length, 1);
  assert.equal(csvParsed.items[0].namaJabatan, 'Sanitarian Terampil');
  assert.equal(csvParsed.items[0].unitName, '');
  assert.equal(csvParsed.items[0].totalDesimal, 1); // (30000 + 45000) / 75000 = 1.0
  assert.equal(csvParsed.items[0].pembulatanAbk, 1);
  assert.equal(csvParsed.items[0].status, 'warning');
  assert.ok(csvParsed.items[0].warnings.some((w) => w.includes('KELAS JABATAN')));
  assert.ok(csvParsed.items[0].warnings.some((w) => w.includes('Unit Kerja')));

  // 2. Standard 6-column template compatibility
  const wb6 = XLSX.utils.book_new();
  const ws6 = XLSX.utils.aoa_to_sheet([
    ['NO', 'UNIT KERJA', 'NAMA JABATAN', 'KL', 'ABK (K)', 'REKOM KEMENKES'],
    [1, 'Puskesmas Oesao', 'Nutrisionis Ahli Pertama', 8, 2, 1],
  ]);
  XLSX.utils.book_append_sheet(wb6, ws6, 'ABK Standar');
  const out6 = XLSX.write(wb6, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed6 = await parseAnjabWorkbookBuffer(out6, 'template_6_kolom.xlsx');

  assert.equal(parsed6.items.length, 1);
  assert.equal(parsed6.items[0].mode, 'template_6kolom');
  assert.equal(parsed6.items[0].unitName, 'Puskesmas Oesao');
  assert.equal(parsed6.items[0].namaJabatan, 'Nutrisionis Ahli Pertama');
  assert.equal(parsed6.items[0].kelasJabatan, 8);
  assert.equal(parsed6.items[0].pembulatanAbk, 2);
  assert.equal(parsed6.items[0].kuotaKemenkes, 1);
  assert.equal(parsed6.items[0].status, 'valid');
});

test('parseAnjabWorkbookBuffer recognizes Dinas Kesehatan, Sekretaris Dinas Kesehatan, and Dinas Kesehatan Pengendalian Penduduk dan Keluarga Berencana', async () => {
  const wb = XLSX.utils.book_new();
  const makeSheet = (jab: string, unit: string) =>
    XLSX.utils.aoa_to_sheet([
      ['NAMA JABATAN', jab],
      ['KELAS JABATAN', 12],
      ['UNIT KERJA', unit],
      ['NO', 'URAIAN TUGAS', 'JUMLAH HASIL', 'WAKTU (JAM)'],
      [1, 'Koordinasi program', 1250, 1],
    ]);

  XLSX.utils.book_append_sheet(wb, makeSheet('Kepala Dinas', 'Dinas Kesehatan'), 'S1');
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet('Sekretaris Dinas', 'Sekretaris Dinas Kesehatan'),
    'S2'
  );
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(
      'Analis Kebijakan',
      'Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang'
    ),
    'S3'
  );
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet('Perawat Mahir', 'Puskesmas Tarus, Dinas Kesehatan Kabupaten Kupang'),
    'S4'
  );

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = await parseAnjabWorkbookBuffer(out, 'dinkes_pimpinan.xlsx');

  assert.equal(parsed.items.length, 4);
  assert.equal(parsed.items[0].unitName, 'Dinas Kesehatan');
  assert.equal(parsed.items[1].unitName, 'Sekretaris Dinas Kesehatan');
  assert.equal(
    parsed.items[2].unitName,
    'Dinas Kesehatan Pengendalian Penduduk dan Keluarga Berencana'
  );
  assert.equal(parsed.items[3].unitName, 'Puskesmas Tarus');

  const merged = mergeAnjabItemsIntoAbk([], parsed.items.slice(0, 3));
  assert.equal(merged.positions.length, 3);
  assert.equal(merged.positions[0].unitId, 'dk-induk');
  assert.equal(merged.positions[0].cluster, 'DINKES');
  assert.equal(merged.positions[1].unitId, 'dk-sekretaris');
  assert.equal(merged.positions[2].unitId, 'dk-p2kb');
});

test('cleanAnjabFilename strips numbering, underscores, and fixes common Dinkes/Puskesmas typos', () => {
  assert.equal(
    cleanAnjabFilename('2.12. Penata layanan oprerasional.xls'),
    'Penata layanan Operasional'
  );
  assert.equal(
    cleanAnjabFilename('33  pemyelia _pranata laboratorium.xls'),
    'Penyelia pranata laboratorium'
  );
  assert.equal(
    cleanAnjabFilename('51 Terampil _Teknisi Elektormedis.xls'),
    'Terampil Teknisi Elektromedis'
  );
  assert.equal(
    cleanAnjabFilename('1.e. Pengadministrasi Perkantoran_.xls'),
    'Pengadministrasi Perkantoran'
  );
});

test('parseAnjabWorkbookBuffer handles real .xls BIFF8, folder-path detection, TUGAS POKOK, WAKTU EFEKTIF=1250, and KEBUTUHAN PEGAWAI recap', async () => {
  // 1. Real-style BIFF8 .xls inside Labkesda folder with missing UNIT KERJA cell and WAKTU EFEKTIF = 1250 (JAM)
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['ANALISA BEBAN KERJA'],
    ['NAMA JABATAN', ':', 'Penata Kependudukan dan Keluarga Berencana Madya'],
    ['KELAS JABATAN', ':', '-'],
    [],
    ['NO', 'TUGAS POKOK', 'SATUAN HASIL', 'JML HASIL', 'WAKTU PENYELESAIAN', 'WAKTU EFEKTIF', 'KEBUTUHAN PEGAWAI'],
    [1, 'Koordinasi kebijakan KB', 'Dokumen', 63, 12, 1250, 0.6048],
    [2, 'Evaluasi program KKBPK', 'Laporan', 69, 12, 1250, 0.6624],
    ['', 'JUMLAH PEGAWAI', '', '', '', '', 1.2672],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Penata KKB Muda (2)');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'biff8' }) as ArrayBuffer;

  const parsedLab = await parseAnjabWorkbookBuffer(
    buf,
    '1.3. Penata KKB ahli Madya.xls',
    null,
    'ANJAB ABK DIKESP2KB TAHUN 2026/10. UPTD LABORATORIUM KESEHATAN DAERAH KAB.KUPANG'
  );
  assert.equal(parsedLab.items.length, 1);
  assert.equal(parsedLab.items[0].unitName, 'UPTD Labkesda Kabupaten Kupang');
  assert.equal(parsedLab.items[0].timeUnit, 'JAM');
  assert.equal(parsedLab.items[0].kelasJabatan, 11); // Madya fallback
  assert.equal(parsedLab.items[0].totalDesimal, 1.2672);
  assert.equal(parsedLab.items[0].pembulatanAbk, 1);
  assert.equal(parsedLab.items[0].rekapKebutuhan, 1.2672);

  // 2. Folder mapping for JF di bawah Kadinkesp2KB & Sekretariat Dinkesp2KB
  const parsedJf = await parseAnjabWorkbookBuffer(
    buf,
    '1.1. Ahli Madya -Bidan.xls',
    null,
    'ANJAB ABK DIKESP2KB TAHUN 2026/1.JF DI BAWAH KADINKESP2KB'
  );
  assert.equal(parsedJf.items[0].unitName, 'JF di bawah Kadinkesp2KB');

  const parsedSek = await parseAnjabWorkbookBuffer(
    buf,
    '2.1. Terampil - Arsiparis.xls',
    null,
    'ANJAB ABK DIKESP2KB TAHUN 2026/2.JF DAN JP DI BAWAH SEKRETARIAT DINKESP2KB'
  );
  assert.equal(parsedSek.items[0].unitName, 'Sekretaris Dinas Kesehatan');

  // 3. Recap-only sheet fallback (no task rows, only KEBUTUHAN PEGAWAI row = 0.5104)
  const wbRekap = XLSX.utils.book_new();
  const wsRekap = XLSX.utils.aoa_to_sheet([
    ['NAMA JABATAN', 'Kepala UPTD Puskesmas Fatukanutu'],
    ['UNIT KERJA', 'Puskesmas Tarus'],
    ['KELAS JABATAN', '-'],
    ['JUMLAH PEGAWAI', '', 0.5104],
  ]);
  XLSX.utils.book_append_sheet(wbRekap, wsRekap, 'Kepala UPTD P3A');
  const bufRekap = XLSX.write(wbRekap, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsedRekap = await parseAnjabWorkbookBuffer(bufRekap, 'Kepala UPTD.xlsx');
  assert.equal(parsedRekap.items[0].abkSource, 'rekap_baris');
  assert.equal(parsedRekap.items[0].totalDesimal, 0.5104);
  assert.equal(parsedRekap.items[0].pembulatanAbk, 1);
});

test('computePreviewReconciliation calculates live Master Pegawai gap excluding active Tubel and Usulan Renbut', () => {
  const employees: Employee[] = [
    {
      id: 'e1',
      no: 1,
      nama: 'A',
      tanggalLahir: '1990-01-01',
      jenisKelamin: 'P',
      nip: '199001012015032001',
      pangkat: 'Penata',
      golRuang: 'III/c',
      jabatan: 'Perawat Ahli Pertama',
      pendidikan: 'S1',
      jurusan: 'Keperawatan',
      tmtCpns: '2015-03-01',
      tubelMulai: '',
      tubelSelesai: '',
      spptTanggal: '',
      spptAsal: '',
      tempatBertugas: 'Puskesmas Tarus',
      keterangan: '',
      statusKepegawaian: 'PNS',
      bupAge: 58,
      tmtKgbTerakhir: '2024-01-01',
      tmtPangkatTerakhir: '2023-04-01',
      strBerlakuSampai: '',
      kontrakBerakhir: '',
      gajiPokok: 3500000,
      telepon: '',
    },
    {
      id: 'e2',
      no: 2,
      nama: 'B (Tubel Aktif)',
      tanggalLahir: '1992-01-01',
      jenisKelamin: 'L',
      nip: '199201012018031002',
      pangkat: 'Penata Muda',
      golRuang: 'III/a',
      jabatan: 'Perawat Ahli Pertama',
      pendidikan: 'S1',
      jurusan: 'Keperawatan',
      tmtCpns: '2018-03-01',
      tubelMulai: '2025-01-01',
      tubelSelesai: '2027-12-31',
      spptTanggal: '',
      spptAsal: '',
      tempatBertugas: 'Puskesmas Tarus',
      keterangan: '',
      statusKepegawaian: 'PNS',
      bupAge: 58,
      tmtKgbTerakhir: '2024-01-01',
      tmtPangkatTerakhir: '2022-04-01',
      strBerlakuSampai: '',
      kontrakBerakhir: '',
      gajiPokok: 3100000,
      telepon: '',
    },
  ];
  const existingAbk: AbkPosition[] = [
    {
      id: 'abk-1',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Perawat Ahli Pertama',
      kelasJabatan: 8,
      standarAbk: 2,
      kuotaKemenkes: 1,
      usulanFormasi: 0,
    },
  ];

  const rec = computePreviewReconciliation(
    {
      previewId: 'p1',
      sourceFileName: 'perawat.xls',
      sheetName: 'Sheet1',
      mode: 'anjab',
      namaJabatan: 'Perawat Ahli Pertama',
      unitName: 'Puskesmas Tarus',
      kelasJabatan: 8,
      totalDesimal: 3.8,
      pembulatanAbk: 4,
      kuotaKemenkes: 0,
      timeUnit: 'MENIT',
      taskCount: 3,
      status: 'valid',
      warnings: [],
      include: true,
    },
    employees,
    existingAbk,
    '2026-12-29'
  );

  assert.equal(rec.eksistingAktif, 1);
  assert.equal(rec.jumlahTubel, 1);
  assert.equal(rec.selisih, -3); // 1 - 4
  assert.equal(rec.effectiveKuota, 1); // preserved from existingAbk
  assert.equal(rec.usulanRenbut, 2); // |-3| - 1
  assert.equal(rec.isUpdate, true);
});




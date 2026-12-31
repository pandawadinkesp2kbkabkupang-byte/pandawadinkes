import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveFolderSpec,
  calculateDocumentDuration,
  extractDriveFileId,
  getDocumentBadgeSummary,
  getEmployeeDocumentStatusBadges,
  getImpactedPandawaMenus,
  inferDocumentCategory,
  isValidDriveUrl,
  mapScanToEmployeePatch,
  reconcileScanResultWithEmployee,
} from './driveEcosystem';
import { DocumentScanResult, Employee } from '../types';

const SAMPLE_EMP: Employee = {
  id: 'emp-test-1',
  no: 1,
  nama: 'Siti Rahmawati, S.Kep., Ns.',
  tanggalLahir: '1989-05-12',
  jenisKelamin: 'P',
  nip: '198905122015032001',
  pangkat: 'Penata Muda Tk.I',
  golRuang: 'III/b',
  jabatan: 'Perawat Ahli Pertama',
  pendidikan: 'S1 Profesi',
  jurusan: 'Keperawatan',
  tmtCpns: '2015-03-01',
  tubelMulai: '',
  tubelSelesai: '',
  spptTanggal: '',
  spptAsal: '',
  tempatBertugas: 'Puskesmas Naibonat',
  keterangan: '',
  statusKepegawaian: 'PNS',
  bupAge: 58,
  tmtKgbTerakhir: '2024-03-01',
  tmtPangkatTerakhir: '2022-04-01',
  strBerlakuSampai: '2027-05-12',
  kontrakBerakhir: '',
  gajiPokok: 3319000,
  telepon: '08123456789',
};

test('isValidDriveUrl enforces HTTPS official Google Drive/Docs hosts', () => {
  assert.equal(isValidDriveUrl(''), true);
  assert.equal(isValidDriveUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjK'), true);
  assert.equal(isValidDriveUrl('https://docs.google.com/document/d/1AbCdEfGhIjK/view'), true);
  assert.equal(isValidDriveUrl('http://drive.google.com/drive/folders/1AbCd'), false);
  assert.equal(isValidDriveUrl('javascript:alert(1)'), false);
  assert.equal(isValidDriveUrl('https://evil.example.com/drive'), false);
});

test('extractDriveFileId extracts folder and file IDs cleanly', () => {
  assert.equal(
    extractDriveFileId('https://drive.google.com/drive/folders/1aB2cD3eF4gH?usp=sharing'),
    '1aB2cD3eF4gH'
  );
  assert.equal(
    extractDriveFileId('https://drive.google.com/file/d/9xY8zW7vU6t/view'),
    '9xY8zW7vU6t'
  );
  assert.equal(extractDriveFileId('https://evil.example.com/file/d/9xY8z'), '');
});

test('buildDriveFolderSpec creates deterministic unit and employee hierarchy', () => {
  const spec = buildDriveFolderSpec(SAMPLE_EMP);
  assert.equal(spec.rootFolder, 'PANDAWA-DINKESP2KB');
  assert.equal(spec.unitFolder, 'Puskesmas Naibonat');
  assert.match(spec.fullPath, /^PANDAWA-DINKESP2KB\/Puskesmas Naibonat\//);
  assert.equal(
    spec.suggestedFileName('SK KGB', 'pdf').startsWith('SK_KGB_'),
    true
  );
});

test('mapScanToEmployeePatch maps SK KGB and Izin Belajar suggestions accurately', () => {
  const kgbScan: DocumentScanResult = {
    jenisDokumen: 'Surat Pemberitahuan Kenaikan Gaji Berkala',
    kategoriTerdeteksi: 'SK KGB',
    nomorSurat: '822.3/112/BKPSDM/2026',
    tanggalSurat: '2026-02-15',
    tmtBerlaku: '2026-03-01',
    periodeBerakhir: '',
    namaTertera: SAMPLE_EMP.nama,
    nipTertera: SAMPLE_EMP.nip,
    gajiLamaTertera: 3319000,
    gajiBaruTertera: 3423500,
    ringkasanValidator: 'SK KGB valid untuk TMT 1 Maret 2026 dengan kenaikan gaji pokok.',
    statusKecocokan: 'Cocok',
    catatanKecocokan: 'Nama dan NIP cocok dengan Master Data.',
    poinValidasi: ['Nomor SK terbaca jelas', 'TMT KGB 2 tahun tepat'],
    saranPembaruan: {
      tmtKgbTerakhir: '2026-03-01',
      gajiPokok: 3423500,
      keterangan: 'SK KGB 822.3/112/BKPSDM/2026',
    },
    scannedAt: '2026-12-30T10:00:00.000Z',
  };

  const patch = mapScanToEmployeePatch(SAMPLE_EMP, kgbScan);
  assert.equal(patch.tmtKgbTerakhir, '2026-03-01');
  assert.equal(patch.gajiPokok, 3423500);
  assert.equal(patch.keterangan, 'SK KGB 822.3/112/BKPSDM/2026');
});

test('getDocumentBadgeSummary aggregates counts across categories and scan statuses', () => {
  const summary = getDocumentBadgeSummary({
    ...SAMPLE_EMP,
    dokumenPendukung: [
      {
        id: 'doc-1',
        namaBerkas: 'sk_kgb_2026.pdf',
        mimeType: 'application/pdf',
        ukuranByte: 102400,
        kategoriDokumen: 'SK KGB',
        tanggalUnggah: '2026-12-30',
        driveWebViewLink: 'https://drive.google.com/file/d/abc123/view',
        scanResult: {
          jenisDokumen: 'SK KGB',
          kategoriTerdeteksi: 'SK KGB',
          nomorSurat: '822/01',
          tanggalSurat: '2026-03-01',
          tmtBerlaku: '2026-03-01',
          periodeBerakhir: '',
          namaTertera: SAMPLE_EMP.nama,
          nipTertera: SAMPLE_EMP.nip,
          ringkasanValidator: 'Terverifikasi',
          statusKecocokan: 'Cocok',
          catatanKecocokan: 'Sesuai',
          poinValidasi: [],
          scannedAt: '2026-12-30T10:00:00Z',
        },
      },
      {
        id: 'doc-2',
        namaBerkas: 'surat_izin_belajar.jpg',
        mimeType: 'image/jpeg',
        ukuranByte: 204800,
        kategoriDokumen: 'Izin/Tugas Belajar',
        tanggalUnggah: '2026-12-30',
      },
    ],
  });

  assert.equal(summary.total, 2);
  assert.equal(summary.scanned, 1);
  assert.equal(summary.matched, 1);
  assert.equal(summary.warnings, 0);
  assert.equal(summary.withDriveLink, 1);
  assert.equal(summary.byCategory['SK KGB'].length, 1);
  assert.equal(summary.byCategory['Izin/Tugas Belajar'].length, 1);
});

test('inferDocumentCategory detects SK CPNS/PPPK and SK Mutasi/SPPT even with wrong hint', () => {
  assert.equal(
    inferDocumentCategory('SK KGB', 'SK CPNS', 'SK CPNS YEHESKIEL BAITANU.pdf'),
    'SK CPNS/PPPK'
  );
  assert.equal(
    inferDocumentCategory('Lainnya', 'Surat Perintah Penugasan', 'SPPT Puskesmas Oepoli.pdf'),
    'SK Mutasi/SPPT'
  );
});

test('reconcileScanResultWithEmployee flags mismatched NIP/Name as Tidak Sesuai and builds rich summary', () => {
  const prabowo: Employee = {
    ...SAMPLE_EMP,
    id: 'emp-prabowo',
    nama: 'Prabowo',
    nip: '199011032019031009',
  };

  const rawScan: DocumentScanResult = {
    jenisDokumen: 'SK CPNS',
    kategoriTerdeteksi: 'SK KGB',
    nomorSurat: '813.3/136/BKPSDM.KAB.KPG/2025',
    tanggalSurat: '2025-04-28',
    tmtBerlaku: '2025-05-01',
    periodeBerakhir: '',
    namaTertera: 'YEHESKIEL BAITANU',
    nipTertera: '199605222025061002',
    golonganTertera: 'III/b',
    jabatanTertera: 'Apoteker Ahli Pertama',
    unitKerjaTertera: 'Puskesmas Naibonat',
    ringkasanValidator: 'Dokumen berhasil dipindai.',
    statusKecocokan: 'Perlu Verifikasi',
    catatanKecocokan: '',
    poinValidasi: [],
    scannedAt: '2027-01-01T02:40:00.000Z',
  };

  const reconciled = reconcileScanResultWithEmployee(
    prabowo,
    rawScan,
    'SK CPNS YEHESKIEL BAITANU.pdf'
  );

  assert.equal(reconciled.kategoriTerdeteksi, 'SK CPNS/PPPK');
  assert.equal(reconciled.statusKecocokan, 'Tidak Sesuai');
  assert.equal(reconciled.statusKepegawaianTertera, 'CPNS');
  assert.equal(reconciled.pangkatTertera, 'Penata Muda Tk. I');
  assert.equal(reconciled.tanggalLahirTertera, '');
  assert.match(reconciled.ringkasanValidator, /813\.3\/136\/BKPSDM\.KAB\.KPG\/2025/);
  assert.match(reconciled.catatanKecocokan, /TIDAK COCOK/);
  assert.ok(reconciled.poinValidasi.some((p) => p.includes('berbeda')));
  assert.deepEqual(reconciled.menuTerkait, getImpactedPandawaMenus('SK CPNS/PPPK'));
});

test('mapScanToEmployeePatch applies SK CPNS/PPPK fields without overwriting identity', () => {
  const cpnsScan: DocumentScanResult = {
    jenisDokumen: 'SK CPNS',
    kategoriTerdeteksi: 'SK CPNS/PPPK',
    nomorSurat: '813.3/136/BKPSDM.KAB.KPG/2025',
    tanggalSurat: '2025-04-28',
    tmtBerlaku: '2025-05-01',
    periodeBerakhir: '',
    namaTertera: 'YEHESKIEL BAITANU, S.Farm., Apt.',
    nipTertera: '199605222025061002',
    golonganTertera: 'III/b',
    jabatanTertera: 'Apoteker Ahli Pertama',
    unitKerjaTertera: 'Puskesmas Oesao',
    pendidikanTertera: 'S1 Profesi',
    jurusanTertera: 'Apoteker',
    gajiBaruTertera: 2903600,
    ringkasanValidator: 'SK CPNS terbaca lengkap.',
    statusKecocokan: 'Cocok',
    catatanKecocokan: 'Cocok',
    poinValidasi: [],
    saranPembaruan: {
      tanggalLahir: '1996-05-22',
      statusKepegawaian: 'CPNS',
      tmtCpns: '2025-05-01',
      golRuang: 'III/b',
      jabatan: 'Apoteker Ahli Pertama',
      tempatBertugas: 'Puskesmas Oesao',
      pendidikan: 'S1 Profesi',
      jurusan: 'Apoteker',
      gajiPokok: 2903600,
    },
    scannedAt: '2027-01-01T02:40:00.000Z',
  };

  const patch = mapScanToEmployeePatch(SAMPLE_EMP, cpnsScan);
  assert.equal(patch.nama, undefined);
  assert.equal(patch.nip, undefined);
  assert.equal(patch.statusKepegawaian, 'CPNS');
  assert.equal(patch.tmtCpns, '2025-05-01');
  assert.equal(patch.tanggalLahir, '1996-05-22');
  assert.equal(patch.golRuang, 'III/b');
  assert.equal(patch.pangkat, 'Penata Muda Tk. I');
  assert.equal(patch.jabatan, 'Apoteker Ahli Pertama');
  assert.equal(patch.tempatBertugas, 'Puskesmas Oesao');
  assert.equal(patch.pendidikan, 'S1 Profesi');
  assert.equal(patch.jurusan, 'Apoteker');
  assert.equal(patch.gajiPokok, 2903600);
});

test('getEmployeeDocumentStatusBadges returns Berkas Terverifikasi, Tidak Sesuai, and Perlu Verifikasi per category', () => {
  const badges = getEmployeeDocumentStatusBadges({
    ...SAMPLE_EMP,
    dokumenPendukung: [
      {
        id: 'd-sip',
        namaBerkas: 'SIP_YES.pdf',
        mimeType: 'application/pdf',
        ukuranByte: 1000,
        kategoriDokumen: 'STR/SIP',
        tanggalUnggah: '2027-01-01',
        scanResult: {
          jenisDokumen: 'SIP',
          kategoriTerdeteksi: 'STR/SIP',
          nomorSurat: '96/B.16a/31.73.07.1003.M01.SP.241/4/TM.09.74/e/2024',
          tanggalSurat: '2024-05-27',
          tmtBerlaku: '2024-05-27',
          periodeBerakhir: '2029-05-27',
          namaTertera: SAMPLE_EMP.nama,
          nipTertera: SAMPLE_EMP.nip,
          ringkasanValidator: 'Terverifikasi',
          statusKecocokan: 'Cocok',
          catatanKecocokan: 'Cocok',
          poinValidasi: [],
          scannedAt: '2027-01-01T00:00:00Z',
        },
      },
      {
        id: 'd-cpns',
        namaBerkas: 'SK_CPNS_LAIN.pdf',
        mimeType: 'application/pdf',
        ukuranByte: 1000,
        kategoriDokumen: 'SK CPNS/PPPK',
        tanggalUnggah: '2027-01-01',
        scanResult: {
          jenisDokumen: 'SK CPNS',
          kategoriTerdeteksi: 'SK CPNS/PPPK',
          nomorSurat: '813/01',
          tanggalSurat: '2025-05-01',
          tmtBerlaku: '2025-05-01',
          periodeBerakhir: '',
          namaTertera: 'ORANG LAIN',
          nipTertera: '199605222025061002',
          ringkasanValidator: 'Tidak cocok',
          statusKecocokan: 'Tidak Sesuai',
          catatanKecocokan: 'Beda NIP',
          poinValidasi: [],
          scannedAt: '2027-01-01T00:00:00Z',
        },
      },
      {
        id: 'd-kgb',
        namaBerkas: 'SK_KGB.pdf',
        mimeType: 'application/pdf',
        ukuranByte: 1000,
        kategoriDokumen: 'SK KGB',
        tanggalUnggah: '2027-01-01',
      },
    ],
  });

  const byCat = Object.fromEntries(badges.map((b) => [b.kategori, b]));
  assert.equal(byCat['STR/SIP']?.status, 'verified');
  assert.equal(byCat['STR/SIP']?.label, 'STR/SIP · Berkas Terverifikasi');
  assert.equal(byCat['SK CPNS/PPPK']?.status, 'mismatch');
  assert.equal(byCat['SK KGB']?.status, 'pending');
});

test('calculateDocumentDuration computes exact range duration and TMT-to-scan duration', () => {
  // Full range: exact 5 years
  const sipRange = calculateDocumentDuration('2024-05-27', '2029-05-27', '2026-12-31');
  assert.equal(sipRange?.mode, 'range');
  assert.equal(sipRange?.years, 5);
  assert.equal(sipRange?.months, 0);
  assert.equal(sipRange?.days, 0);
  assert.equal(sipRange?.label, '5 tahun');

  // Short range: 14 days
  const cutiRange = calculateDocumentDuration('2026-03-01', '2026-03-15', '2026-12-31');
  assert.equal(cutiRange?.mode, 'range');
  assert.equal(cutiRange?.label, '14 hari');

  // Same-day range: 1 day
  const oneDay = calculateDocumentDuration('2026-03-01', '2026-03-01', '2026-12-31');
  assert.equal(oneDay?.mode, 'range');
  assert.equal(oneDay?.label, '1 hari');
  assert.equal(oneDay?.totalDays, 1);

  // Month-end borrowing across February 2026 (28 days)
  const febSpan = calculateDocumentDuration('2026-01-31', '2026-03-01', '2026-12-31');
  assert.equal(febSpan?.totalDays, 29);
  assert.equal(febSpan?.label, '29 hari');

  // TMT only: elapsed up to scan date
  const sinceTmt = calculateDocumentDuration('2025-05-01', '', '2026-12-31T10:00:00.000Z');
  assert.equal(sinceTmt?.mode, 'since_tmt');
  assert.equal(sinceTmt?.endDateIso, '2026-12-31');
  assert.equal(sinceTmt?.label, '1 tahun 7 bulan 30 hari');

  // Future TMT relative to scan date
  const futureTmt = calculateDocumentDuration('2027-02-01', '', '2026-12-31');
  assert.equal(futureTmt?.mode, 'future');
  assert.match(futureTmt?.label || '', /^Belum berjalan/);

  // Reversed range
  const invalidRange = calculateDocumentDuration('2026-05-10', '2026-05-01', '2026-12-31');
  assert.equal(invalidRange?.mode, 'invalid');
});

test('reconcileScanResultWithEmployee populates lamaTertera and validation point automatically', () => {
  const reconciled = reconcileScanResultWithEmployee(
    SAMPLE_EMP,
    {
      jenisDokumen: 'SK CPNS',
      kategoriTerdeteksi: 'SK CPNS/PPPK',
      nomorSurat: '813.3/136/BKPSDM.KAB.KPG/2025',
      tanggalSurat: '2025-04-28',
      tmtBerlaku: '2025-05-01',
      periodeBerakhir: '',
      namaTertera: SAMPLE_EMP.nama,
      nipTertera: SAMPLE_EMP.nip,
      ringkasanValidator: 'SK CPNS terverifikasi.',
      statusKecocokan: 'Cocok',
      catatanKecocokan: 'Cocok',
      poinValidasi: [],
      scannedAt: '2026-12-31T11:00:00.000Z',
    },
    'SK CPNS.pdf'
  );
  assert.equal(reconciled.lamaTertera, '1 tahun 7 bulan 30 hari');
  assert.ok(reconciled.poinValidasi.some((p) => p.includes('Lama: 1 tahun 7 bulan 30 hari')));
});

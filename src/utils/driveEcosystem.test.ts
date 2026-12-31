import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveFolderSpec,
  extractDriveFileId,
  getDocumentBadgeSummary,
  isValidDriveUrl,
  mapScanToEmployeePatch,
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

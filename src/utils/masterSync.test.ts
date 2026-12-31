import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileStateWithMasterEmployees } from './masterSync.ts';
import { buildEarlyWarnings } from './calculations.ts';
import type { CutiRecord, Employee, KgbSyncRecord, KpLog, MutasiRecord } from '../types/index.ts';

function makeEmp(overrides: Partial<Employee> & { id: string; nama: string; nip: string }): Employee {
  return {
    no: 1,
    tanggalLahir: '1990-05-10',
    jenisKelamin: 'L',
    pangkat: 'Penata',
    golRuang: 'III/c',
    jabatan: 'Perawat Ahli Pertama',
    pendidikan: 'S1',
    jurusan: 'Keperawatan',
    tmtCpns: '2016-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: '',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2024-04-01',
    strBerlakuSampai: '2029-01-01',
    kontrakBerakhir: '',
    gajiPokok: 3500000,
    telepon: '',
    ...overrides,
  };
}

test('reconcileStateWithMasterEmployees removes orphan records across Cuti, Mutasi, KP, and KGB', () => {
  const emp = makeEmp({ id: 'emp-1', nama: 'Yosef Baru, S.Kep', nip: '199005102016031001' });

  const cuti: CutiRecord[] = [
    {
      id: 'c-valid',
      employeeId: 'emp-1',
      namaPegawai: 'Yosef Lama',
      nip: '000',
      unit: 'Puskesmas Baun',
      jenisCuti: 'Tahunan',
      tanggalMulai: '2027-01-10',
      tanggalSelesai: '2027-01-12',
      jumlahHariKerja: 3,
      alasan: 'Keluarga',
      status: 'Menunggu Atasan',
      tanggalPengajuan: '2026-12-28',
    },
    {
      id: 'c-orphan',
      employeeId: 'emp-deleted',
      namaPegawai: 'Pegawai Hantu',
      nip: '198001012000011999',
      unit: 'Puskesmas Tarus',
      jenisCuti: 'Tahunan',
      tanggalMulai: '2027-01-10',
      tanggalSelesai: '2027-01-11',
      jumlahHariKerja: 2,
      alasan: 'Uji',
      status: 'Menunggu Kasubag',
      tanggalPengajuan: '2026-12-28',
    },
  ];

  const mutasi: MutasiRecord[] = [
    {
      id: 'm-valid',
      employeeId: 'emp-1',
      namaPegawai: 'Yosef Lama',
      nip: '000',
      jenis: 'SPPT',
      unitAsal: 'Puskesmas Baun',
      unitTujuan: 'Puskesmas Oepoli',
      jabatanBaru: 'Perawat Ahli Pertama',
      nomorSk: '800/1/2026',
      tmtSk: '2027-02-01',
      status: 'Menunggu Persetujuan',
      catatan: '',
    },
    {
      id: 'm-orphan',
      employeeId: 'emp-gone',
      namaPegawai: 'Hantu Mutasi',
      nip: '198501012010011999',
      jenis: 'SPPT',
      unitAsal: 'Puskesmas Tarus',
      unitTujuan: 'Puskesmas Akle',
      jabatanBaru: 'Bidan',
      nomorSk: '800/2/2026',
      tmtSk: '2027-02-01',
      status: 'Draf',
      catatan: '',
    },
  ];

  const kp: KpLog[] = [
    {
      id: 'kp-valid',
      employeeId: 'emp-1',
      namaPegawai: 'Yosef Lama',
      nip: '000',
      golLama: 'III/b',
      golBaru: 'III/c',
      pangkatBaru: 'Penata',
      nomorSk: '823/1/2024',
      tmtSk: '2024-04-01',
      status: 'SK Diterbitkan',
    },
    {
      id: 'kp-orphan',
      employeeId: 'emp-gone',
      namaPegawai: 'Hantu KP',
      nip: '197001011990011999',
      golLama: 'III/c',
      golBaru: 'III/d',
      pangkatBaru: 'Penata Tk. I',
      nomorSk: '823/2/2024',
      tmtSk: '2024-04-01',
      status: 'SK Diterbitkan',
    },
  ];

  const kgb: KgbSyncRecord[] = [
    {
      id: 'kgb-valid',
      employeeId: 'emp-1',
      nomorNota: '822/1',
      tanggalNota: '2026-12-01',
      tmtKgbBaru: '2027-03-01',
      gajiLama: 3500000,
      gajiBaru: 3610000,
      status: 'Diajukan Keuangan',
    },
    {
      id: 'kgb-orphan',
      employeeId: 'emp-gone',
      nomorNota: '822/2',
      tanggalNota: '2026-12-01',
      tmtKgbBaru: '2027-03-01',
      gajiLama: 3000000,
      gajiBaru: 3100000,
      status: 'Diajukan Keuangan',
    },
  ];

  const res = reconcileStateWithMasterEmployees({
    employees: [emp],
    cutiRecords: cuti,
    mutasiRecords: mutasi,
    kpLogs: kp,
    kgbRecords: kgb,
  });

  assert.equal(res.changed, true);
  assert.equal(res.removedCount, 4);
  assert.deepEqual(res.cutiRecords.map((r) => r.id), ['c-valid']);
  assert.equal(res.cutiRecords[0].namaPegawai, 'Yosef Baru, S.Kep');
  assert.equal(res.cutiRecords[0].nip, '199005102016031001');
  assert.equal(res.cutiRecords[0].unit, 'Puskesmas Tarus');

  assert.deepEqual(res.mutasiRecords.map((r) => r.id), ['m-valid']);
  assert.equal(res.mutasiRecords[0].namaPegawai, 'Yosef Baru, S.Kep');
  assert.equal(res.mutasiRecords[0].unitAsal, 'Puskesmas Tarus');

  assert.deepEqual(res.kpLogs.map((r) => r.id), ['kp-valid']);
  assert.equal(res.kpLogs[0].namaPegawai, 'Yosef Baru, S.Kep');

  assert.deepEqual(res.kgbRecords.map((r) => r.id), ['kgb-valid']);
});

test('reconcileStateWithMasterEmployees re-links records by exact NIP after re-import with new IDs', () => {
  const reimported = makeEmp({
    id: 'emp-excel-99',
    nama: 'Maria Kase, S.Gz',
    nip: '199111292019032018',
    tempatBertugas: 'Bidang Kesehatan Masyarakat',
  });

  const res = reconcileStateWithMasterEmployees({
    employees: [reimported],
    cutiRecords: [
      {
        id: 'c-old',
        employeeId: 'emp-old-10',
        namaPegawai: 'Maria Kase',
        nip: '19911129 201903 2 018',
        unit: 'Puskesmas Tarus',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2027-01-15',
        tanggalSelesai: '2027-01-16',
        jumlahHariKerja: 2,
        alasan: 'Cuti',
        status: 'Menunggu Atasan',
        tanggalPengajuan: '2026-12-28',
      },
    ],
    mutasiRecords: [],
    kpLogs: [],
    kgbRecords: [],
  });

  assert.equal(res.removedCount, 0);
  assert.equal(res.cutiRecords.length, 1);
  assert.equal(res.cutiRecords[0].employeeId, 'emp-excel-99');
  assert.equal(res.cutiRecords[0].namaPegawai, 'Maria Kase, S.Gz');
  assert.equal(res.cutiRecords[0].nip, '199111292019032018');
});

test('reconcileStateWithMasterEmployees preserves historical unit on finalized Cuti and published SK Mutasi', () => {
  const movedEmp = makeEmp({
    id: 'emp-1',
    nama: 'Agus Baru',
    nip: '199005102016031001',
    tempatBertugas: 'Puskesmas Oepoli',
  });

  const res = reconcileStateWithMasterEmployees({
    employees: [movedEmp],
    cutiRecords: [
      {
        id: 'c-done',
        employeeId: 'emp-1',
        namaPegawai: 'Agus Lama',
        nip: '199005102016031001',
        unit: 'Puskesmas Tarus',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2026-06-01',
        tanggalSelesai: '2026-06-02',
        jumlahHariKerja: 2,
        alasan: 'Selesai',
        status: 'Disetujui',
        tanggalPengajuan: '2026-05-20',
      },
    ],
    mutasiRecords: [
      {
        id: 'm-done',
        employeeId: 'emp-1',
        namaPegawai: 'Agus Lama',
        nip: '199005102016031001',
        jenis: 'SPPT',
        unitAsal: 'Puskesmas Tarus',
        unitTujuan: 'Puskesmas Oepoli',
        jabatanBaru: 'Perawat Ahli Pertama',
        nomorSk: '800/SK/2026',
        tmtSk: '2026-10-01',
        status: 'SK Diterbitkan',
        catatan: '',
      },
    ],
    kpLogs: [],
    kgbRecords: [],
  });

  assert.equal(res.cutiRecords[0].namaPegawai, 'Agus Baru');
  assert.equal(res.cutiRecords[0].unit, 'Puskesmas Tarus');
  assert.equal(res.mutasiRecords[0].namaPegawai, 'Agus Baru');
  assert.equal(res.mutasiRecords[0].unitAsal, 'Puskesmas Tarus');
});

test('buildEarlyWarnings excludes orphan Cuti/Mutasi and displays live Master Pegawai names', () => {
  const emp = makeEmp({ id: 'emp-1', nama: 'Nama Resmi Terbaru', nip: '199005102016031001' });
  const warnings = buildEarlyWarnings(
    [emp],
    [
      {
        id: 'c1',
        employeeId: 'emp-1',
        namaPegawai: 'Nama Lama',
        nip: '111',
        unit: 'Unit Lama',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2027-01-05',
        tanggalSelesai: '2027-01-06',
        jumlahHariKerja: 2,
        alasan: '',
        status: 'Menunggu Atasan',
        tanggalPengajuan: '2026-12-28',
      },
      {
        id: 'c-ghost',
        employeeId: 'emp-ghost',
        namaPegawai: 'Nama Hantu',
        nip: '999',
        unit: 'Puskesmas Tarus',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2027-01-05',
        tanggalSelesai: '2027-01-06',
        jumlahHariKerja: 2,
        alasan: '',
        status: 'Menunggu Kasubag',
        tanggalPengajuan: '2026-12-28',
      },
    ],
    [
      {
        id: 'm-ghost',
        employeeId: 'emp-ghost-2',
        namaPegawai: 'Hantu Mutasi',
        nip: '888',
        jenis: 'SPPT',
        unitAsal: 'Puskesmas Tarus',
        unitTujuan: 'Puskesmas Oepoli',
        jabatanBaru: 'Perawat',
        nomorSk: '123',
        tmtSk: '2027-01-10',
        status: 'Menunggu Persetujuan',
        catatan: '',
      },
    ],
    '2026-12-29'
  );

  const cutiMutasi = warnings.filter((w) => w.jenis === 'CUTI_MUTASI');
  assert.equal(cutiMutasi.length, 1);
  assert.equal(cutiMutasi[0].nama, 'Nama Resmi Terbaru');
  assert.equal(cutiMutasi[0].nip, '199005102016031001');
  assert.equal(cutiMutasi[0].unit, 'Puskesmas Tarus');
});

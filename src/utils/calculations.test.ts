import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEarlyWarnings,
  calculateKgbSalary,
  calculateRemainingAnnualLeave,
  computeAbkRows,
  countWorkingDays,
  findDuplicateEmployeeIds,
  generateSpptRecommendations,
  getBupDate,
  getNextGolongan,
  getNextKgbDate,
  isTubelActive,
  parseUniversalDate,
} from './calculations';
import { AbkPosition, CutiRecord, Employee } from '../types';

function makeEmp(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'e1',
    no: 1,
    nama: 'Budi Santoso',
    tanggalLahir: '1985-05-15',
    jenisKelamin: 'L',
    nip: '198505152010011001',
    pangkat: 'Penata',
    golRuang: 'III/c',
    jabatan: 'Perawat Mahir',
    pendidikan: 'D3',
    jurusan: 'Keperawatan',
    tmtCpns: '2010-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: '',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-01-15',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '2028-05-15',
    kontrakBerakhir: '',
    gajiPokok: 3500000,
    telepon: '',
    ...overrides,
  };
}

test('parseUniversalDate parses ISO, DMY, Indonesian text, and Excel serial dates', () => {
  assert.equal(parseUniversalDate('2026-12-29'), '2026-12-29');
  assert.equal(parseUniversalDate('14/08/1990'), '1990-08-14');
  assert.equal(parseUniversalDate('5-3-1988'), '1988-03-05');
  assert.equal(parseUniversalDate('14 Agustus 1990'), '1990-08-14');
  assert.equal(parseUniversalDate('01 Des 2024'), '2024-12-01');
  // Excel serial 44927 = 2023-01-01
  assert.equal(parseUniversalDate(44927), '2023-01-01');
  assert.equal(parseUniversalDate('-'), '');
});

test('getBupDate computes 1st day of following month after reaching BUP 58/60', () => {
  assert.equal(getBupDate(makeEmp({ tanggalLahir: '1968-05-15', bupAge: 58 })), '2026-06-01');
  assert.equal(getBupDate(makeEmp({ tanggalLahir: '1967-12-20', bupAge: 60 })), '2028-01-01');
});

test('isTubelActive excludes employees actively studying on cut-off date', () => {
  const emp = makeEmp({ tubelMulai: '2025-09-01', tubelSelesai: '2027-08-31' });
  assert.equal(isTubelActive(emp, '2026-12-29'), true);
  assert.equal(isTubelActive(emp, '2025-08-31'), false);
  assert.equal(isTubelActive(emp, '2027-09-01'), false);
});

test('computeAbkRows excludes active Tubel from Eksisting Aktif (B)', () => {
  const positions: AbkPosition[] = [
    {
      id: 'p1',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Perawat Mahir',
      kelasJabatan: 7,
      standarAbk: 2,
      kuotaKemenkes: 2,
      usulanFormasi: 1,
    },
  ];
  const employees = [
    makeEmp({ id: 'a1' }),
    makeEmp({ id: 'a2', nip: '198605152010011002', tubelMulai: '2025-09-01', tubelSelesai: '2027-08-31' }),
  ];

  const rows = computeAbkRows(positions, employees, '2026-12-29');
  assert.equal(rows[0].eksistingAktif, 1);
  assert.equal(rows[0].jumlahTubel, 1);
  assert.equal(rows[0].selisih, -1); // 1 - 2
});

test('generateSpptRecommendations matches surplus unit to deficit unit for same Jabatan', () => {
  const positions: AbkPosition[] = [
    { id: '1', unitId: 'u1', unitName: 'Puskesmas Tarus', cluster: 'PUSKESMAS', jabatan: 'Perawat Mahir', kelasJabatan: 7, standarAbk: 1, kuotaKemenkes: 1, usulanFormasi: 0 },
    { id: '2', unitId: 'u2', unitName: 'Puskesmas Oepoli', cluster: 'PUSKESMAS', jabatan: 'Perawat Mahir', kelasJabatan: 7, standarAbk: 2, kuotaKemenkes: 2, usulanFormasi: 1 },
  ];
  const employees = [
    makeEmp({ id: '1', nip: '1', tempatBertugas: 'Puskesmas Tarus' }),
    makeEmp({ id: '2', nip: '2', tempatBertugas: 'Puskesmas Tarus' }),
    makeEmp({ id: '3', nip: '3', tempatBertugas: 'Puskesmas Tarus' }),
    makeEmp({ id: '4', nip: '4', tempatBertugas: 'Puskesmas Oepoli' }),
  ];
  const computed = computeAbkRows(positions, employees, '2026-12-29');
  const recs = generateSpptRecommendations(computed);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].dariUnit, 'Puskesmas Tarus');
  assert.equal(recs[0].keUnit, 'Puskesmas Oepoli');
  assert.equal(recs[0].rekomendasiJumlah, 1);
});

test('KGB, KP progression, leave balance, working days, and duplicate detection work', () => {
  assert.equal(getNextKgbDate(makeEmp({ tmtKgbTerakhir: '2025-01-15' })), '2027-01-15');
  assert.equal(getNextGolongan('III/c'), 'III/d');
  assert.equal(getNextGolongan('IV/e'), null);
  assert.ok(calculateKgbSalary('III/c', 3500000) > 3500000);

  // 2026-12-28 (Mon) to 2027-01-01 (Fri) = 5 working days
  assert.equal(countWorkingDays('2026-12-28', '2027-01-01'), 5);

  const cuti: CutiRecord[] = [
    {
      id: 'c1',
      employeeId: 'e1',
      namaPegawai: 'Budi',
      nip: '123',
      unit: 'Tarus',
      jenisCuti: 'Tahunan',
      tanggalMulai: '2026-04-01',
      tanggalSelesai: '2026-04-03',
      jumlahHariKerja: 3,
      alasan: 'Urusan',
      status: 'Disetujui',
      tanggalPengajuan: '2026-03-20',
    },
    {
      id: 'c2',
      employeeId: 'e1',
      namaPegawai: 'Budi',
      nip: '123',
      unit: 'Tarus',
      jenisCuti: 'Tahunan',
      tanggalMulai: '2026-05-01',
      tanggalSelesai: '2026-05-02',
      jumlahHariKerja: 2,
      alasan: 'Ditolak',
      status: 'Ditolak',
      tanggalPengajuan: '2026-04-20',
    },
  ];
  assert.equal(calculateRemainingAnnualLeave('e1', cuti, 2026), 9);

  const dupIds = findDuplicateEmployeeIds([
    makeEmp({ id: '1', nip: '198505152010011001' }),
    makeEmp({ id: '2', nip: '198505152010011001' }),
  ]);
  assert.deepEqual(dupIds, ['2']);

  const warnings = buildEarlyWarnings(
    [makeEmp({ id: 'w1', tmtKgbTerakhir: '2025-01-15' })],
    [],
    [],
    '2026-12-29'
  );
  assert.ok(warnings.some((w) => w.jenis === 'KGB' && w.employeeId === 'w1'));
});

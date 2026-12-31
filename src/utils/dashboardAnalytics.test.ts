import test from 'node:test';
import assert from 'node:assert/strict';
import { Employee, EarlyWarningItem } from '../types';
import { ComputedAbkRow } from './calculations';
import {
  computeAgeBracketBreakdown,
  computeClusterDistribution,
  computeEducationBreakdown,
  computeMonthlyPayrollSummary,
  computeWarningBreakdown,
} from './dashboardAnalytics';

function makeEmp(partial: Partial<Employee>): Employee {
  return {
    id: 'e-1',
    no: 1,
    nama: 'Pegawai Uji',
    tanggalLahir: '1990-05-10',
    jenisKelamin: 'L',
    nip: '199005102019031001',
    pangkat: 'Penata Muda',
    golRuang: 'III/a',
    jabatan: 'Perawat Ahli Pertama',
    pendidikan: 'S1',
    jurusan: 'Keperawatan',
    tmtCpns: '2019-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: '',
    statusKepegawaian: 'PNS',
    gajiPokok: 3000000,
    tmtKgbTerakhir: '2024-03-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    telepon: '',
    bupAge: 58,
    ...partial,
  };
}

test('computeClusterDistribution excludes active Tubel and computes ABK fill rate per cluster', () => {
  const employees: Employee[] = [
    makeEmp({ id: '1', tempatBertugas: 'Sekretariat (Umum dan Kepegawaian)' }),
    makeEmp({ id: '2', tempatBertugas: 'UPTD Labkesda Kabupaten Kupang' }),
    makeEmp({
      id: '3',
      tempatBertugas: 'Puskesmas Tarus',
      tubelMulai: '2025-09-01',
      tubelSelesai: '2027-08-31',
    }),
    makeEmp({ id: '4', tempatBertugas: 'Puskesmas Tarus' }),
  ];

  const abkRows: ComputedAbkRow[] = [
    {
      id: 'abk-1',
      unitId: 'dinkes-umpeg',
      unitName: 'Sekretariat (Umum dan Kepegawaian)',
      cluster: 'DINKES',
      jabatan: 'Analis SDM',
      kelasJabatan: 7,
      standarAbk: 2,
      kuotaKemenkes: 0,
      usulanFormasi: 1,
      eksistingAktif: 1,
      jumlahTubel: 0,
      akanPensiun1Tahun: 0,
      selisih: -1,
      fillRate: 50,
      statusAbk: 'Kurang',
      occupants: [],
      tubelOccupants: [],
    },
    {
      id: 'abk-2',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Perawat Ahli Pertama',
      kelasJabatan: 8,
      standarAbk: 4,
      kuotaKemenkes: 0,
      usulanFormasi: 3,
      eksistingAktif: 1,
      jumlahTubel: 1,
      akanPensiun1Tahun: 0,
      selisih: -3,
      fillRate: 25,
      statusAbk: 'Kurang',
      occupants: [],
      tubelOccupants: [],
    },
  ];

  const result = computeClusterDistribution(employees, abkRows, '2026-12-29');
  assert.equal(result.length, 3);
  assert.deepEqual(result[0], {
    key: 'DINKES',
    label: 'Dinkes Induk',
    pegawaiAktif: 1,
    pegawaiTubel: 0,
    standarAbk: 2,
    fillRate: 50,
  });
  assert.deepEqual(result[1], {
    key: 'LABKESDA',
    label: 'UPTD Labkesda',
    pegawaiAktif: 1,
    pegawaiTubel: 0,
    standarAbk: 0,
    fillRate: 0,
  });
  assert.deepEqual(result[2], {
    key: 'PUSKESMAS',
    label: '26 Puskesmas',
    pegawaiAktif: 1,
    pegawaiTubel: 1,
    standarAbk: 4,
    fillRate: 25,
  });
});

test('computeEducationBreakdown and computeAgeBracketBreakdown categorize employees accurately', () => {
  const employees: Employee[] = [
    makeEmp({ id: '1', pendidikan: 'S2', tanggalLahir: '1967-01-10' }),
    makeEmp({ id: '2', pendidikan: 'S1 Profesi', tanggalLahir: '1999-03-01' }),
    makeEmp({ id: '3', pendidikan: 'D3', tanggalLahir: '1988-06-15' }),
    makeEmp({ id: '4', pendidikan: 'SMA', tanggalLahir: '1972-11-20' }),
  ];

  const edu = computeEducationBreakdown(employees);
  assert.equal(edu[0].count, 1); // S2/S3/Spesialis
  assert.equal(edu[1].count, 1); // S1/D4/Profesi
  assert.equal(edu[2].count, 1); // D3
  assert.equal(edu[3].count, 1); // SMA/D1-D2

  const ages = computeAgeBracketBreakdown(employees, '2026-12-29');
  assert.deepEqual(
    ages.map((b) => [b.label, b.count]),
    [
      ['< 30 th', 1], // 1999 -> 27
      ['30–39 th', 1], // 1988 -> 38
      ['40–49 th', 0],
      ['50–57 th', 1], // 1972 -> 54
      ['≥ 58 th', 1], // 1967 -> 59
    ]
  );
});

test('computeWarningBreakdown and computeMonthlyPayrollSummary aggregate domain counts and payroll cleanly', () => {
  const warnings: EarlyWarningItem[] = [
    {
      id: 'w1',
      employeeId: 'e1',
      nama: 'A',
      nip: '1',
      unit: 'Puskesmas Tarus',
      jenis: 'KGB',
      labelJenis: 'KGB 2 Tahunan',
      jatuhTempo: '2026-01-01',
      sisaHari: -10,
      status: 'Terlambat',
      detail: '',
      actionTarget: 'keuangan',
    },
    {
      id: 'w2',
      employeeId: 'e2',
      nama: 'B',
      nip: '2',
      unit: 'Puskesmas Tarus',
      jenis: 'KGB',
      labelJenis: 'KGB 2 Tahunan',
      jatuhTempo: '2027-01-10',
      sisaHari: 12,
      status: 'Kritis',
      detail: '',
      actionTarget: 'keuangan',
    },
    {
      id: 'w3',
      employeeId: 'e3',
      nama: 'C',
      nip: '3',
      unit: 'Puskesmas Oesao',
      jenis: 'CUTI_MUTASI',
      labelJenis: 'Cuti Tahunan',
      jatuhTempo: '2027-01-20',
      sisaHari: 22,
      status: 'Menunggu',
      detail: '',
      actionTarget: 'layanan',
    },
  ];

  const stats = computeWarningBreakdown(warnings);
  const kgb = stats.find((s) => s.jenis === 'KGB');
  assert.deepEqual(kgb, {
    jenis: 'KGB',
    label: 'KGB 2 Tahunan',
    terlambat: 1,
    kritis: 1,
    segeraAtauMenunggu: 0,
    total: 2,
  });

  const payroll = computeMonthlyPayrollSummary([
    makeEmp({ statusKepegawaian: 'PNS', gajiPokok: 4000000 }),
    makeEmp({ statusKepegawaian: 'PPPK', gajiPokok: 3200000 }),
    makeEmp({ statusKepegawaian: 'Non-ASN', gajiPokok: 1800000 }),
  ]);
  assert.equal(payroll.totalBulanan, 9000000);
  assert.equal(payroll.rataRataPerPegawai, 3000000);
  assert.equal(payroll.groups[0].totalGajiPokok, 4000000);
  assert.equal(payroll.groups[1].totalGajiPokok, 3200000);
  assert.equal(payroll.groups[2].totalGajiPokok, 1800000);
});

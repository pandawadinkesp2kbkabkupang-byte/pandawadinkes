import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateTopAbkDeficits,
  applyJabatanRenameToEmployees,
  buildEarlyWarnings,
  calculateKgbSalary,
  calculateRemainingAnnualLeave,
  computeAbkRows,
  computeFillRate,
  computeUsulanFormasi,
  countWorkingDays,
  findDuplicateEmployeeIds,
  generateSpptRecommendations,
  getBupDate,
  getEmployeeCluster,
  getNextGolongan,
  getNextKgbDate,
  isTubelActive,
  normalizeJabatan,
  parseUniversalDate,
  reconcileAbkPositionsWithEmployees,
  resolveKelasJabatan,
  sortDuk,
} from './calculations';
import { buildUnifiedJabatanOptions } from '../data/jabatanCatalog';
import { normalizeStoredEmployee } from './storage';
import { AbkPosition, CutiRecord, Employee } from '../types';
import {
  canAccessSection,
  canDeleteAllEmployees,
  canDeleteEmployees,
  canEditAbk,
} from './rbac';
import { auditEmployeeData } from './dataAudit';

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

test('normalizeJabatan strips JF prefixes and matches ABK positions accurately', () => {
  assert.equal(normalizeJabatan('JF Perawat Mahir'), normalizeJabatan('Perawat Mahir'));
  assert.equal(normalizeJabatan('JF. Bidan Terampil'), normalizeJabatan('Bidan Terampil'));
  assert.equal(
    normalizeJabatan('Jabatan Fungsional Dokter Ahli Muda'),
    normalizeJabatan('Dokter Ahli Muda')
  );

  const positions: AbkPosition[] = [
    {
      id: 'jf1',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Perawat Mahir',
      kelasJabatan: 7,
      standarAbk: 4,
      kuotaKemenkes: 1,
      usulanFormasi: 99, // Must be overridden by locked formula
    },
  ];
  const employees = [makeEmp({ id: 'e-jf', jabatan: 'JF Perawat Mahir' })];
  const rows = computeAbkRows(positions, employees, '2026-12-29');
  assert.equal(rows[0].eksistingAktif, 1);
  assert.equal(rows[0].selisih, -3);
  assert.equal(rows[0].fillRate, 25);
  assert.equal(rows[0].statusAbk, 'Kurang');
  assert.equal(rows[0].usulanFormasi, 2); // max(0, |−3| − 1)
});

test('computeFillRate and computeUsulanFormasi follow locked official formulas', () => {
  assert.equal(computeFillRate(101, 216), 46.8);
  assert.equal(computeFillRate(5, 0), 0);
  assert.equal(computeUsulanFormasi(-3, 1), 2);
  assert.equal(computeUsulanFormasi(-1, 3), 0);
  assert.equal(computeUsulanFormasi(2, 1), 0);
  assert.equal(computeUsulanFormasi(0, 0), 0);
});


test('STR early warning triggers strictly at H-90 threshold', () => {
  // Cut-off: 2026-12-29
  // 85 days later = 2027-03-24 -> included
  // 105 days later = 2027-04-13 -> excluded
  const wIncluded = buildEarlyWarnings(
    [makeEmp({ id: 'str-in', strBerlakuSampai: '2027-03-24', tmtKgbTerakhir: '2026-12-01', tmtPangkatTerakhir: '2026-12-01' })],
    [],
    [],
    '2026-12-29'
  );
  const wExcluded = buildEarlyWarnings(
    [makeEmp({ id: 'str-out', strBerlakuSampai: '2027-04-13', tmtKgbTerakhir: '2026-12-01', tmtPangkatTerakhir: '2026-12-01' })],
    [],
    [],
    '2026-12-29'
  );
  assert.ok(wIncluded.some((w) => w.jenis === 'STR' && w.employeeId === 'str-in'));
  assert.ok(!wExcluded.some((w) => w.jenis === 'STR' && w.employeeId === 'str-out'));
});

test('RBAC restricts non-superadmin accounts from sensitive menus and delete actions', () => {
  assert.equal(canAccessSection('super_admin', 'pengaturan'), true);
  assert.equal(canDeleteAllEmployees('super_admin'), true);
  assert.equal(canDeleteEmployees('super_admin'), true);

  assert.equal(canAccessSection('admin_kepegawaian', 'pegawai'), true);
  assert.equal(canAccessSection('admin_kepegawaian', 'keuangan'), false);
  assert.equal(canAccessSection('admin_kepegawaian', 'pengaturan'), false);
  assert.equal(canDeleteEmployees('admin_kepegawaian'), false);
  assert.equal(canDeleteAllEmployees('admin_kepegawaian'), false);

  assert.equal(canAccessSection('keuangan', 'keuangan'), true);
  assert.equal(canAccessSection('keuangan', 'pegawai'), false);
  assert.equal(canAccessSection('keuangan', 'abk'), false);
  assert.equal(canAccessSection('keuangan', 'layanan'), false);
  assert.equal(canAccessSection('keuangan', 'pengaturan'), false);

  assert.equal(canAccessSection('pimpinan', 'dashboard'), true);
  assert.equal(canAccessSection('pimpinan', 'abk'), true);
  assert.equal(canEditAbk('pimpinan'), false);
  assert.equal(canAccessSection('pimpinan', 'pegawai'), false);
  assert.equal(canAccessSection('pimpinan', 'pengaturan'), false);
});

test('auditEmployeeData detects duplicate NIP, format error, unknown unit, missing STR/PPPK, and bad dates', () => {
  const officialUnits = ['Puskesmas Tarus', 'UPTD Labkesda Kabupaten Kupang'];

  // Clean record -> 100% health score
  const cleanReport = auditEmployeeData([makeEmp()], officialUnits, '2026-12-29');
  assert.equal(cleanReport.healthScore, 100);
  assert.equal(cleanReport.anomalies.length, 0);

  // Dirty batch covering all major anomaly types
  const dirtyReport = auditEmployeeData(
    [
      makeEmp({ id: 'd1', nip: '198505152010011001' }),
      makeEmp({ id: 'd2', nip: '198505152010011001' }), // duplicate NIP
      makeEmp({ id: 'd3', nip: '12345', statusKepegawaian: 'PNS' }), // bad 18-digit format
      makeEmp({ id: 'd4', nip: '199001012020012001', tempatBertugas: 'Puskesmas Fiktif' }), // unknown unit
      makeEmp({ id: 'd5', nip: '199203042022012002', statusKepegawaian: 'PPPK', kontrakBerakhir: '', strBerlakuSampai: '' }), // missing PPPK contract & Nakes STR
      makeEmp({ id: 'd6', nip: '201501012020011001', tanggalLahir: '2015-01-01', tmtCpns: '2020-01-01' }), // impossible age/TMT
    ],
    officialUnits,
    '2026-12-29'
  );

  const codes = new Set(dirtyReport.anomalies.map((a) => a.code));
  assert.ok(codes.has('DUPLIKAT_NIP'));
  assert.ok(codes.has('FORMAT_NIP'));
  assert.ok(codes.has('UNIT_TIDAK_RESMI'));
  assert.ok(codes.has('KONTRAK_PPPK_KOSONG'));
  assert.ok(codes.has('STR_KOSONG_NAKES'));
  assert.ok(codes.has('TANGGAL_TIDAK_WAJAR'));
  assert.ok(dirtyReport.healthScore < 100);
  assert.equal(dirtyReport.cleanEmployees, 0);
});

test('Master Pegawai Jabatan edits auto-sync to Peta Jabatan ABK and rename propagates two-way', () => {
  const basePositions: AbkPosition[] = [
    {
      id: 'abk-pkm-tarus-prw',
      unitId: 'pkm-tarus',
      unitName: 'Puskesmas Tarus',
      cluster: 'PUSKESMAS',
      jabatan: 'Perawat Mahir',
      kelasJabatan: 7,
      standarAbk: 2,
      kuotaKemenkes: 1,
      usulanFormasi: 1,
    },
  ];
  const employees = [
    makeEmp({ id: 'e1', tempatBertugas: 'Puskesmas Tarus', jabatan: 'Perawat Ahli Pertama' }),
    makeEmp({ id: 'e2', nip: '198801012015032001', tempatBertugas: 'Puskesmas Tarus', jabatan: 'JF Perawat Mahir' }),
  ];

  // 1. reconcileAbkPositionsWithEmployees adds the newly edited Jabatan once with a Firestore-safe ID
  const rec = reconcileAbkPositionsWithEmployees(basePositions, employees, [
    { id: 'pkm-tarus', name: 'Puskesmas Tarus', cluster: 'PUSKESMAS' },
  ]);
  assert.equal(rec.added.length, 1);
  assert.equal(rec.added[0].jabatan, 'Perawat Ahli Pertama');
  assert.equal(rec.added[0].unitId, 'pkm-tarus');
  assert.match(rec.added[0].id, /^[a-zA-Z0-9_-]+$/);

  // 2. computeAbkRows surfaces the edited Jabatan automatically even on un-reconciled arrays
  const rows = computeAbkRows(basePositions, employees, '2026-12-29');
  const firstRow = rows.find((r) => r.jabatan === 'Perawat Ahli Pertama');
  assert.ok(firstRow);
  assert.equal(firstRow.eksistingAktif, 1);
  assert.equal(firstRow.isAutoSynced, true);

  // 3. applyJabatanRenameToEmployees syncs Peta Jabatan rename back to Master Pegawai
  const renamed = applyJabatanRenameToEmployees(
    employees,
    'Puskesmas Tarus',
    'Perawat Ahli Pertama',
    'Perawat Ahli Muda'
  );
  assert.equal(renamed.updated.length, 1);
  assert.equal(renamed.employees[0].jabatan, 'Perawat Ahli Muda');
  assert.equal(renamed.employees[1].jabatan, 'JF Perawat Mahir');
});

test('resolveKelasJabatan and reconcileAbkPositionsWithEmployees use official Kepbup 652 KL', () => {
  assert.equal(resolveKelasJabatan('Statistisi Ahli Pertama', 'Dinas Kesehatan'), 8);
  assert.equal(resolveKelasJabatan('Statistisi Ahli Muda', 'Dinas Kesehatan'), 9);
  assert.equal(resolveKelasJabatan('Perawat Ahli Pertama', 'Puskesmas Tarus'), 8);
  assert.equal(resolveKelasJabatan('Dokter Ahli Muda', 'Puskesmas Tarus'), 10);

  const rec = reconcileAbkPositionsWithEmployees(
    [],
    [
      makeEmp({ id: 's1', tempatBertugas: 'Dinas Kesehatan', jabatan: 'Statistisi Ahli Pertama' }),
      makeEmp({ id: 'p1', nip: '199101012020122001', tempatBertugas: 'Puskesmas Tarus', jabatan: 'Psikolog Klinis Ahli Pertama' }),
    ],
    [
      { id: 'dinkes', name: 'Dinas Kesehatan', cluster: 'DINKES' },
      { id: 'pkm-tarus', name: 'Puskesmas Tarus', cluster: 'PUSKESMAS' },
    ]
  );
  assert.equal(rec.added.length, 2);
  const stat = rec.added.find((a) => a.jabatan === 'Statistisi Ahli Pertama');
  const psiko = rec.added.find((a) => a.jabatan === 'Psikolog Klinis Ahli Pertama');
  assert.equal(stat?.kelasJabatan, 8);
  assert.equal(psiko?.kelasJabatan, 8);
});

test('aggregateTopAbkDeficits merges JF prefix variants accurately for Dashboard chart', () => {
  const top = aggregateTopAbkDeficits([
    { jabatan: 'Perawat Mahir', selisih: -2 },
    { jabatan: 'JF Perawat Mahir', selisih: -3 },
    { jabatan: 'Bidan Terampil', selisih: -4 },
    { jabatan: 'Dokter Ahli Muda', selisih: 2 },
  ], 6);
  assert.equal(top.length, 2);
  assert.equal(top[0].label, 'Perawat Mahir');
  assert.equal(top[0].deficit, 5);
  assert.equal(top[1].label, 'Bidan Terampil');
  assert.equal(top[1].deficit, 4);
});

test('buildUnifiedJabatanOptions combines 191 official formations without duplicates', () => {
  const options = buildUnifiedJabatanOptions(
    [{ jabatan: 'perawat ahli pertama' }, { jabatan: 'Koordinator Lapangan Khusus' }],
    [{ jabatan: 'Dokter Ahli Muda' }]
  );
  assert.ok(options.includes('Psikolog Klinis Ahli Pertama'));
  assert.ok(options.includes('Statistisi Ahli Muda'));
  assert.ok(options.includes('Koordinator Lapangan Khusus'));
  const lowerMatches = options.filter((o) => o.toLowerCase() === 'perawat ahli pertama');
  assert.equal(lowerMatches.length, 1);
});

test('partial or nullish employee fields are normalized and handled safely without throwing', () => {
  const dirtyRaw = {
    id: 'legacy-1',
    nama: null,
    pendidikan: undefined,
    tempatBertugas: undefined,
    jabatan: null,
    nip: undefined,
    tanggalLahir: undefined,
    golRuang: undefined,
    gajiPokok: 'not-a-number',
  };
  const normalized = normalizeStoredEmployee(dirtyRaw, 0);
  assert.ok(normalized);
  assert.equal(normalized.id, 'legacy-1');
  assert.equal(normalized.nama, 'Tanpa Nama');
  assert.equal(normalized.pendidikan, '');
  assert.equal(normalized.tempatBertugas, '');
  assert.equal(normalized.gajiPokok, 0);

  // Helpers handle partial objects safely even if un-normalized
  const partialEmp = dirtyRaw as unknown as Employee;
  assert.equal(getEmployeeCluster(partialEmp.tempatBertugas), 'DINKES');
  assert.equal(normalizeJabatan(partialEmp.jabatan), '');
  assert.equal(getNextGolongan(partialEmp.golRuang), null);
  assert.deepEqual(findDuplicateEmployeeIds([partialEmp]), []);
  assert.doesNotThrow(() => computeAbkRows([], [normalized], '2026-12-29'));
  assert.doesNotThrow(() => buildEarlyWarnings([normalized], [], [], '2026-12-29'));
  assert.doesNotThrow(() => sortDuk([normalized, makeEmp()]));
});

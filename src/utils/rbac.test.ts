import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getScopedUnit,
  isUnitAllowed,
  scopeAbkPositions,
  scopeCutiRecords,
  scopeEmployees,
  scopeMutasiRecords,
  scopeStateForUser,
} from './rbac.ts';
import type { AppState, Employee } from '../types/index.ts';

const baseEmp = (id: string, tempatBertugas: string): Employee => ({
  id,
  no: 1,
  nama: `Pegawai ${id}`,
  tanggalLahir: '1990-01-01',
  jenisKelamin: 'L',
  nip: '199001012020031001',
  pangkat: 'Penata Muda',
  golRuang: 'III/a',
  jabatan: 'Perawat Mahir',
  pendidikan: 'D3',
  jurusan: 'Keperawatan',
  tmtCpns: '2020-03-01',
  tubelMulai: '',
  tubelSelesai: '',
  spptTanggal: '',
  spptAsal: '',
  tempatBertugas,
  keterangan: '',
  statusKepegawaian: 'PNS',
  bupAge: 58,
  tmtKgbTerakhir: '2024-03-01',
  tmtPangkatTerakhir: '2024-04-01',
  strBerlakuSampai: '2028-01-01',
  kontrakBerakhir: '',
  gajiPokok: 3000000,
  telepon: '',
});

test('Super Admin is never unit-scoped even if assignedUnit is set', () => {
  assert.equal(getScopedUnit({ role: 'super_admin', assignedUnit: 'Puskesmas Tarus' }), null);
  assert.equal(isUnitAllowed({ role: 'super_admin', assignedUnit: 'Puskesmas Tarus' }, 'Puskesmas Oepoli'), true);
});

test('Unassigned or ALL users can access all 36 units', () => {
  assert.equal(getScopedUnit({ role: 'admin_kepegawaian' }), null);
  assert.equal(getScopedUnit({ role: 'admin_kepegawaian', assignedUnit: 'ALL' }), null);
  assert.equal(isUnitAllowed({ role: 'admin_kepegawaian', assignedUnit: 'ALL' }, 'Puskesmas Baun'), true);
});

test('Unit-scoped operator matches exact unit only (case-insensitive)', () => {
  const tarusUser = { role: 'admin_kepegawaian' as const, assignedUnit: 'Puskesmas Tarus' };
  assert.equal(getScopedUnit(tarusUser), 'Puskesmas Tarus');
  assert.equal(isUnitAllowed(tarusUser, 'puskesmas tarus'), true);
  assert.equal(isUnitAllowed(tarusUser, 'Puskesmas Tarus Barat'), false);
  assert.equal(isUnitAllowed(tarusUser, 'Puskesmas Oepoli'), false);
});

test('scopeEmployees, scopeAbkPositions, scopeCutiRecords, scopeMutasiRecords isolate records strictly', () => {
  const tarusUser = { role: 'admin_kepegawaian' as const, assignedUnit: 'Puskesmas Tarus' };
  const emps = [baseEmp('e1', 'Puskesmas Tarus'), baseEmp('e2', 'Puskesmas Oepoli')];
  assert.deepEqual(scopeEmployees(emps, tarusUser).map((e) => e.id), ['e1']);

  const abk = [
    { id: 'a1', unitId: 'pkm-tarus', unitName: 'Puskesmas Tarus', cluster: 'PUSKESMAS' as const, jabatan: 'Perawat', kelasJabatan: 7, standarAbk: 5, kuotaKemenkes: 5, usulanFormasi: 1 },
    { id: 'a2', unitId: 'pkm-oepoli', unitName: 'Puskesmas Oepoli', cluster: 'PUSKESMAS' as const, jabatan: 'Perawat', kelasJabatan: 7, standarAbk: 4, kuotaKemenkes: 4, usulanFormasi: 1 },
  ];
  assert.deepEqual(scopeAbkPositions(abk, tarusUser).map((p) => p.id), ['a1']);

  const cuti = [
    { id: 'c1', employeeId: 'e1', namaPegawai: 'A', nip: '1', unit: 'Puskesmas Tarus', jenisCuti: 'Tahunan' as const, tanggalMulai: '2026-01-01', tanggalSelesai: '2026-01-02', jumlahHariKerja: 2, alasan: 'ok', status: 'Menunggu Atasan' as const, tanggalPengajuan: '2026-01-01' },
    { id: 'c2', employeeId: 'e2', namaPegawai: 'B', nip: '2', unit: 'Puskesmas Baun', jenisCuti: 'Tahunan' as const, tanggalMulai: '2026-01-01', tanggalSelesai: '2026-01-02', jumlahHariKerja: 2, alasan: 'ok', status: 'Menunggu Atasan' as const, tanggalPengajuan: '2026-01-01' },
  ];
  assert.deepEqual(scopeCutiRecords(cuti, tarusUser).map((c) => c.id), ['c1']);

  const mutasi = [
    { id: 'm1', employeeId: 'e1', namaPegawai: 'A', nip: '1', jenis: 'SPPT' as const, unitAsal: 'Puskesmas Tarus', unitTujuan: 'Puskesmas Oepoli', jabatanBaru: 'Perawat', nomorSk: '1', tmtSk: '2026-02-01', status: 'Draf' as const, catatan: '' },
    { id: 'm2', employeeId: 'e2', namaPegawai: 'B', nip: '2', jenis: 'SPPT' as const, unitAsal: 'Puskesmas Baun', unitTujuan: 'Puskesmas Tarus', jabatanBaru: 'Bidan', nomorSk: '2', tmtSk: '2026-02-01', status: 'Draf' as const, catatan: '' },
    { id: 'm3', employeeId: 'e3', namaPegawai: 'C', nip: '3', jenis: 'SPPT' as const, unitAsal: 'Puskesmas Baun', unitTujuan: 'Puskesmas Oepoli', jabatanBaru: 'Dokter', nomorSk: '3', tmtSk: '2026-02-01', status: 'Draf' as const, catatan: '' },
  ];
  assert.deepEqual(scopeMutasiRecords(mutasi, tarusUser).map((m) => m.id), ['m1', 'm2']);

  const state = {
    employees: emps,
    abkPositions: abk,
    cutiRecords: cuti,
    mutasiRecords: mutasi,
    kpLogs: [
      { id: 'k1', employeeId: 'e1', namaPegawai: 'A', nip: '1', golLama: 'III/a', golBaru: 'III/b', pangkatBaru: 'X', nomorSk: '1', tmtSk: '2026-04-01', status: 'Usulan' as const },
      { id: 'k2', employeeId: 'e2', namaPegawai: 'B', nip: '2', golLama: 'III/a', golBaru: 'III/b', pangkatBaru: 'X', nomorSk: '2', tmtSk: '2026-04-01', status: 'Usulan' as const },
    ],
    kgbRecords: [
      { id: 'g1', employeeId: 'e1', nomorNota: '1', tanggalNota: '2026-01-01', tmtKgbBaru: '2026-03-01', gajiLama: 3000000, gajiBaru: 3100000, status: 'Siap Usul' as const },
      { id: 'g2', employeeId: 'e2', nomorNota: '2', tanggalNota: '2026-01-01', tmtKgbBaru: '2026-03-01', gajiLama: 3000000, gajiBaru: 3100000, status: 'Siap Usul' as const },
    ],
    articles: [],
    gallery: [],
    users: [],
    activityLogs: [],
    settings: {
      runningText: '', namaInstansi: '', alamatInstansi: '', namaKadis: '', nipKadis: '',
      namaKasubag: '', nipKasubag: '', namaBendahara: '', nipBendahara: '', lastAutoBackup: '',
    },
  } satisfies AppState;

  const scoped = scopeStateForUser(state, tarusUser);
  assert.deepEqual(scoped.employees.map((e) => e.id), ['e1']);
  assert.deepEqual(scoped.kpLogs.map((k) => k.id), ['k1']);
  assert.deepEqual(scoped.kgbRecords.map((g) => g.id), ['g1']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PNS_GOLONGAN_LIST,
  PPPK_GOLONGAN_LIST,
  calculateOfficialKgbDetail,
  computeMkgYears,
  getDefaultSalaryByGolongan,
  lookupOfficialSalary,
} from '../data/salaryTables';
import { normalizeGolonganInput } from './calculations';
import { parseSalaryNumber } from './excel';
import { mapScanToEmployeePatch } from './driveEcosystem';
import { DocumentScanResult, Employee } from '../types';

test('PP 5/2024 PNS salary matrix covers I/a through IV/e with official bounds and II/a rows', () => {
  assert.equal(PNS_GOLONGAN_LIST.length, 17);
  assert.equal(lookupOfficialSalary('I/a', 0, 'PNS')?.gajiPokok, 1685700);
  assert.equal(lookupOfficialSalary('I/a', 26, 'PNS')?.gajiPokok, 2522600);
  assert.equal(lookupOfficialSalary('II/a', 0, 'PNS')?.gajiPokok, 2184000);
  assert.equal(lookupOfficialSalary('II/a', 1, 'PNS')?.gajiPokok, 2218400);
  assert.equal(lookupOfficialSalary('II/a', 3, 'PNS')?.gajiPokok, 2288200);
  assert.equal(lookupOfficialSalary('II/a', 33, 'PNS')?.gajiPokok, 3643400);
  assert.equal(lookupOfficialSalary('III/a', 0, 'PNS')?.gajiPokok, 2785700);
  assert.equal(lookupOfficialSalary('III/a', 2, 'PNS')?.gajiPokok, 2873500);
  assert.equal(lookupOfficialSalary('III/a', 32, 'PNS')?.gajiPokok, 4575200);
  assert.equal(lookupOfficialSalary('IV/e', 0, 'PNS')?.gajiPokok, 3880400);
  assert.equal(lookupOfficialSalary('IV/e', 32, 'PNS')?.gajiPokok, 6373200);
});

test('Perpres 11/2024 PPPK salary matrix covers Golongan I through XVII', () => {
  assert.equal(PPPK_GOLONGAN_LIST.length, 17);
  assert.equal(lookupOfficialSalary('I', 0, 'PPPK')?.gajiPokok, 1938500);
  assert.equal(lookupOfficialSalary('I', 26, 'PPPK')?.gajiPokok, 2900900);
  assert.equal(lookupOfficialSalary('V', 0, 'PPPK')?.gajiPokok, 2511500);
  assert.equal(lookupOfficialSalary('V', 1, 'PPPK')?.gajiPokok, 2551100);
  assert.equal(lookupOfficialSalary('V', 33, 'PPPK')?.gajiPokok, 4189900);
  assert.equal(lookupOfficialSalary('IX', 0, 'PPPK')?.gajiPokok, 3203600);
  assert.equal(lookupOfficialSalary('IX', 2, 'PPPK')?.gajiPokok, 3304400);
  assert.equal(lookupOfficialSalary('IX', 32, 'PPPK')?.gajiPokok, 5261500);
  assert.equal(lookupOfficialSalary('XVII', 0, 'PPPK')?.gajiPokok, 4462500);
  assert.equal(lookupOfficialSalary('XVII', 32, 'PPPK')?.gajiPokok, 7329000);
  assert.equal(normalizeGolonganInput('PPPK XVII'), 'XVII');
  assert.equal(normalizeGolonganInput('Gol. IV'), 'IV');
  assert.equal(getDefaultSalaryByGolongan('XVII', 'PPPK'), 4462500);
  assert.equal(getDefaultSalaryByGolongan('III/c', 'PNS'), 3026400);
  assert.equal(getDefaultSalaryByGolongan('-', 'Non-ASN'), 1800000);
});

test('computeMkgYears and calculateOfficialKgbDetail calculate KGB using official MKG table', () => {
  assert.equal(computeMkgYears('2015-03-01', '2027-03-01'), 12);
  assert.equal(computeMkgYears('2015-03-01', '2027-02-28'), 11);

  const pnsDetail = calculateOfficialKgbDetail({
    golRuang: 'III/a',
    currentSalary: 2785700,
    statusKepegawaian: 'PNS',
    tmtCpns: '2025-01-01',
    tmtKgbTerakhir: '2025-01-01',
    nextTmtKgb: '2027-01-01',
  });
  assert.equal(pnsDetail.regulation, 'PP 5/2024');
  assert.equal(pnsDetail.mkgBaru, 2);
  assert.equal(pnsDetail.gajiBaru, 2873500);

  const pppkDetail = calculateOfficialKgbDetail({
    golRuang: 'IX',
    currentSalary: 3203600,
    statusKepegawaian: 'PPPK',
    tmtCpns: '2025-01-01',
    tmtKgbTerakhir: '2025-01-01',
    nextTmtKgb: '2027-01-01',
  });
  assert.equal(pppkDetail.regulation, 'Perpres 11/2024');
  assert.equal(pppkDetail.mkgBaru, 2);
  assert.equal(pppkDetail.gajiBaru, 3304400);
});

test('parseSalaryNumber strips trailing decimals before thousand separators', () => {
  assert.equal(parseSalaryNumber('3.500.000,00'), 3500000);
  assert.equal(parseSalaryNumber('3500000.00'), 3500000);
  assert.equal(parseSalaryNumber('3,500,000.00'), 3500000);
  assert.equal(parseSalaryNumber('Rp 3.500.000,-'), 3500000);
  assert.equal(parseSalaryNumber('3.500.000,5'), 3500000);
  assert.equal(parseSalaryNumber('3.500.000'), 3500000);
  assert.equal(parseSalaryNumber(3500000), 3500000);
  assert.equal(parseSalaryNumber(3500000.4), 3500000);
  assert.equal(parseSalaryNumber('-'), 0);
  assert.equal(parseSalaryNumber(''), 0);
});

test('mapScanToEmployeePatch applies golonganTertera fallback alongside TMT and Gaji Baru', () => {
  const emp = {
    id: 'e1',
    no: 1,
    nama: 'Maria',
    tanggalLahir: '1990-01-01',
    jenisKelamin: 'P',
    nip: '199001012015032001',
    pangkat: 'Penata Muda Tk. I',
    golRuang: 'III/b',
    jabatan: 'Bidan',
    pendidikan: 'D4',
    jurusan: 'Kebidanan',
    tmtCpns: '2015-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: '',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 3200000,
    telepon: '',
  } as Employee;

  const scan: DocumentScanResult = {
    jenisDokumen: 'Input Manual · SK KGB',
    kategoriTerdeteksi: 'SK KGB',
    nomorSurat: '822.3/001/2027',
    tanggalSurat: '',
    tmtBerlaku: '2027-03-01',
    periodeBerakhir: '',
    namaTertera: 'Maria',
    nipTertera: emp.nip,
    golonganTertera: 'III/c',
    gajiLamaTertera: 3200000,
    gajiBaruTertera: 3685000,
    ringkasanValidator: 'Manual',
    statusKecocokan: 'Perlu Verifikasi',
    catatanKecocokan: '',
    poinValidasi: [],
    scannedAt: '2027-01-01T00:00:00.000Z',
  };

  const patch = mapScanToEmployeePatch(emp, scan);
  assert.equal(patch.tmtKgbTerakhir, '2027-03-01');
  assert.equal(patch.gajiPokok, 3685000);
  assert.equal(patch.golRuang, 'III/c');
  assert.equal(patch.pangkat, 'Penata');
});

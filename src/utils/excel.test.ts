import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { calculateAgeYears, normalizeGolonganInput } from './calculations';
import { parseEmployeesFromWorkbook } from './excel';

test('calculateAgeYears computes exact full years before and after birthday', () => {
  assert.equal(calculateAgeYears('1988-01-01', '2026-12-31'), 38);
  assert.equal(calculateAgeYears('1988-12-31', '2026-12-30'), 37);
  assert.equal(calculateAgeYears('1988-12-31', '2026-12-31'), 38);
  assert.equal(calculateAgeYears('', '2026-12-31'), null);
});

test('normalizeGolonganInput normalizes spaced, dotted, dashed, and PPPK golongan formats', () => {
  assert.equal(normalizeGolonganInput('II D'), 'II/d');
  assert.equal(normalizeGolonganInput('II C'), 'II/c');
  assert.equal(normalizeGolonganInput('III.A'), 'III/a');
  assert.equal(normalizeGolonganInput('IV-e'), 'IV/e');
  assert.equal(normalizeGolonganInput('Gol. IX'), 'IX');
  assert.equal(normalizeGolonganInput('-'), '');
});

test('parseEmployeesFromWorkbook parses 21-column 2-row merged Dinkes format with NIK, NPWP, SK Gaji Berkala, split Tubel and SPPT', () => {
  const aoa = [
    ['PEMERINTAH KABUPATEN KUPANG'],
    ['DAFTAR PEGAWAI PUSKESMAS'],
    [
      'NO',
      'NAMA PEGAWAI',
      'TANGGAL LAHIR',
      'UMUR (TH)',
      'JENIS KELAMIN',
      'NIP',
      'NIK',
      'NPWP',
      'PANGKAT',
      'GOL/RUANG',
      'JABATAN',
      'SK GAJI BERKALA',
      'PENDIDIKAN',
      'JURUSAN',
      'TMT CPNS/ AWAL BERTUGAS (PPPK)',
      'TUGAS BELAJAR',
      '',
      'SPPT',
      '',
      'ASAL BIDANG/ SUB BAGIAN/PUSK/PUSTU',
      'KETERANGAN',
    ],
    [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '(*SESUAI SK TERAKHIR)',
      '(*SESUAI SK KENAIKAN PANGKAT TERAKHIR)',
      '(*SESUAI SK KENAIKAN JABATAN TERAKHIR)',
      '(*ISI TANGGAL SK KENAIKAN GAJI BERKALA TERAKHIR)',
      '(*JENJANG PENDIDIKAN D III, S1, dst)',
      '(*KEBIDANAN, KEPERAWATAN DLL)',
      '(*TULIS TANGGAL)',
      'TANGGAL MULAI',
      'TANGGAL SELESAI',
      'TANGGAL SPPT',
      'ASAL OPD/UPTD',
      '',
      '',
    ],
    [
      1,
      'MARIA GORETI BERE, A.Md.Keb',
      '01/01/1988',
      '',
      'P',
      '198801012010012008',
      '5301010101010002',
      'P31119560',
      'PENGATUR TK I',
      'II D',
      'BIDAN TERAMPIL',
      '04/01/2026',
      'D III',
      'KEBIDANAN',
      '04/01/2006',
      '01/02/2025',
      '31/12/2027',
      '15/06/2025',
      'Puskesmas Tarus',
      'PUSKESMAS BAUMATA',
      '-',
    ],
    [
      2,
      'YOHANES BAPTISTA NAISOKO, AMKG',
      '14/05/1985',
      '',
      'L',
      '198505142011011005',
      '5301021405850001',
      '712345678901000',
      'PENGATUR',
      'II C',
      'TERAPIS GIGI DAN MULUT TERAMPIL',
      '04/01/2025',
      'D III',
      'KESEHATAN GIGI',
      '03/01/2007',
      '-',
      '-',
      '-',
      '-',
      'PUSKESMAS OESAO',
      'Aktif',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 2, c: 15 }, e: { r: 2, c: 16 } }, // TUGAS BELAJAR
    { s: { r: 2, c: 17 }, e: { r: 2, c: 18 } }, // SPPT
    { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },   // NO vertical merge
    { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },   // NAMA PEGAWAI vertical merge
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'REKAP');

  const res = parseEmployeesFromWorkbook(wb, 1, '2026-12-31');
  assert.equal(res.employees.length, 2);

  const first = res.employees[0];
  assert.equal(first.nama, 'MARIA GORETI BERE, A.Md.Keb');
  assert.equal(first.tanggalLahir, '1988-01-01');
  assert.equal(first.jenisKelamin, 'P');
  assert.equal(first.nip, '198801012010012008');
  assert.equal(first.nik, '5301010101010002');
  assert.equal(first.npwp, 'P31119560');
  assert.equal(first.golRuang, 'II/d');
  assert.equal(first.pangkat, 'PENGATUR TK I');
  assert.equal(first.jabatan, 'BIDAN TERAMPIL');
  assert.equal(first.tmtKgbTerakhir, '2026-01-04');
  assert.equal(first.pendidikan, 'D3');
  assert.equal(first.jurusan, 'KEBIDANAN');
  assert.equal(first.tmtCpns, '2006-01-04');
  assert.equal(first.tubelMulai, '2025-02-01');
  assert.equal(first.tubelSelesai, '2027-12-31');
  assert.equal(first.spptTanggal, '2025-06-15');
  assert.equal(first.spptAsal, 'Puskesmas Tarus');
  assert.equal(first.tempatBertugas, 'Puskesmas Baumata');
  assert.equal(first.statusKepegawaian, 'PNS');

  const second = res.employees[1];
  assert.equal(second.golRuang, 'II/c');
  assert.equal(second.tempatBertugas, 'Puskesmas Oesao');
  assert.equal(second.tubelMulai, '');
  assert.equal(second.spptAsal, '');
});

test('parseEmployeesFromWorkbook supports legacy 16-column PANDAWA template and NIP-18 fallback', () => {
  const ws = XLSX.utils.json_to_sheet([
    {
      No: 1,
      'Nama Pegawai': 'dr. Yosef Bria Seran',
      'Tanggal Lahir': '1988-05-14',
      'Jenis Kelamin': 'L',
      NIP: '198805142015031002',
      Pangkat: 'Penata Tk. I',
      'Gol.Ruang': 'III/d',
      Jabatan: 'Dokter Ahli Muda',
      Pendidikan: 'S1 Profesi',
      Jurusan: 'Kedokteran Umum',
      'TMT CPNS/PPPK': '2015-03-01',
      'Tugas Belajar (Mulai & Selesai)': '2024-01-01 s.d. 2026-12-31',
      'SPPT (Tanggal & Asal Puskesmas)': '2025-04-01 | Puskesmas Tarus',
      'Tempat Bertugas': 'Puskesmas Oesao',
      Keterangan: 'Aktif',
      'Status Kepegawaian': 'PNS',
    },
    {
      No: 2,
      'Nama Pegawai': 'Yuliana Kolo',
      'Tanggal Lahir': '',
      'Jenis Kelamin': '',
      NIP: '199207202019032004',
      Pangkat: '',
      'Gol.Ruang': 'IX',
      Jabatan: 'Perawat Ahli Pertama',
      Pendidikan: 'S1',
      Jurusan: 'Keperawatan',
      'TMT CPNS/PPPK': '',
      'Tugas Belajar (Mulai & Selesai)': '-',
      'SPPT (Tanggal & Asal Puskesmas)': '-',
      'Tempat Bertugas': 'Puskesmas Naibonat',
      Keterangan: '-',
      'Status Kepegawaian': '',
    },
  ]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master Pegawai');

  const res = parseEmployeesFromWorkbook(wb, 1, '2026-12-31');
  assert.equal(res.employees.length, 2);
  assert.equal(res.employees[0].tubelMulai, '2024-01-01');
  assert.equal(res.employees[0].tubelSelesai, '2026-12-31');
  assert.equal(res.employees[0].spptTanggal, '2025-04-01');
  assert.equal(res.employees[0].spptAsal, 'Puskesmas Tarus');

  // Row 2 infers DOB, gender, TMT from 18-digit NIP and status PPPK from gol IX
  assert.equal(res.employees[1].tanggalLahir, '1992-07-20');
  assert.equal(res.employees[1].jenisKelamin, 'P');
  assert.equal(res.employees[1].tmtCpns, '2019-03-01');
  assert.equal(res.employees[1].statusKepegawaian, 'PPPK');
  assert.equal(res.employees[1].pangkat, 'PPPK Gol. IX');
});

import * as XLSX from 'xlsx';
import { AbkPosition, Employee } from '../types';
import {
  ComputedAbkRow,
  formatIndoDate,
  getBupDate,
  getEmployeeCluster,
  PANGKAT_BY_GOLONGAN,
  parseUniversalDate,
  sortDuk,
} from './calculations';
import { findUnitByName } from '../data/units';

/** Exact 16 standard official column headers for round-trip import/export */
export const STANDARD_16_HEADERS = [
  'No',
  'Nama Pegawai',
  'Tanggal Lahir',
  'Jenis Kelamin',
  'NIP',
  'Pangkat',
  'Gol.Ruang',
  'Jabatan',
  'Pendidikan',
  'Jurusan',
  'TMT CPNS/PPPK',
  'Tugas Belajar (Mulai & Selesai)',
  'SPPT (Tanggal & Asal Puskesmas)',
  'Tempat Bertugas',
  'Keterangan',
  'Status Kepegawaian',
];

function splitTubelCell(raw: string): { mulai: string; selesai: string } {
  if (!raw || raw.trim() === '-') return { mulai: '', selesai: '' };
  const parts = raw.split(/\s*(?:s\.?d\.?|sampai|–|—|\||\/sd\/)\s*/i);
  if (parts.length >= 2) {
    return {
      mulai: parseUniversalDate(parts[0]),
      selesai: parseUniversalDate(parts[1]),
    };
  }
  const single = parseUniversalDate(raw);
  return { mulai: single, selesai: '' };
}

function splitSpptCell(raw: string): { tanggal: string; asal: string } {
  if (!raw || raw.trim() === '-') return { tanggal: '', asal: '' };
  const parts = raw.split(/\s*[|;•–]\s*|\s+dari\s+/i);
  if (parts.length >= 2) {
    const tgl = parseUniversalDate(parts[0]);
    if (tgl) return { tanggal: tgl, asal: parts.slice(1).join(' ').trim() };
    const tgl2 = parseUniversalDate(parts[1]);
    if (tgl2) return { tanggal: tgl2, asal: parts[0].trim() };
  }
  const onlyDate = parseUniversalDate(raw);
  if (onlyDate) return { tanggal: onlyDate, asal: '' };
  return { tanggal: '', asal: raw.trim() };
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function getByAlias(row: Record<string, unknown>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const hit = keys.find((k) => normalizeHeader(k) === target);
    if (hit !== undefined && row[hit] !== undefined && row[hit] !== null) {
      return String(row[hit]).trim();
    }
  }
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const hit = keys.find((k) => normalizeHeader(k).includes(target));
    if (hit !== undefined && row[hit] !== undefined && row[hit] !== null) {
      return String(row[hit]).trim();
    }
  }
  return '';
}

function getRawByAlias(row: Record<string, unknown>, aliases: string[]): unknown {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const hit = keys.find((k) => normalizeHeader(k) === target || normalizeHeader(k).includes(target));
    if (hit !== undefined) return row[hit];
  }
  return '';
}

export interface ImportResult {
  employees: Employee[];
  skipped: number;
  sheetName: string;
}

/**
 * Universal Excel Importer tolerant of varied header names, Excel serial dates,
 * DD/MM/YYYY, YYYY-MM-DD, and Indonesian month text.
 */
export async function importEmployeesFromExcel(
  file: File,
  startNo: number
): Promise<ImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  const imported: Employee[] = [];
  let skipped = 0;

  rawRows.forEach((row, idx) => {
    const nama = getByAlias(row, ['Nama Pegawai', 'Nama Lengkap', 'Nama', 'Full Name']);
    if (!nama || nama.toLowerCase() === 'nama pegawai') {
      skipped++;
      return;
    }

    const rawDob = getRawByAlias(row, ['Tanggal Lahir', 'Tgl Lahir', 'TTL', 'DOB']);
    const tanggalLahir = parseUniversalDate(rawDob) || '1990-01-01';

    const rawJk = getByAlias(row, ['Jenis Kelamin', 'JK', 'Gender', 'Kelamin']).toUpperCase();
    const jenisKelamin: 'L' | 'P' =
      rawJk.startsWith('P') || rawJk.includes('PEREMPUAN') || rawJk.includes('WANITA') ? 'P' : 'L';

    const nip = getByAlias(row, ['NIP', 'NIPPPK', 'NRP', 'Kode Pegawai']).replace(/\s+/g, '');
    const golRuangRaw = getByAlias(row, ['Gol.Ruang', 'Gol Ruang', 'Golongan', 'Gol']);
    const golRuang = golRuangRaw || (nip.length >= 18 ? 'III/a' : '-');
    const pangkat =
      getByAlias(row, ['Pangkat']) || PANGKAT_BY_GOLONGAN[golRuang] || 'Tenaga Kontrak / Non-ASN';
    const jabatan = getByAlias(row, ['Jabatan', 'Posisi', 'Profesi']) || 'Pelaksana Kesehatan';
    const pendidikan = getByAlias(row, ['Pendidikan', 'Jenjang Pendidikan', 'Pendidikan Terakhir']) || 'S1';
    const jurusan = getByAlias(row, ['Jurusan', 'Program Studi', 'Prodi']) || 'Kesehatan Masyarakat';

    const rawTmt = getRawByAlias(row, ['TMT CPNS/PPPK', 'TMT CPNS', 'TMT PPPK', 'TMT', 'Tanggal Masuk']);
    const tmtCpns = parseUniversalDate(rawTmt) || '2020-03-01';

    const tubelCombined = getByAlias(row, ['Tugas Belajar (Mulai & Selesai)', 'Tugas Belajar', 'Tubel']);
    const tubelParsed = splitTubelCell(tubelCombined);
    const tubelMulai = parseUniversalDate(getRawByAlias(row, ['Tubel Mulai', 'Mulai Tubel'])) || tubelParsed.mulai;
    const tubelSelesai = parseUniversalDate(getRawByAlias(row, ['Tubel Selesai', 'Selesai Tubel'])) || tubelParsed.selesai;

    const spptCombined = getByAlias(row, ['SPPT (Tanggal & Asal Puskesmas)', 'SPPT']);
    const spptParsed = splitSpptCell(spptCombined);
    const spptTanggal = parseUniversalDate(getRawByAlias(row, ['SPPT Tanggal', 'Tgl SPPT'])) || spptParsed.tanggal;
    const spptAsal = getByAlias(row, ['SPPT Asal', 'Asal Puskesmas']) || spptParsed.asal;

    const rawUnit = getByAlias(row, ['Tempat Bertugas', 'Unit Kerja', 'Puskesmas', 'Penempatan', 'Lokasi']);
    const matchedUnit = findUnitByName(rawUnit);
    const tempatBertugas = matchedUnit ? matchedUnit.name : rawUnit || 'Sekretariat (Umum dan Kepegawaian)';

    const keterangan = getByAlias(row, ['Keterangan', 'Catatan', 'Ket']);
    const statusRaw = getByAlias(row, ['Status Kepegawaian', 'Status']).toUpperCase();
    let statusKepegawaian: Employee['statusKepegawaian'] = 'PNS';
    if (statusRaw.includes('PPPK') || ['V', 'VII', 'IX', 'X'].includes(golRuang)) statusKepegawaian = 'PPPK';
    else if (statusRaw.includes('CPNS')) statusKepegawaian = 'CPNS';
    else if (statusRaw.includes('NON') || statusRaw.includes('KONTRAK') || statusRaw.includes('HONOR') || nip === '' || nip === '-') {
      statusKepegawaian = 'Non-ASN';
    }

    const is60 = /dokter|kepala dinas|sekretaris|kepala bidang|madya/i.test(jabatan);

    imported.push({
      id: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      no: startNo + imported.length,
      nama,
      tanggalLahir,
      jenisKelamin,
      nip: nip || '-',
      pangkat,
      golRuang,
      jabatan,
      pendidikan,
      jurusan,
      tmtCpns,
      tubelMulai,
      tubelSelesai,
      spptTanggal,
      spptAsal,
      tempatBertugas,
      keterangan,
      statusKepegawaian,
      bupAge: is60 ? 60 : 58,
      tmtKgbTerakhir: tmtCpns,
      tmtPangkatTerakhir: tmtCpns,
      strBerlakuSampai: '',
      kontrakBerakhir: statusKepegawaian === 'PPPK' ? '2027-06-30' : '',
      gajiPokok: statusKepegawaian === 'Non-ASN' ? 1800000 : 2903600,
      telepon: '',
    });
  });

  return { employees: imported, skipped, sheetName };
}

/** Exports Master Pegawai using 100% identical 16-column round-trip template */
export function exportEmployeesRoundTrip(employees: Employee[], filename?: string): void {
  const rows = employees.map((e, i) => ({
    No: i + 1,
    'Nama Pegawai': e.nama,
    'Tanggal Lahir': e.tanggalLahir,
    'Jenis Kelamin': e.jenisKelamin,
    NIP: e.nip,
    Pangkat: e.pangkat,
    'Gol.Ruang': e.golRuang,
    Jabatan: e.jabatan,
    Pendidikan: e.pendidikan,
    Jurusan: e.jurusan,
    'TMT CPNS/PPPK': e.tmtCpns,
    'Tugas Belajar (Mulai & Selesai)': e.tubelMulai
      ? `${e.tubelMulai} s.d. ${e.tubelSelesai || '-'}`
      : '-',
    'SPPT (Tanggal & Asal Puskesmas)': e.spptTanggal || e.spptAsal
      ? `${e.spptTanggal || '-'} | ${e.spptAsal || '-'}`
      : '-',
    'Tempat Bertugas': e.tempatBertugas,
    Keterangan: e.keterangan || '-',
    'Status Kepegawaian': e.statusKepegawaian,
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: STANDARD_16_HEADERS });
  ws['!cols'] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 14 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 10 },
    { wch: 28 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 26 },
    { wch: 28 },
    { wch: 34 },
    { wch: 22 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master Pegawai');
  XLSX.writeFile(wb, filename || `PANDAWA_Master_Pegawai_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Downloads empty official template identical to importer */
export function downloadExcelTemplate(): void {
  const sample = [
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
      'Tugas Belajar (Mulai & Selesai)': '-',
      'SPPT (Tanggal & Asal Puskesmas)': '-',
      'Tempat Bertugas': 'Puskesmas Oesao',
      Keterangan: 'Contoh format impor resmi',
      'Status Kepegawaian': 'PNS',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: STANDARD_16_HEADERS });
  ws['!cols'] = STANDARD_16_HEADERS.map(() => ({ wch: 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template 16 Kolom');
  XLSX.writeFile(wb, 'Template_Impor_PANDAWA_DINKESP2KB.xlsx');
}

/** Exports official Daftar Urut Kepangkatan (DUK) */
export function exportDukExcel(employees: Employee[]): void {
  const sorted = sortDuk(employees.filter((e) => e.statusKepegawaian !== 'Non-ASN'));
  const rows = sorted.map((e, i) => ({
    'No Urut': i + 1,
    Nama: e.nama,
    NIP: e.nip,
    Pangkat: e.pangkat,
    'Gol.Ruang': e.golRuang,
    'TMT Pangkat': formatIndoDate(e.tmtPangkatTerakhir || e.tmtCpns),
    Jabatan: e.jabatan,
    'TMT CPNS/PPPK': formatIndoDate(e.tmtCpns),
    Pendidikan: `${e.pendidikan} - ${e.jurusan}`,
    'Tanggal Lahir': formatIndoDate(e.tanggalLahir),
    'Proyeksi BUP': formatIndoDate(getBupDate(e)),
    'Unit Kerja': e.tempatBertugas,
    Klaster: getEmployeeCluster(e.tempatBertugas),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = Object.keys(rows[0] || {}).map(() => ({ wch: 20 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DUK Resmi');
  XLSX.writeFile(wb, `DUK_DINKESP2KB_Kupang_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** Exports multi-sheet Peta Jabatan, ABK & Renbut SDMK */
export function exportAbkMultiSheet(rows: ComputedAbkRow[], _rawPositions: AbkPosition[]): void {
  const wb = XLSX.utils.book_new();
  const buildSheet = (subset: ComputedAbkRow[]) =>
    XLSX.utils.json_to_sheet(
      subset.map((r, idx) => ({
        No: idx + 1,
        'Unit Kerja': r.unitName,
        Klaster: r.cluster,
        'Nama Jabatan': r.jabatan,
        'Kelas Jabatan': `KL ${r.kelasJabatan}`,
        'Eksisting Aktif (B)': r.eksistingAktif,
        'Tugas Belajar (Dikecualikan)': r.jumlahTubel,
        'Standar ABK (K)': r.standarAbk,
        'Selisih (S = B - K)': r.selisih,
        'Akan Pensiun <=1 Thn': r.akanPensiun1Tahun,
        'Kuota Kemenkes': r.kuotaKemenkes,
        'Usulan Formasi Baru': r.usulanFormasi,
      }))
    );

  XLSX.utils.book_append_sheet(wb, buildSheet(rows), 'Rekap Semua Unit');
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'DINKES')),
    'Dinkes Induk (9)'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'LABKESDA')),
    'UPTD Labkesda'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(rows.filter((r) => r.cluster === 'PUSKESMAS')),
    '26 Puskesmas'
  );

  XLSX.writeFile(wb, `Peta_Jabatan_ABK_Renbut_Kupang_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

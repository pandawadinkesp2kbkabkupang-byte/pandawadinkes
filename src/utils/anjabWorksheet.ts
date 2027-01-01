import * as XLSX from 'xlsx';
import {
  AbkPosition,
  AnjabTaskRow,
  AnjabTimeUnitMode,
  AnjabWorksheetData,
  AppSettings,
} from '../types';
import { findAnjabTemplate } from '../data/anjabTemplates';
import {
  OFFICIAL_ANJAB_SOURCE_FILE,
  findOfficialAnjabEntry,
  isLikelyValidPendidikan,
} from '../data/databaseAnjabAsli';
import { normalizeJabatan } from './calculations';

export const WKE_JAM = 1250;
export const WKE_MENIT = 75000;
const WORKSHEET_STORAGE_KEY = 'pandawa_anjab_worksheets_v1';

export function getWkeForTimeUnit(unit: AnjabTimeUnitMode): number {
  return unit === 'JAM' ? WKE_JAM : WKE_MENIT;
}

export function roundDecimal4(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

/** Menghitung kebutuhan pegawai satu baris tugas: (Jumlah Hasil * Waktu Penyelesaian) / WKE */
export function computeTaskPegawaiNeeded(task: AnjabTaskRow, wke: number): number {
  const safeWke = wke > 0 ? wke : WKE_MENIT;
  const hasil = Math.max(0, Number(task.jumlahHasil) || 0);
  const waktu = Math.max(0, Number(task.waktuPenyelesaian) || 0);
  return roundDecimal4((hasil * waktu) / safeWke);
}

export interface WorksheetTotals {
  wke: number;
  totalJumlahHasil: number;
  totalWaktu: number;
  totalBebanWaktu: number;
  totalDesimal: number;
  pembulatanAbk: number;
  rowResults: number[];
}

export function computeWorksheetTotals(
  tasks: AnjabTaskRow[],
  timeUnitMode: AnjabTimeUnitMode
): WorksheetTotals {
  const wke = getWkeForTimeUnit(timeUnitMode);
  let totalJumlahHasil = 0;
  let totalWaktu = 0;
  let totalBebanWaktu = 0;
  let rawSum = 0;

  const rowResults = tasks.map((task) => {
    const hasil = Math.max(0, Number(task.jumlahHasil) || 0);
    const waktu = Math.max(0, Number(task.waktuPenyelesaian) || 0);
    const beban = hasil * waktu;
    const rawNeed = beban / wke;
    totalJumlahHasil += hasil;
    totalWaktu += waktu;
    totalBebanWaktu += beban;
    rawSum += rawNeed;
    return roundDecimal4(rawNeed);
  });

  const totalDesimal = roundDecimal4(rawSum);
  const pembulatanAbk = Math.max(0, Math.min(1000, Math.round(totalDesimal)));

  return {
    wke,
    totalJumlahHasil: Math.round(totalJumlahHasil * 100) / 100,
    totalWaktu: Math.round(totalWaktu * 100) / 100,
    totalBebanWaktu: Math.round(totalBebanWaktu * 100) / 100,
    totalDesimal,
    pembulatanAbk,
    rowResults,
  };
}

/**
 * Mengonversi satuan waktu (JAM <-> MENIT) secara matematis akurat agar
 * Total Desimal & Pembulatan ABK tetap konsisten.
 */
export function convertWorksheetTimeUnit(
  ws: AnjabWorksheetData,
  nextUnit: AnjabTimeUnitMode
): AnjabWorksheetData {
  if (ws.timeUnitMode === nextUnit) return ws;
  const factor = nextUnit === 'MENIT' ? 60 : 1 / 60;
  return {
    ...ws,
    timeUnitMode: nextUnit,
    wke: getWkeForTimeUnit(nextUnit),
    tugasPokok: ws.tugasPokok.map((t) => ({
      ...t,
      waktuPenyelesaian: Math.round(Math.max(0, Number(t.waktuPenyelesaian) || 0) * factor * 100) / 100,
    })),
  };
}

export function buildHasilKerjaSummary(tasks: AnjabTaskRow[]): string {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const t of tasks) {
    const clean = (t.hasilKerja || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      items.push(clean);
    }
  }
  return items.length > 0 ? items.map((h, i) => `${i + 1}. ${h}`).join('\n') : '-';
}

function buildUnitHierarchy(pos: AbkPosition): AnjabWorksheetData['unitKerja'] {
  const isPkm = pos.cluster === 'PUSKESMAS';
  const isLab = pos.cluster === 'LABKESDA';
  const isKepala = /kepala\s+dinas/i.test(pos.jabatan);
  const isSek = /sekretaris\s+dinas/i.test(pos.jabatan);
  const isKabid = /kepala\s+bidang/i.test(pos.jabatan);

  return {
    jptUtama: '-',
    jptMadya: '-',
    jptPratama: 'Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang',
    administrator: isKepala
      ? '-'
      : isSek
        ? 'Sekretariat Dinas Kesehatan, P2KB'
        : isPkm || isLab
          ? 'UPTD / Bidang Teknis Terkait'
          : isKabid
            ? pos.unitName
            : 'Sekretariat / Bidang Terkait',
    pengawas: isPkm || isLab ? pos.unitName : pos.unitName,
    pelaksana: isPkm || isLab ? pos.unitName : pos.unitName,
  };
}

/**
 * Membangun Lembar Kerja 17 Butir dengan prioritas utama Single Source of Truth:
 * 1) Data asli resmi dari lampiran DATABASE_ANJAB_211_UTUH.json (191 formasi resmi, WKE JAM 1.250)
 * 2) Fallback template PermenPAN-RB (dikonversi default ke satuan JAM / WKE 1.250 sesuai standar resmi Kab. Kupang)
 */
export function buildDefaultWorksheet(pos: AbkPosition): AnjabWorksheetData {
  const tpl = findAnjabTemplate(pos.jabatan);
  const official = findOfficialAnjabEntry(pos.jabatan, pos.unitName, pos.kelasJabatan);

  if (official) {
    const exactTasks: AnjabTaskRow[] = official.tugas.map((t, idx) => ({
      id: `json-task-${official.key.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${t.no || idx + 1}`,
      uraian: t.uraian,
      hasilKerja: t.hasil || 'Dokumen',
      jumlahHasil: Number(t.jumlah) || 0,
      waktuPenyelesaian: Number(t.waktu) || 0,
    }));
    const defaultUnit: AnjabTimeUnitMode =
      String(official.satuan_default || 'JAM').toUpperCase() === 'MENIT' ? 'MENIT' : 'JAM';
    const officialKelas = Number(official.kelas_jabatan);
    const resolvedKelas =
      Number.isFinite(officialKelas) && officialKelas >= 1 && officialKelas <= 20
        ? officialKelas
        : pos.kelasJabatan;

    const unitHierarchy = buildUnitHierarchy(pos);
    return {
      namaJabatan: pos.jabatan,
      kodeJabatan: `${tpl.kodePrefix}-${String(resolvedKelas).padStart(2, '0')}`,
      unitKerja: {
        ...unitHierarchy,
        pelaksana: pos.unitName || official.unit_sumber,
      },
      ikhtisarJabatan: official.iktisar?.trim() || tpl.ikhtisar,
      kualifikasiJabatan: {
        pendidikanFormal: isLikelyValidPendidikan(official.pendidikan)
          ? official.pendidikan.trim()
          : tpl.pendidikanFormal,
        pendidikanPelatihan: tpl.pendidikanPelatihan,
        pengalamanKerja:
          official.pengalaman && official.pengalaman.trim() && official.pengalaman.trim() !== '-'
            ? official.pengalaman.trim()
            : tpl.pengalamanKerja,
      },
      timeUnitMode: defaultUnit,
      wke: getWkeForTimeUnit(defaultUnit),
      tugasPokok: exactTasks,
      hasilKerjaRingkasan: buildHasilKerjaSummary(exactTasks),
      bahanKerja: tpl.bahanKerja,
      perangkatKerja: tpl.perangkatKerja,
      tanggungJawab: tpl.tanggungJawab,
      wewenang: tpl.wewenang,
      korelasiJabatan: tpl.korelasiJabatan,
      kondisiLingkunganKerja: tpl.kondisiLingkunganKerja,
      risikoBahaya: tpl.risikoBahaya,
      syaratJabatan: {
        keterampilanKerja: tpl.keterampilanKerja,
        bakatKerja: tpl.bakatKerja,
        temperamenKerja: tpl.temperamenKerja,
        minatKerja: tpl.minatKerja,
        upayaFisik: tpl.upayaFisik,
        kondisiFisik: tpl.kondisiFisik,
        fungsiPekerjaan: tpl.fungsiPekerjaan,
      },
      prestasiKerja: tpl.prestasiKerja,
      kelasJabatan: resolvedKelas,
      sourceFileName: `${OFFICIAL_ANJAB_SOURCE_FILE} · ${official.unit_sumber}`,
      sourceKind: 'json_resmi',
      isCustomSaved: false,
    };
  }

  // Standar resmi Kabupaten Kupang: selalu default ke satuan JAM (WKE = 1.250)
  const baseTasks: AnjabTaskRow[] = tpl.tugasPokok.map((t, idx) => ({
    id: `task-${tpl.key}-${idx + 1}`,
    ...t,
    waktuPenyelesaian:
      tpl.timeUnitMode === 'MENIT'
        ? Math.round((Math.max(0, Number(t.waktuPenyelesaian) || 0) / 60) * 100) / 100
        : t.waktuPenyelesaian,
  }));

  return {
    namaJabatan: pos.jabatan,
    kodeJabatan: `${tpl.kodePrefix}-${String(pos.kelasJabatan).padStart(2, '0')}`,
    unitKerja: buildUnitHierarchy(pos),
    ikhtisarJabatan: tpl.ikhtisar,
    kualifikasiJabatan: {
      pendidikanFormal: tpl.pendidikanFormal,
      pendidikanPelatihan: tpl.pendidikanPelatihan,
      pengalamanKerja: tpl.pengalamanKerja,
    },
    timeUnitMode: 'JAM',
    wke: WKE_JAM,
    tugasPokok: baseTasks,
    hasilKerjaRingkasan: buildHasilKerjaSummary(baseTasks),
    bahanKerja: tpl.bahanKerja,
    perangkatKerja: tpl.perangkatKerja,
    tanggungJawab: tpl.tanggungJawab,
    wewenang: tpl.wewenang,
    korelasiJabatan: tpl.korelasiJabatan,
    kondisiLingkunganKerja: tpl.kondisiLingkunganKerja,
    risikoBahaya: tpl.risikoBahaya,
    syaratJabatan: {
      keterampilanKerja: tpl.keterampilanKerja,
      bakatKerja: tpl.bakatKerja,
      temperamenKerja: tpl.temperamenKerja,
      minatKerja: tpl.minatKerja,
      upayaFisik: tpl.upayaFisik,
      kondisiFisik: tpl.kondisiFisik,
      fungsiPekerjaan: tpl.fungsiPekerjaan,
    },
    prestasiKerja: tpl.prestasiKerja,
    kelasJabatan: pos.kelasJabatan,
    sourceKind: 'template_standar',
    isCustomSaved: false,
  };
}

// === LocalStorage Persistence untuk Lembar Kerja 17 Butir ===
function makeCompositeKey(unitName: string, jabatan: string): string {
  return `uk::${unitName.trim().toLowerCase()}|${normalizeJabatan(jabatan)}`;
}

let cachedWorksheetMap: Record<string, AnjabWorksheetData> | null = null;
let storageListenerAttached = false;

function ensureWorksheetStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return;
  storageListenerAttached = true;
  window.addEventListener('storage', (e) => {
    if (e.key === WORKSHEET_STORAGE_KEY || e.key === null) {
      cachedWorksheetMap = null;
    }
  });
}

export function loadSavedWorksheets(): Record<string, AnjabWorksheetData> {
  ensureWorksheetStorageListener();
  if (cachedWorksheetMap) return cachedWorksheetMap;
  try {
    if (typeof localStorage === 'undefined') {
      cachedWorksheetMap = {};
      return cachedWorksheetMap;
    }
    const raw = localStorage.getItem(WORKSHEET_STORAGE_KEY);
    if (!raw) {
      cachedWorksheetMap = {};
      return cachedWorksheetMap;
    }
    const parsed = JSON.parse(raw);
    cachedWorksheetMap =
      parsed && typeof parsed === 'object'
        ? (parsed as Record<string, AnjabWorksheetData>)
        : {};
    return cachedWorksheetMap;
  } catch {
    cachedWorksheetMap = {};
    return cachedWorksheetMap;
  }
}

export function persistWorksheetMap(map: Record<string, AnjabWorksheetData>): void {
  cachedWorksheetMap = map;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WORKSHEET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan quota localStorage secara aman
  }
}

export function getSavedWorksheet(pos: AbkPosition): AnjabWorksheetData | null {
  const map = loadSavedWorksheets();
  return (
    map[pos.id] ||
    map[makeCompositeKey(pos.unitName, pos.jabatan)] ||
    null
  );
}

export function hasSavedWorksheet(pos: AbkPosition): boolean {
  return getSavedWorksheet(pos) !== null;
}

export function saveWorksheetForPosition(
  pos: AbkPosition,
  data: AnjabWorksheetData
): AnjabWorksheetData {
  const map = loadSavedWorksheets();
  const saved: AnjabWorksheetData = {
    ...data,
    wke: getWkeForTimeUnit(data.timeUnitMode),
    hasilKerjaRingkasan: data.hasilKerjaRingkasan?.trim() || buildHasilKerjaSummary(data.tugasPokok),
    updatedAt: new Date().toISOString(),
    isCustomSaved: true,
  };
  map[pos.id] = saved;
  map[makeCompositeKey(pos.unitName, data.namaJabatan)] = saved;
  if (normalizeJabatan(pos.jabatan) !== normalizeJabatan(data.namaJabatan)) {
    delete map[makeCompositeKey(pos.unitName, pos.jabatan)];
  }
  persistWorksheetMap(map);
  return saved;
}

/**
 * Menyimpan hasil ekstraksi tugas pokok dari impor Excel/CSV Smart Adaptive Parser
 * agar Lembar Kerja 17 Butir langsung terisi baris tugas asli saat dibuka.
 */
export function saveExtractedWorksheetsBatch(
  entries: Array<{
    unitName: string;
    namaJabatan: string;
    kelasJabatan: number;
    timeUnit: 'MENIT' | 'JAM';
    tasks: AnjabTaskRow[];
    sourceFileName: string;
    ikhtisarJabatan?: string;
    kodeJabatan?: string;
  }>
): number {
  if (entries.length === 0) return 0;
  const map = loadSavedWorksheets();
  let count = 0;

  for (const entry of entries) {
    if (!entry.unitName.trim() || !entry.namaJabatan.trim() || entry.tasks.length === 0) continue;
    const basePos: AbkPosition = {
      id: '',
      unitId: '',
      unitName: entry.unitName,
      cluster: entry.unitName.toLowerCase().includes('labkesda')
        ? 'LABKESDA'
        : entry.unitName.toLowerCase().includes('puskesmas')
          ? 'PUSKESMAS'
          : 'DINKES',
      jabatan: entry.namaJabatan,
      kelasJabatan: entry.kelasJabatan,
      standarAbk: 1,
      kuotaKemenkes: 0,
      usulanFormasi: 0,
    };
    const template = buildDefaultWorksheet(basePos);
    const merged: AnjabWorksheetData = {
      ...template,
      namaJabatan: entry.namaJabatan,
      kodeJabatan: entry.kodeJabatan?.trim() || template.kodeJabatan,
      ikhtisarJabatan: entry.ikhtisarJabatan?.trim() || template.ikhtisarJabatan,
      timeUnitMode: entry.timeUnit,
      wke: getWkeForTimeUnit(entry.timeUnit),
      tugasPokok: entry.tasks,
      hasilKerjaRingkasan: buildHasilKerjaSummary(entry.tasks),
      kelasJabatan: entry.kelasJabatan,
      sourceFileName: entry.sourceFileName,
      sourceKind: 'excel_impor',
      updatedAt: new Date().toISOString(),
      isCustomSaved: true,
    };
    map[makeCompositeKey(entry.unitName, entry.namaJabatan)] = merged;
    count++;
  }

  if (count > 0) persistWorksheetMap(map);
  return count;
}

/**
 * Menyinkronkan perubahan Kelas Jabatan (KL) ke Lembar Kerja 17 Butir tersimpan
 * sehingga Butir 17.0 selalu selaras dengan Sub-Tab 1 & Sub-Tab 2.
 */
export function syncSavedWorksheetKelas(
  updates: Array<{ id?: string; unitName: string; jabatan: string; kelasJabatan: number }>
): number {
  if (updates.length === 0) return 0;
  const map = loadSavedWorksheets();
  let changed = 0;

  for (const upd of updates) {
    const cleanKl = Math.max(1, Math.min(20, Math.round(Number(upd.kelasJabatan) || 7)));
    const compositeKey = makeCompositeKey(upd.unitName, upd.jabatan);
    if (upd.id && map[upd.id] && map[upd.id].kelasJabatan !== cleanKl) {
      map[upd.id] = {
        ...map[upd.id],
        kelasJabatan: cleanKl,
        updatedAt: new Date().toISOString(),
      };
      changed++;
    }
    if (map[compositeKey] && map[compositeKey].kelasJabatan !== cleanKl) {
      map[compositeKey] = {
        ...map[compositeKey],
        kelasJabatan: cleanKl,
        updatedAt: new Date().toISOString(),
      };
      changed++;
    }
  }

  if (changed > 0) persistWorksheetMap(map);
  return changed;
}

/**
 * Mengambil Lembar Kerja aktif: memprioritaskan data tersimpan/impor asli,
 * lalu fallback ke template resmi 17 Butir sesuai nama jabatan.
 * Kelas Jabatan (KL) selalu tersinkronisasi dari posisi Peta Jabatan terbaru.
 */
export function resolveWorksheetForPosition(pos: AbkPosition): AnjabWorksheetData {
  const saved = getSavedWorksheet(pos);
  const validPosKl =
    Number.isFinite(pos.kelasJabatan) && pos.kelasJabatan >= 1 && pos.kelasJabatan <= 20
      ? pos.kelasJabatan
      : undefined;
  if (saved) {
    return {
      ...saved,
      namaJabatan: pos.jabatan,
      kelasJabatan: validPosKl ?? saved.kelasJabatan,
      wke: getWkeForTimeUnit(saved.timeUnitMode),
    };
  }
  const built = buildDefaultWorksheet(pos);
  return validPosKl !== undefined ? { ...built, kelasJabatan: validPosKl } : built;
}

export interface ExportWorksheetContext {
  unitName: string;
  eksistingAktif?: number;
  kuotaKemenkes?: number;
  selisih?: number;
  usulanFormasi?: number;
  settings?: Partial<AppSettings>;
}

/**
 * Membangun file Excel resmi Format 17 Butir Informasi Jabatan (PermenPAN-RB No. 1/2020)
 * lengkap dengan rumus hidup Excel untuk Kebutuhan Pegawai, Total Desimal, dan Pembulatan ABK.
 */
export function buildAnjab17ButirWorkbook(
  data: AnjabWorksheetData,
  context?: ExportWorksheetContext
): XLSX.WorkBook {
  const totals = computeWorksheetTotals(data.tugasPokok, data.timeUnitMode);
  const unitLabel = context?.unitName || data.unitKerja.pelaksana || '-';
  const instansi =
    context?.settings?.namaInstansi ||
    'DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KELUARGA BERENCANA KABUPATEN KUPANG';

  const sourceLabel = data.sourceFileName
    ? `Acuan: PermenPAN-RB Nomor 1 Tahun 2020 · Sumber: ${data.sourceFileName}`
    : 'Acuan: PermenPAN-RB Nomor 1 Tahun 2020';

  const rows: unknown[][] = [
    ['PEMERINTAH KABUPATEN KUPANG'],
    [instansi.toUpperCase()],
    ['FORMULIR INFORMASI JABATAN & ANALISIS BEBAN KERJA (17 BUTIR RESMI)'],
    [sourceLabel],
    [],
    ['1.0', 'NAMA JABATAN', data.namaJabatan, '', '', '', ''],
    ['2.0', 'KODE JABATAN', data.kodeJabatan, '', '', '', ''],
    ['3.0', 'UNIT KERJA', '', '', '', '', ''],
    ['3.1', '   a. JPT Utama', data.unitKerja.jptUtama || '-', '', '', '', ''],
    ['3.2', '   b. JPT Madya', data.unitKerja.jptMadya || '-', '', '', '', ''],
    ['3.3', '   c. JPT Pratama', data.unitKerja.jptPratama || '-', '', '', '', ''],
    ['3.4', '   d. Administrator', data.unitKerja.administrator || '-', '', '', '', ''],
    ['3.5', '   e. Pengawas / UPTD', data.unitKerja.pengawas || unitLabel, '', '', '', ''],
    ['3.6', '   f. Pelaksana / Unit Kerja', data.unitKerja.pelaksana || unitLabel, '', '', '', ''],
    ['4.0', 'IKHTISAR JABATAN', data.ikhtisarJabatan, '', '', '', ''],
    ['5.0', 'KUALIFIKASI JABATAN', '', '', '', '', ''],
    ['5.1', '   a. Pendidikan Formal', data.kualifikasiJabatan.pendidikanFormal, '', '', '', ''],
    ['5.2', '   b. Pendidikan & Pelatihan', data.kualifikasiJabatan.pendidikanPelatihan, '', '', '', ''],
    ['5.3', '   c. Pengalaman Kerja', data.kualifikasiJabatan.pengalamanKerja, '', '', '', ''],
    [],
    [
      '6.0',
      `TUGAS POKOK & ANALISIS BEBAN KERJA (Satuan: ${data.timeUnitMode} · WKE = ${totals.wke.toLocaleString('id-ID')})`,
      '',
      '',
      '',
      '',
      '',
    ],
    [
      'NO',
      'URAIAN TUGAS',
      'HASIL KERJA',
      'JUMLAH HASIL',
      `WAKTU PENYELESAIAN (${data.timeUnitMode})`,
      `WAKTU EFEKTIF (${data.timeUnitMode})`,
      'KEBUTUHAN PEGAWAI',
    ],
  ];

  const firstTaskRowExcel = rows.length + 1; // 1-indexed Excel row number
  data.tugasPokok.forEach((task, idx) => {
    const excelRow = firstTaskRowExcel + idx;
    rows.push([
      idx + 1,
      task.uraian,
      task.hasilKerja,
      Number(task.jumlahHasil) || 0,
      Number(task.waktuPenyelesaian) || 0,
      totals.wke,
      { f: `ROUND((D${excelRow}*E${excelRow})/F${excelRow},4)`, v: totals.rowResults[idx] },
    ]);
  });

  const lastTaskRowExcel = firstTaskRowExcel + Math.max(0, data.tugasPokok.length - 1);
  const sumFormula =
    data.tugasPokok.length > 0
      ? { f: `SUM(G${firstTaskRowExcel}:G${lastTaskRowExcel})`, v: totals.totalDesimal }
      : 0;
  const roundFormula =
    data.tugasPokok.length > 0
      ? { f: `ROUND(SUM(G${firstTaskRowExcel}:G${lastTaskRowExcel}),0)`, v: totals.pembulatanAbk }
      : 0;

  rows.push([
    '',
    'JUMLAH TOTAL (DESIMAL)',
    '',
    totals.totalJumlahHasil,
    '',
    totals.wke,
    sumFormula,
  ]);
  rows.push([
    '',
    'PEMBULATAN KEBUTUHAN PEGAWAI / ABK (K)',
    '',
    '',
    '',
    '',
    roundFormula,
  ]);

  if (context && typeof context.eksistingAktif === 'number') {
    const selisih = context.eksistingAktif - totals.pembulatanAbk;
    const kuota = context.kuotaKemenkes ?? 0;
    const usulan = selisih < 0 ? Math.max(0, Math.abs(selisih) - kuota) : 0;
    rows.push(['', 'Eksisting Aktif (B) — tanpa Tubel', '', context.eksistingAktif, '', 'Selisih (B - K)', selisih]);
    rows.push(['', 'Kuota Kemenkes', '', kuota, '', 'Usulan Formasi Baru', usulan]);
  }

  rows.push(
    [],
    ['7.0', 'HASIL KERJA', data.hasilKerjaRingkasan || buildHasilKerjaSummary(data.tugasPokok), '', '', '', ''],
    ['8.0', 'BAHAN KERJA', data.bahanKerja, '', '', '', ''],
    ['9.0', 'PERANGKAT KERJA', data.perangkatKerja, '', '', '', ''],
    ['10.0', 'TANGGUNG JAWAB', data.tanggungJawab, '', '', '', ''],
    ['11.0', 'WEWENANG', data.wewenang, '', '', '', ''],
    ['12.0', 'KORELASI JABATAN', data.korelasiJabatan, '', '', '', ''],
    ['13.0', 'KONDISI LINGKUNGAN KERJA', data.kondisiLingkunganKerja, '', '', '', ''],
    ['14.0', 'RISIKO BAHAYA', data.risikoBahaya, '', '', '', ''],
    ['15.0', 'SYARAT JABATAN', '', '', '', '', ''],
    ['15.1', '   a. Keterampilan Kerja', data.syaratJabatan.keterampilanKerja, '', '', '', ''],
    ['15.2', '   b. Bakat Kerja', data.syaratJabatan.bakatKerja, '', '', '', ''],
    ['15.3', '   c. Temperamen Kerja', data.syaratJabatan.temperamenKerja, '', '', '', ''],
    ['15.4', '   d. Minat Kerja', data.syaratJabatan.minatKerja, '', '', '', ''],
    ['15.5', '   e. Upaya Fisik', data.syaratJabatan.upayaFisik, '', '', '', ''],
    ['15.6', '   f. Kondisi Fisik', data.syaratJabatan.kondisiFisik, '', '', '', ''],
    ['15.7', '   g. Fungsi Pekerjaan', data.syaratJabatan.fungsiPekerjaan, '', '', '', ''],
    ['16.0', 'PRESTASI KERJA YANG DIHARAPKAN', data.prestasiKerja, '', '', '', ''],
    ['17.0', 'KELAS JABATAN', `KL ${data.kelasJabatan}`, '', '', '', ''],
    [],
    ['', 'Oelamasi, ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), '', '', '', '', ''],
    ['', 'Kasubag Umum dan Kepegawaian', '', '', 'Kepala Dinas Kesehatan, P2KB', '', ''],
    [],
    [],
    [
      '',
      context?.settings?.namaKasubag || '................................',
      '',
      '',
      context?.settings?.namaKadis || '................................',
      '',
      '',
    ],
    [
      '',
      context?.settings?.nipKasubag ? `NIP. ${context.settings.nipKasubag}` : 'NIP. -',
      '',
      '',
      context?.settings?.nipKadis ? `NIP. ${context.settings.nipKadis}` : 'NIP. -',
      '',
      '',
    ]
  );

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 48 },
    { wch: 24 },
    { wch: 15 },
    { wch: 22 },
    { wch: 20 },
    { wch: 18 },
  ];

  // Merge header judul & baris keterangan 1.0–5.0, 7.0–17.0 agar rapi seperti format Excel resmi
  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 6 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 6 } },
  ];
  for (let r = 5; r < rows.length; r++) {
    const code = String(rows[r][0] ?? '');
    if (/^(1\.0|2\.0|3\.[1-6]|4\.0|5\.[1-3]|7\.0|8\.0|9\.0|10\.0|11\.0|12\.0|13\.0|14\.0|15\.[1-7]|16\.0|17\.0)$/.test(code)) {
      merges.push({ s: { r, c: 2 }, e: { r, c: 6 } });
    } else if (/^(3\.0|5\.0|6\.0|15\.0)$/.test(code)) {
      merges.push({ s: { r, c: 1 }, e: { r, c: 6 } });
    }
  }
  ws['!merges'] = merges;

  const wb = XLSX.utils.book_new();
  const safeSheetName = (data.namaJabatan || 'Anjab 17 Butir')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31) || 'Anjab 17 Butir';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  return wb;
}

export function exportAnjab17ButirExcel(
  data: AnjabWorksheetData,
  context?: ExportWorksheetContext
): void {
  const wb = buildAnjab17ButirWorkbook(data, context);
  const safeSlug = `${data.namaJabatan}_${context?.unitName || ''}`
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  XLSX.writeFile(wb, `Anjab_ABK_17_Butir_${safeSlug || 'Jabatan'}.xlsx`);
}

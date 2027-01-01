import type ExcelJS from 'exceljs';

/**
 * Kop Surat Resmi Pemerintah Kabupaten Kupang —
 * Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana.
 * Satu sumber kebenaran untuk seluruh ekspor Excel (.xlsx), CSV, dan cetak PDF.
 */
export const OFFICIAL_KOP_SURAT = {
  logoPath: '/assets/aistudio/image_2878e2c5.png',
  line1: 'PEMERINTAH KABUPATEN KUPANG',
  line2: 'DINAS KESEHATAN, PENGENDALIAN PENDUDUK',
  line3: 'DAN KELUARGA BERENCANA',
  line4: 'JL. Timor Raya Km.32, Naibonat - Kupang Timur',
} as const;

export const OFFICIAL_KOP_LINES = [
  OFFICIAL_KOP_SURAT.line1,
  OFFICIAL_KOP_SURAT.line2,
  OFFICIAL_KOP_SURAT.line3,
  OFFICIAL_KOP_SURAT.line4,
] as const;

let cachedLogoBase64: string | null = null;
let logoLoadPromise: Promise<string | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Memuat lambang resmi Pemerintah Kabupaten Kupang (PNG transparan) sebagai base64
 * dengan cache memori agar ekspor berulang berlangsung instan.
 */
export async function fetchKopLogoBase64(): Promise<string | null> {
  if (cachedLogoBase64) return cachedLogoBase64;
  if (typeof fetch !== 'function' || typeof btoa !== 'function') return null;
  if (logoLoadPromise) return logoLoadPromise;

  logoLoadPromise = (async () => {
    try {
      const res = await fetch(OFFICIAL_KOP_SURAT.logoPath, { cache: 'force-cache' });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      cachedLogoBase64 = b64;
      return b64;
    } catch {
      return null;
    } finally {
      logoLoadPromise = null;
    }
  })();

  return logoLoadPromise;
}

export interface ApplyKopSuratOptions {
  /** Opsional: Judul dokumen di bawah garis ganda Kop Surat */
  docTitle?: string;
  /** Opsional: Subjudul / periode cetak di bawah judul dokumen */
  docSubtitle?: string;
  /** Jumlah kolom di sisi kiri yang disediakan untuk logo (default otomatis: 2 jika col A sempit) */
  logoSpanCols?: number;
  /** Lebar gambar logo dalam px (tinggi proporsional 300:289) */
  logoWidthPx?: number;
}

const EMU_PER_PX = 9525;

/** Estimasi presisi lebar kolom Excel (ECMA-376 @ 96 DPI: Calibri 11pt MDW = 7px + 5px padding) */
function colCharsToPx(widthChars: number): number {
  return Math.max(24, Math.round(widthChars * 7 + 5));
}

/**
 * Mengubah koordinat X (piksel) menjadi anchor native ExcelJS dalam satuan EMU
 * agar posisi gambar presisi 100% pada kolom lebar maupun sempit (menghindari
 * bug ExcelJS yang mengasumsikan lebar kolom tetap ~37px untuk offset pecahan).
 */
function pxToExcelNativeAnchor(
  targetPx: number,
  colWidthsPx: number[]
): { nativeCol: number; nativeColOff: number } {
  const safeTarget = Math.max(0, Math.round(targetPx));
  let acc = 0;
  for (let i = 0; i < colWidthsPx.length; i++) {
    const w = colWidthsPx[i];
    if (acc + w > safeTarget) {
      const offsetPx = Math.max(0, Math.min(w - 1, safeTarget - acc));
      return {
        nativeCol: i,
        nativeColOff: Math.round(offsetPx * EMU_PER_PX),
      };
    }
    acc += w;
  }
  return {
    nativeCol: Math.max(0, colWidthsPx.length - 1),
    nativeColOff: 0,
  };
}

/**
 * Memasang Kop Surat resmi (Logo Kabupaten Kupang rapat & presisi di sebelah kiri 4 baris teks
 * yang tepat di tengah + garis bawah ganda) pada bagian atas worksheet ExcelJS.
 * Mengembalikan indeks baris 1-based berikutnya yang siap dipakai untuk header tabel.
 */
export function applyKopSuratToExcelSheet(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet,
  totalColumns: number,
  logoBase64: string | null,
  options?: ApplyKopSuratOptions
): number {
  const safeTotalCols = Math.max(4, totalColumns);
  const rowSpecs: Array<{
    rowNum: number;
    text: string;
    size: number;
    bold: boolean;
    height: number;
  }> = [
    { rowNum: 1, text: OFFICIAL_KOP_SURAT.line1, size: 12, bold: true, height: 20 },
    { rowNum: 2, text: OFFICIAL_KOP_SURAT.line2, size: 13, bold: true, height: 21 },
    { rowNum: 3, text: OFFICIAL_KOP_SURAT.line3, size: 13, bold: true, height: 21 },
    { rowNum: 4, text: OFFICIAL_KOP_SURAT.line4, size: 10.5, bold: false, height: 19 },
  ];

  // Tinggi total blok Kop Surat: (20 + 21 + 21 + 19) pt = 81 pt = 108 px @ 96 DPI
  const totalHeaderHpx = rowSpecs.reduce((sum, r) => sum + r.height * (96 / 72), 0);
  const widthPx = options?.logoWidthPx ?? 90;
  const heightPx = Math.round(widthPx * (289 / 300));
  const rowOffPx = Math.max(2, (totalHeaderHpx - heightPx) / 2);
  const gapPx = 20;
  // Lebar riil metrik Arial 13pt bold "DINAS KESEHATAN, PENGENDALIAN PENDUDUK" @ 96 DPI = 417.9 px
  const textBlockWpx = 418;

  const colWidthsPx: number[] = [];
  let totalWpx = 0;
  for (let c = 1; c <= safeTotalCols; c++) {
    const wpx = colCharsToPx(worksheet.getColumn(c).width ?? 14);
    colWidthsPx.push(wpx);
    totalWpx += wpx;
  }

  // Jika sheet cukup lebar sehingga (logo + celah + teks) muat di sekitar titik tengah:
  // merge penuh 1..safeTotalCols agar 4 baris teks tepat di tengah, lalu posisikan logo
  // tepat gapPx di sebelah kiri garis terpanjang menggunakan koordinat EMU presisi.
  const sideSpace = (totalWpx - textBlockWpx) / 2;
  const canFloatNextToCenteredText = sideSpace >= widthPx + gapPx + 8;

  let textStartCol = 1;
  let logoAnchor: { nativeCol: number; nativeColOff: number };

  if (canFloatNextToCenteredText) {
    textStartCol = 1;
    const logoLeftPx = Math.max(6, Math.round(sideSpace - widthPx - gapPx));
    logoAnchor = pxToExcelNativeAnchor(logoLeftPx, colWidthsPx);
  } else {
    // Sheet sempit: sediakan kolom kiri khusus logo agar tidak pernah menimpa teks
    const firstColWidth = worksheet.getColumn(1).width ?? 14;
    const logoSpanCols =
      options?.logoSpanCols ??
      (safeTotalCols >= 6 && firstColWidth < 12 ? 2 : 1);
    let leftZonePx = colWidthsPx.slice(0, logoSpanCols).reduce((s, w) => s + w, 0);
    const minLeftZonePx = widthPx + gapPx;
    if (leftZonePx < minLeftZonePx) {
      const targetLastPx = colWidthsPx[logoSpanCols - 1] + (minLeftZonePx - leftZonePx);
      const nextChars = Math.ceil((targetLastPx - 5) / 7);
      worksheet.getColumn(logoSpanCols).width = nextChars;
      colWidthsPx[logoSpanCols - 1] = colCharsToPx(nextChars);
      leftZonePx = colWidthsPx.slice(0, logoSpanCols).reduce((s, w) => s + w, 0);
    }
    textStartCol = Math.min(logoSpanCols + 1, safeTotalCols);
    // Rapatkan logo ke sisi kanan area kiri agar tetap dekat dengan blok teks
    const snugLeftPx = Math.max(4, leftZonePx - widthPx - Math.round(gapPx * 0.6));
    logoAnchor = pxToExcelNativeAnchor(snugLeftPx, colWidthsPx);
    worksheet.mergeCells(1, 1, 4, logoSpanCols);
  }

  for (const spec of rowSpecs) {
    const row = worksheet.getRow(spec.rowNum);
    row.height = spec.height;
    worksheet.mergeCells(spec.rowNum, textStartCol, spec.rowNum, safeTotalCols);
    const cell = worksheet.getCell(spec.rowNum, textStartCol);
    cell.value = spec.text;
    cell.font = {
      name: 'Arial',
      size: spec.size,
      bold: spec.bold,
      color: { argb: 'FF0F172A' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: false,
    };
  }

  // Garis bawah ganda resmi sepanjang Kop Surat (baris 4)
  for (let c = 1; c <= safeTotalCols; c++) {
    const cell = worksheet.getCell(4, c);
    cell.border = {
      ...cell.border,
      bottom: { style: 'double', color: { argb: 'FF0F172A' } },
    };
  }

  // Tempel lambang Kabupaten Kupang PNG dengan offset EMU absolut agar presisi di Excel & Google Sheets
  if (logoBase64) {
    const imageId = workbook.addImage({
      base64: `data:image/png;base64,${logoBase64}`,
      extension: 'png',
    });
    worksheet.addImage(imageId, {
      tl: {
        nativeCol: logoAnchor.nativeCol,
        nativeColOff: logoAnchor.nativeColOff,
        nativeRow: 0,
        nativeRowOff: Math.round(rowOffPx * EMU_PER_PX),
      },
      ext: { width: widthPx, height: heightPx },
      editAs: 'oneCell',
    } as unknown as ExcelJS.ImagePosition & { editAs: string });
  }

  // Baris jeda tipis
  worksheet.getRow(5).height = 8;
  let nextRow = 6;

  if (options?.docTitle) {
    worksheet.mergeCells(nextRow, 1, nextRow, safeTotalCols);
    const titleCell = worksheet.getCell(nextRow, 1);
    titleCell.value = options.docTitle;
    titleCell.font = {
      name: 'Arial',
      size: 11,
      bold: true,
      color: { argb: 'FF134E4A' },
    };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(nextRow).height = 20;
    nextRow++;
  }

  if (options?.docSubtitle) {
    worksheet.mergeCells(nextRow, 1, nextRow, safeTotalCols);
    const subCell = worksheet.getCell(nextRow, 1);
    subCell.value = options.docSubtitle;
    subCell.font = {
      name: 'Arial',
      size: 9.5,
      italic: true,
      color: { argb: 'FF475569' },
    };
    subCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(nextRow).height = 16;
    nextRow++;
  }

  if (options?.docTitle || options?.docSubtitle) {
    worksheet.getRow(nextRow).height = 6;
    nextRow++;
  }

  return nextRow;
}

/**
 * Mengisi satu worksheet ExcelJS lengkap dengan Kop Surat resmi + header tabel berwarna +
 * border rapi + lebar kolom otomatis.
 */
export function populateStyledExcelSheet(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet,
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
  logoBase64: string | null,
  options?: {
    colWidths?: readonly number[];
    docTitle?: string;
    docSubtitle?: string;
    headerBgArgb?: string;
    logoSpanCols?: number;
  }
): void {
  const totalCols = Math.max(1, headers.length);

  // Set column widths first so logoSpanCols calculation is accurate
  for (let c = 0; c < totalCols; c++) {
    const requestedWidth = options?.colWidths?.[c];
    const headerLen = String(headers[c] || '').length;
    worksheet.getColumn(c + 1).width = requestedWidth ?? Math.max(14, Math.min(38, headerLen + 6));
  }

  const headerRowNum = applyKopSuratToExcelSheet(workbook, worksheet, totalCols, logoBase64, {
    docTitle: options?.docTitle,
    docSubtitle: options?.docSubtitle,
    logoSpanCols: options?.logoSpanCols,
  });

  // Table header row
  const headerRow = worksheet.getRow(headerRowNum);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = {
      name: 'Arial',
      size: 9.5,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options?.headerBgArgb ?? 'FF115E59' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0F172A' } },
      bottom: { style: 'thin', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Table body rows
  rows.forEach((rowValues, rIdx) => {
    const excelRow = worksheet.getRow(headerRowNum + 1 + rIdx);
    const isAlt = rIdx % 2 === 1;
    rowValues.forEach((val, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1);
      cell.value = val === undefined || val === null ? '' : (val as ExcelJS.CellValue);
      cell.font = {
        name: 'Arial',
        size: 9.5,
        color: { argb: 'FF0F172A' },
      };
      if (isAlt) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: typeof val === 'number' ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  // Print setup (landscape when wide)
  worksheet.pageSetup = {
    orientation: totalCols > 7 ? 'landscape' : 'portrait',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
}

/** Mengunduh workbook ExcelJS sebagai berkas .xlsx di browser */
export async function downloadExcelJsWorkbook(
  workbook: ExcelJS.Workbook,
  filename: string
): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Helper instan untuk mengekspor tabel apa pun menjadi berkas .xlsx resmi lengkap
 * dengan Kop Surat Logo Kabupaten Kupang + 4 baris identitas instansi.
 */
export async function exportStyledExcelTable(params: {
  filename: string;
  sheetName: string;
  headers: readonly string[];
  rows: readonly (readonly unknown[])[];
  docTitle?: string;
  docSubtitle?: string;
  colWidths?: readonly number[];
  headerBgArgb?: string;
}): Promise<void> {
  const ExcelJSModule = await import('exceljs');
  const ExcelJSCtor = ExcelJSModule.default ?? ExcelJSModule;
  const wb = new ExcelJSCtor.Workbook();
  wb.creator = 'PANDAWA-DINKESP2KB Kabupaten Kupang';
  wb.created = new Date();
  const logoBase64 = await fetchKopLogoBase64();
  const safeSheet =
    params.sheetName.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Data';
  const ws = wb.addWorksheet(safeSheet);
  populateStyledExcelSheet(wb, ws, params.headers, params.rows, logoBase64, {
    colWidths: params.colWidths,
    docTitle: params.docTitle,
    docSubtitle: params.docSubtitle,
    headerBgArgb: params.headerBgArgb,
  });
  await downloadExcelJsWorkbook(wb, params.filename);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import {
  OFFICIAL_KOP_LINES,
  OFFICIAL_KOP_SURAT,
  populateStyledExcelSheet,
} from './kopSurat';

test('OFFICIAL_KOP_SURAT matches official Kabupaten Kupang letterhead text precisely', () => {
  assert.deepEqual(OFFICIAL_KOP_LINES, [
    'PEMERINTAH KABUPATEN KUPANG',
    'DINAS KESEHATAN, PENGENDALIAN PENDUDUK',
    'DAN KELUARGA BERENCANA',
    'JL. Timor Raya Km.32, Naibonat - Kupang Timur',
  ]);
  assert.equal(OFFICIAL_KOP_SURAT.logoPath, '/assets/aistudio/image_2878e2c5.png');
});

test('populateStyledExcelSheet embeds Kabupaten Kupang PNG logo, exact 4-line Kop Surat, double border, and keeps round-trip SheetJS readability', async () => {
  const logoFullPath = path.join(process.cwd(), 'public', 'assets', 'aistudio', 'image_2878e2c5.png');
  const logoBase64 = fs.readFileSync(logoFullPath).toString('base64');

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Template ABK 6 Kolom');
  const headers = ['NO', 'UNIT KERJA', 'NAMA JABATAN', 'KL', 'ABK (K)', 'REKOM KEMENKES'];
  const rows = [[1, 'Puskesmas Tarus', 'Dokter Ahli Muda', 10, 2, 2]];

  populateStyledExcelSheet(wb, ws, headers, rows, logoBase64, {
    colWidths: [8, 36, 38, 10, 14, 18],
    docTitle: 'TEMPLATE PETA JABATAN & ABK (6 KOLOM BAKU)',
  });

  // Verify embedded PNG logo image present
  assert.equal(ws.getImages().length, 1, 'should embed 1 Kabupaten Kupang logo PNG image');

  // Verify exact 4-line Kop Surat text in rows 1-4 (merged full width 1..6 when sheet is wide enough)
  assert.equal(ws.getCell(1, 1).value, 'PEMERINTAH KABUPATEN KUPANG');
  assert.equal(ws.getCell(2, 1).value, 'DINAS KESEHATAN, PENGENDALIAN PENDUDUK');
  assert.equal(ws.getCell(3, 1).value, 'DAN KELUARGA BERENCANA');
  assert.equal(ws.getCell(4, 1).value, 'JL. Timor Raya Km.32, Naibonat - Kupang Timur');
  assert.equal(ws.getCell(4, 1).border?.bottom?.style, 'double');
  assert.equal(ws.getCell(4, 6).border?.bottom?.style, 'double');

  // Verify exact pixel gap (20px) and vertical centering from raw EMU native anchors
  const EMU = 9525;
  const widths = [8, 36, 38, 10, 14, 18];
  const colsPx = widths.map((w) => Math.round(w * 7 + 5));
  const totalWpx = colsPx.reduce((a, b) => a + b, 0);
  const tl = ws.getImages()[0].range.tl as unknown as {
    nativeCol: number;
    nativeColOff: number;
    nativeRow: number;
    nativeRowOff: number;
  };
  const ext = (ws.getImages()[0].range as unknown as { ext: { width: number; height: number } }).ext;
  const logoLeftPx = colsPx.slice(0, tl.nativeCol).reduce((a, b) => a + b, 0) + tl.nativeColOff / EMU;
  const textStartPx = (totalWpx - 418) / 2;
  const gapPx = textStartPx - (logoLeftPx + ext.width);
  assert.ok(Math.abs(gapPx - 20) <= 1.5, `expected ~20px gap on 6-col sheet, got ${gapPx.toFixed(1)}px`);
  assert.equal(tl.nativeRow, 0);
  assert.ok(Math.abs(tl.nativeRowOff / EMU - (108 - ext.height) / 2) <= 1, 'logo should be vertically centered');

  // Write to XLSX buffer and verify SheetJS reads both Kop Surat and table header row cleanly
  const buffer = await wb.xlsx.writeBuffer();
  const parsed = XLSX.read(buffer, { type: 'buffer' });
  const sheet = parsed.Sheets[parsed.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const headerIdx = matrix.findIndex(
    (r) => String(r[1] || '').trim() === 'UNIT KERJA' && String(r[2] || '').trim() === 'NAMA JABATAN'
  );
  assert.ok(headerIdx >= 5, `expected header row after Kop Surat, got index ${headerIdx}`);
  assert.equal(String(matrix[headerIdx + 1][2]), 'Dokter Ahli Muda');
});

test('populateStyledExcelSheet keeps Kabupaten Kupang logo exactly ~20px beside centered Kop Surat on wide 13-col and 22-col sheets', () => {
  const logoFullPath = path.join(process.cwd(), 'public', 'assets', 'aistudio', 'image_2878e2c5.png');
  const logoBase64 = fs.readFileSync(logoFullPath).toString('base64');
  const EMU = 9525;

  const cases: Array<{ name: string; widths: number[] }> = [
    { name: 'DUK 13-col', widths: [6, 20, 26, 12, 16, 14, 16, 16, 22, 16, 16, 20, 20] },
    {
      name: 'Master Pegawai 22-col',
      widths: [5, 30, 14, 10, 14, 22, 20, 18, 20, 10, 28, 16, 12, 22, 15, 24, 24, 18, 26, 34, 22, 18],
    },
  ];

  for (const tc of cases) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(tc.name);
    const headers = tc.widths.map((_, i) => `KOLOM ${i + 1}`);
    const rows = [tc.widths.map((_, i) => `VAL ${i + 1}`)];

    populateStyledExcelSheet(wb, ws, headers, rows, logoBase64, {
      colWidths: tc.widths,
      docTitle: tc.name.toUpperCase(),
    });

    assert.equal(ws.getCell(1, 1).value, 'PEMERINTAH KABUPATEN KUPANG');
    const colsPx = tc.widths.map((w) => Math.round(w * 7 + 5));
    const totalWpx = colsPx.reduce((a, b) => a + b, 0);
    const tl = ws.getImages()[0].range.tl as unknown as { nativeCol: number; nativeColOff: number };
    const ext = (ws.getImages()[0].range as unknown as { ext: { width: number } }).ext;
    const logoLeftPx = colsPx.slice(0, tl.nativeCol).reduce((a, b) => a + b, 0) + tl.nativeColOff / EMU;
    const textStartPx = (totalWpx - 418) / 2;
    const gapPx = textStartPx - (logoLeftPx + ext.width);
    assert.ok(
      Math.abs(gapPx - 20) <= 1.5,
      `${tc.name}: expected exact ~20px gap beside centered Kop Surat, got ${gapPx.toFixed(1)}px`
    );
  }
});

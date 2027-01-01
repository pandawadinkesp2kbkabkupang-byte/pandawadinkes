import { OFFICIAL_KOP_LINES } from './kopSurat';

/**
 * Exports structured rows to a UTF-8 BOM CSV file that opens cleanly in Microsoft Excel Indonesia,
 * always prefixed with the official 4-line Pemerintah Kabupaten Kupang letterhead.
 */
function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportCsvFile(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
  docTitle?: string
): void {
  const kopLines = OFFICIAL_KOP_LINES.map((line) => escapeCsvCell(line));
  const titleLines = docTitle ? ['', escapeCsvCell(docTitle)] : [];
  const csvLines = [
    ...kopLines,
    ...titleLines,
    '',
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

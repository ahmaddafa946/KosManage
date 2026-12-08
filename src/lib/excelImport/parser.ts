import * as XLSX from 'xlsx';
import {
  IMPORT_CATEGORY_CONFIGS,
  type ImportCategory,
  type ImportFailureItem,
  type ParsedImportFile,
  type ParsedSheetRow,
} from './types';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 500;

const ALLOWED_EXTENSIONS = ['.xlsx', '.csv'];

export function sanitizeCellString(value: unknown, maxLength = 1000): string {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/\u0000/g, '').trim();
  return str.length > maxLength ? str.slice(0, maxLength) : str;
}

export function normalizeHeaderName(raw: unknown): string {
  return sanitizeCellString(raw, 80)
    .toLowerCase()
    .replace(/\s+/g, '_');
}

export function parseIndonesianNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const raw = sanitizeCellString(value, 60);
  if (!raw) return null;

  // Strip currency prefix (Rp, IDR) and whitespace
  let cleaned = raw.replace(/^(rp\.?|idr)\s*/i, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  // Detect Indonesian formatting: 1.500.000 or 1.500.000,50
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  }

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseFlexibleDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatYmd(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }

  // Excel serial date number (days since 1899-12-30)
  if (typeof value === 'number' && Number.isFinite(value) && value > 20000 && value < 80000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && isValidCalendarDate(parsed.y, parsed.m, parsed.d)) {
      return formatYmd(parsed.y, parsed.m, parsed.d);
    }
    return null;
  }

  const str = sanitizeCellString(value, 40);
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidCalendarDate(y, m, d) ? formatYmd(y, m, d) : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY (lazim di Indonesia)
  const idMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (idMatch) {
    const d = Number(idMatch[1]);
    const m = Number(idMatch[2]);
    const y = Number(idMatch[3]);
    return isValidCalendarDate(y, m, d) ? formatYmd(y, m, d) : null;
  }

  return null;
}

export function normalizePhoneDigits(value: unknown): string {
  const digits = sanitizeCellString(value, 30).replace(/\D/g, '');
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Gagal membaca file CSV.'));
    reader.readAsText(file);
  });
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error('Gagal membaca file Excel.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file Excel.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function parseImportFile(file: File): Promise<ParsedImportFile> {
  const ext = getFileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error('Format file tidak didukung. Gunakan file .xlsx atau .csv.');
  }

  if (file.size === 0) {
    throw new Error('File kosong. Pastikan file berisi header dan minimal satu baris data.');
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 5 MB.');
  }

  let workbook: XLSX.WorkBook;
  if (ext === '.csv') {
    const text = await readFileAsText(file);
    const cleanedText = text.replace(/^\uFEFF/, '');
    // Detect semicolon-delimited CSV commonly exported by Indonesian Excel
    const firstLine = cleanedText.split(/\r?\n/)[0] ?? '';
    const useSemicolon = firstLine.includes(';') && !firstLine.includes(',');
    workbook = XLSX.read(cleanedText, {
      type: 'string',
      FS: useSemicolon ? ';' : ',',
      raw: true,
    });
  } else {
    const buffer = await readFileAsArrayBuffer(file);
    workbook = XLSX.read(buffer, { type: 'array', raw: true });
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File tidak memiliki lembar kerja (sheet) yang valid.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error('File tidak memiliki header kolom.');
  }

  const rawHeaders = (matrix[0] ?? []).map((cell) => normalizeHeaderName(cell));
  const headers = rawHeaders.filter((h) => h.length > 0);
  if (headers.length === 0) {
    throw new Error('Header kolom pada baris pertama kosong.');
  }

  const dataRows = matrix.slice(1).filter((row) =>
    row.some((cell) => sanitizeCellString(cell, 50).length > 0),
  );

  if (dataRows.length === 0) {
    throw new Error('File tidak memiliki baris data untuk diimpor.');
  }

  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris (${dataRows.length}) melebihi batas maksimal ${MAX_IMPORT_ROWS} baris per sekali import.`,
    );
  }

  const rows: ParsedSheetRow[] = dataRows.map((cells, idx) => {
    const values: Record<string, unknown> = {};
    rawHeaders.forEach((header, colIdx) => {
      if (!header) return;
      values[header] = cells[colIdx] ?? '';
    });
    return {
      rowNumber: idx + 2,
      values,
    };
  });

  return {
    fileName: file.name,
    fileSize: file.size,
    headers,
    rows,
  };
}

export function buildTemplateWorkbookBuffer(category: ImportCategory): ArrayBuffer {
  const cfg = IMPORT_CATEGORY_CONFIGS[category];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([cfg.columns, ...cfg.sampleRows]);
  XLSX.utils.book_append_sheet(wb, ws, cfg.shortLabel);
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export function downloadTemplateFile(category: ImportCategory): void {
  const cfg = IMPORT_CATEGORY_CONFIGS[category];
  const buffer = buildTemplateWorkbookBuffer(category);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = cfg.templateFileName;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  // Mitigate spreadsheet formula injection (=, +, -, @) and always quote message cells
  const neutralized = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildErrorReportCsv(failures: ImportFailureItem[]): string {
  const lines = ['Baris,Status,Pesan Kesalahan'];
  for (const item of failures) {
    const joined = item.errors.join('; ');
    lines.push(`${item.rowNumber},${item.status},${escapeCsvCell(joined)}`);
  }
  return lines.join('\n');
}

export function downloadErrorReportCsv(category: ImportCategory, failures: ImportFailureItem[]): void {
  const csv = buildErrorReportCsv(failures);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `laporan_error_import_${category}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

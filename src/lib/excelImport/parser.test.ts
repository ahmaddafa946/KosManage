import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  buildErrorReportCsv,
  buildTemplateWorkbookBuffer,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  parseIndonesianNumber,
  parseFlexibleDate,
  parseImportFile,
} from './parser';

function makeXlsxFile(rows: unknown[][], name = 'test.xlsx'): File {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new File([buf], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

describe('excelImport/parser', () => {
  it('mem-parsing file XLSX valid menjadi array baris bernomor', async () => {
    const file = makeXlsxFile([
      ['room_number', 'floor', 'price', 'status'],
      ['A-01', 1, 'Rp1.500.000', 'available'],
      ['A-02', 1, 1750000, 'maintenance'],
    ]);

    const parsed = await parseImportFile(file);
    expect(parsed.headers).toEqual(['room_number', 'floor', 'price', 'status']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].rowNumber).toBe(2);
    expect(parsed.rows[0].values.room_number).toBe('A-01');
    expect(parsed.rows[1].values.price).toBe(1750000);
  });

  it('mem-parsing file CSV valid (termasuk pemisah titik koma)', async () => {
    const csv = 'room_number;floor;price;status\nB-01;2;1.200.000;available\nB-02;2;1.350.000;available\n';
    const file = new File([csv], 'kamar.csv', { type: 'text/csv' });

    const parsed = await parseImportFile(file);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].values.room_number).toBe('B-01');
    expect(parsed.rows[1].values.room_number).toBe('B-02');
  });

  it('menolak format file yang tidak didukung', async () => {
    const file = new File(['hello'], 'data.pdf', { type: 'application/pdf' });
    await expect(parseImportFile(file)).rejects.toThrow(/format file tidak didukung/i);
  });

  it('menolak file kosong atau tanpa baris data', async () => {
    const emptyFile = makeXlsxFile([['room_number', 'price']]);
    await expect(parseImportFile(emptyFile)).rejects.toThrow(/tidak memiliki baris data/i);
  });

  it('menolak file melebihi batas ukuran atau batas baris', async () => {
    const oversized = new File([new Uint8Array(MAX_IMPORT_FILE_BYTES + 1)], 'besar.csv', {
      type: 'text/csv',
    });
    await expect(parseImportFile(oversized)).rejects.toThrow(/ukuran file melebihi batas/i);

    const manyRows: unknown[][] = [['room_number', 'price']];
    for (let i = 0; i < MAX_IMPORT_ROWS + 1; i++) {
      manyRows.push([`R-${i}`, 1000000]);
    }
    const tooManyFile = makeXlsxFile(manyRows);
    await expect(parseImportFile(tooManyFile)).rejects.toThrow(/melebihi batas maksimal/i);
  });

  it('mengurai format angka Indonesia dan menolak nilai tidak valid', () => {
    expect(parseIndonesianNumber('Rp1.500.000')).toBe(1500000);
    expect(parseIndonesianNumber('Rp 2.750.000,50')).toBe(2750000.5);
    expect(parseIndonesianNumber('750.000')).toBe(750000);
    expect(parseIndonesianNumber(1250000)).toBe(1250000);
    expect(parseIndonesianNumber('abc')).toBeNull();
    expect(parseIndonesianNumber('')).toBeNull();
  });

  it('mengurai format tanggal YYYY-MM-DD, DD/MM/YYYY, serial Excel, dan menolak tanggal tidak valid', () => {
    expect(parseFlexibleDate('2026-12-05')).toBe('2026-12-05');
    expect(parseFlexibleDate('05/12/2026')).toBe('2026-12-05');
    expect(parseFlexibleDate('05-12-2026')).toBe('2026-12-05');
    // Excel serial 46361 -> 2026-12-05
    expect(parseFlexibleDate(46361)).toBe('2026-12-05');
    expect(parseFlexibleDate('2026-02-31')).toBeNull();
    expect(parseFlexibleDate('bukan-tanggal')).toBeNull();
  });

  it('menghasilkan template XLSX valid untuk semua kategori dan laporan error CSV', () => {
    for (const cat of ['rooms', 'tenants', 'leases', 'payments'] as const) {
      const buf = buildTemplateWorkbookBuffer(cat);
      expect(buf.byteLength).toBeGreaterThan(100);
      const wb = XLSX.read(buf, { type: 'array' });
      expect(wb.SheetNames.length).toBeGreaterThan(0);
    }

    const csv = buildErrorReportCsv([
      { rowNumber: 2, status: 'invalid', errors: ['Harga tidak valid', 'Kamar wajib'] },
    ]);
    expect(csv).toContain('Baris,Status,Pesan Kesalahan');
    expect(csv).toContain('2,invalid,"Harga tidak valid; Kamar wajib"');
  });
});

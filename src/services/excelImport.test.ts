import { beforeEach, describe, expect, it, vi } from 'vitest';
import { executeImport } from './excelImport';
import type { ValidatedImportRow } from '@/lib/excelImport/types';

const mockInsert = vi.fn();
const mockUpdateEq2 = vi.fn();
const mockUpdateEq1 = vi.fn(() => ({ eq: mockUpdateEq2 }));
const mockUpdate = vi.fn(() => ({ eq: mockUpdateEq1 }));
const mockFrom = vi.fn(() => ({
  insert: mockInsert,
  update: mockUpdate,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...(args as [])),
  },
}));

describe('services/excelImport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menolak import jika propertyId kosong (hak akses Owner wajib)', async () => {
    await expect(executeImport('', 'rooms', [])).rejects.toThrow(/properti/i);
  });

  it('menangani penyimpanan parsial: baris valid berhasil, duplikat dilewati, dan kegagalan DB dilaporkan per baris', async () => {
    mockInsert
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } })
      .mockResolvedValueOnce({ error: { code: '42501', message: 'RLS violation' } });

    const rows: ValidatedImportRow[] = [
      {
        rowNumber: 2,
        raw: { room_number: '301' },
        status: 'valid',
        errors: [],
        normalized: { room_number: '301', floor: 3, price: 1500000, status: 'available', facilities: null, notes: null },
      },
      {
        rowNumber: 3,
        raw: { room_number: '101' },
        status: 'duplicate',
        errors: ['Nomor kamar sudah terdaftar.'],
        normalized: null,
      },
      {
        rowNumber: 4,
        raw: { room_number: '302' },
        status: 'valid',
        errors: [],
        normalized: { room_number: '302', floor: 3, price: 1500000, status: 'available', facilities: null, notes: null },
      },
      {
        rowNumber: 5,
        raw: { room_number: '303' },
        status: 'valid',
        errors: [],
        normalized: { room_number: '303', floor: 3, price: 1500000, status: 'available', facilities: null, notes: null },
      },
      {
        rowNumber: 6,
        raw: { room_number: '' },
        status: 'invalid',
        errors: ['Nomor kamar wajib diisi.'],
        normalized: null,
      },
    ];

    const summary = await executeImport('prop-1', 'rooms', rows);
    expect(summary.successCount).toBe(1);
    expect(summary.skippedDuplicateCount).toBe(2); // row 3 pre-detected + row 4 DB 23505
    expect(summary.failedCount).toBe(2); // row 5 RLS + row 6 invalid
    expect(summary.failures.some((f) => f.rowNumber === 5)).toBe(true);
    expect(summary.failures.some((f) => f.rowNumber === 6)).toBe(true);
    expect(mockFrom).toHaveBeenCalledWith('rooms');
  });
});

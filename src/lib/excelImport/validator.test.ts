import { describe, expect, it } from 'vitest';
import { validateImportRows } from './validator';
import type { ExistingPropertyData } from './types';

const EXISTING: ExistingPropertyData = {
  rooms: [
    { id: 'r-1', room_number: '101', status: 'available', price: 1500000 },
    { id: 'r-2', room_number: '102', status: 'occupied', price: 1600000 },
    { id: 'r-3', room_number: '103', status: 'maintenance', price: 1400000 },
  ],
  tenants: [
    {
      id: 't-1',
      name: 'Budi Santoso',
      email: 'budi@example.com',
      phone: '081234567890',
      identity_number: '3201010101010001',
      room_id: 'r-2',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      status: 'active',
    },
    {
      id: 't-2',
      name: 'Siti Aminah',
      email: 'siti@example.com',
      phone: '089876543210',
      identity_number: null,
      room_id: null,
      start_date: '2026-01-01',
      end_date: '2026-06-30',
      status: 'inactive',
    },
  ],
  payments: [
    {
      id: 'p-1',
      tenant_id: 't-1',
      billing_period: '2026-11',
      payment_reference: 'HIST-2026-11-001',
    },
  ],
};

describe('excelImport/validator', () => {
  it('memvalidasi kamar, mendeteksi duplikat DB dan duplikat intra-file, serta menolak harga negatif', () => {
    const res = validateImportRows(
      'rooms',
      ['room_number', 'floor', 'price', 'status', 'facilities', 'notes'],
      [
        { rowNumber: 2, values: { room_number: '201', floor: '2', price: 'Rp1.500.000', status: 'available' } },
        { rowNumber: 3, values: { room_number: '101', floor: '1', price: '1500000', status: 'available' } },
        { rowNumber: 4, values: { room_number: '201', floor: '2', price: '1500000', status: 'available' } },
        { rowNumber: 5, values: { room_number: '202', floor: '2', price: '-50000', status: 'invalid_status' } },
      ],
      EXISTING,
    );

    expect(res.missingRequiredColumns).toEqual([]);
    expect(res.rows[0].status).toBe('valid');
    expect(res.rows[1].status).toBe('duplicate');
    expect(res.rows[2].status).toBe('duplicate');
    expect(res.rows[3].status).toBe('invalid');
    expect(res.rows[3].errors.some((e) => /harga/i.test(e))).toBe(true);
    expect(res.rows[3].errors.some((e) => /status/i.test(e))).toBe(true);
  });

  it('menolak jika kolom wajib tidak tersedia pada header file', () => {
    const res = validateImportRows(
      'rooms',
      ['floor', 'notes'],
      [{ rowNumber: 2, values: { floor: 1, notes: 'x' } }],
      EXISTING,
    );
    expect(res.missingRequiredColumns).toContain('room_number');
    expect(res.missingRequiredColumns).toContain('price');
  });

  it('memvalidasi penghuni: duplikat via email/telepon (bukan nama), aturan kamar aktif, tanpa akun Auth', () => {
    const res = validateImportRows(
      'tenants',
      ['name', 'phone', 'email', 'identity_number', 'room_number', 'start_date', 'end_date', 'rent_price', 'deposit', 'status'],
      [
        // Nama sama dengan Budi Santoso, tetapi email & phone berbeda -> BUKAN duplikat!
        {
          rowNumber: 2,
          values: {
            name: 'Budi Santoso',
            phone: '081111222333',
            email: 'budi.baru@example.com',
            room_number: '101',
            start_date: '01/12/2026',
            rent_price: '1.500.000',
            status: 'active',
          },
        },
        // Email sama dengan existing -> duplikat!
        {
          rowNumber: 3,
          values: {
            name: 'Budi Lain',
            phone: '081999888777',
            email: 'BUDI@example.com',
            room_number: '',
            start_date: '2026-12-01',
            rent_price: '1500000',
            status: 'inactive',
          },
        },
        // Active tanpa kamar -> invalid (sesuai constraint DB tenants_check1)
        {
          rowNumber: 4,
          values: {
            name: 'Andi',
            phone: '081222333444',
            email: 'andi@example.com',
            room_number: '',
            start_date: '2026-12-01',
            rent_price: '1500000',
            status: 'active',
          },
        },
        // Kamar sudah occupied (102) -> invalid
        {
          rowNumber: 5,
          values: {
            name: 'Rina',
            phone: '081333444555',
            email: 'rina@example.com',
            room_number: '102',
            start_date: '2026-12-01',
            rent_price: '1500000',
            status: 'active',
          },
        },
      ],
      EXISTING,
    );

    expect(res.rows[0].status).toBe('valid');
    expect(res.rows[0].normalized).not.toHaveProperty('profile_id');
    expect(res.rows[1].status).toBe('duplicate');
    expect(res.rows[2].status).toBe('invalid');
    expect(res.rows[3].status).toBe('invalid');
  });

  it('memvalidasi data sewa: relasi penghuni & kamar, tanggal sewa, dan duplikasi kontrak', () => {
    const res = validateImportRows(
      'leases',
      ['tenant_identifier', 'room_number', 'start_date', 'end_date', 'rent_price', 'deposit', 'status'],
      [
        // Valid: Siti (inactive) masuk kamar 101 (available)
        {
          rowNumber: 2,
          values: {
            tenant_identifier: 'siti@example.com',
            room_number: '101',
            start_date: '2026-12-01',
            end_date: '2027-06-01',
            rent_price: '1.500.000',
            deposit: '500.000',
            status: 'active',
          },
        },
        // Duplikat kontrak: Budi di 102 dengan start_date 2026-01-01
        {
          rowNumber: 3,
          values: {
            tenant_identifier: 'budi@example.com',
            room_number: '102',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            rent_price: '1600000',
            status: 'active',
          },
        },
        // Invalid: kamar 103 maintenance & end_date < start_date
        {
          rowNumber: 4,
          values: {
            tenant_identifier: 'siti@example.com',
            room_number: '103',
            start_date: '2026-12-10',
            end_date: '2026-12-01',
            rent_price: '1400000',
            status: 'active',
          },
        },
      ],
      EXISTING,
    );

    expect(res.rows[0].status).toBe('valid');
    expect(res.rows[1].status).toBe('duplicate');
    expect(res.rows[2].status).toBe('invalid');
  });

  it('memvalidasi riwayat pembayaran historis: periode, relasi, duplikat, dan flag is_renewal=false', () => {
    const res = validateImportRows(
      'payments',
      ['tenant_identifier', 'billing_period', 'due_date', 'amount_due', 'amount_paid', 'payment_date', 'payment_method', 'payment_reference', 'notes'],
      [
        // Valid historis
        {
          rowNumber: 2,
          values: {
            tenant_identifier: 'budi@example.com',
            billing_period: '2026-10',
            due_date: '05/10/2026',
            amount_due: '1.600.000',
            amount_paid: '1.600.000',
            payment_date: '04/10/2026',
            payment_method: 'transfer',
            payment_reference: 'HIST-2026-10-001',
            notes: 'Catatan lama',
          },
        },
        // Duplikat periode 2026-11 untuk Budi
        {
          rowNumber: 3,
          values: {
            tenant_identifier: '081234567890',
            billing_period: '2026-11',
            due_date: '2026-11-05',
            amount_due: '1600000',
            amount_paid: '1600000',
            payment_date: '2026-11-03',
            payment_method: 'cash',
          },
        },
        // Invalid: penghuni tidak ditemukan & metode pembayaran salah
        {
          rowNumber: 4,
          values: {
            tenant_identifier: 'tidakada@example.com',
            billing_period: '2026-12',
            due_date: '2026-12-05',
            amount_due: '1500000',
            amount_paid: '0',
            payment_method: 'bitcoin',
          },
        },
      ],
      EXISTING,
    );

    expect(res.rows[0].status).toBe('valid');
    expect(res.rows[0].normalized).toMatchObject({
      is_renewal: false,
      metadata: expect.objectContaining({ source: 'excel_historical_import' }),
    });
    expect(res.rows[1].status).toBe('duplicate');
    expect(res.rows[2].status).toBe('invalid');
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    functions: { invoke: mocks.invoke },
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));

import * as svc from './payments';

describe('payments tenant contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoke.mockResolvedValue({
      data: {
        transaction_id: 'tx-1',
        order_id: 'KM-1',
        payment_method: 'qris',
        gross_amount: 1500000,
        status: 'pending',
        qr_string: 'QR-STRING',
        qr_url: 'https://example.test/qr.png',
        va_number: null,
        bank: null,
        expires_at: '2026-12-05T12:00:00.000Z',
      },
      error: null,
    });
  });

  it('membuat payment intent QRIS hanya dengan invoice_id dan metode, bukan nominal dari client', async () => {
    const res = await svc.createTenantPayment({ invoiceId: 'bill-1', paymentMethod: 'qris' });

    expect(mocks.invoke).toHaveBeenCalledWith('create-payment', {
      body: { invoice_id: 'bill-1', payment_method: 'qris' },
    });
    expect(res.gross_amount).toBe(1500000);
    expect(res.order_id).toBe('KM-1');
  });

  it('mengirim nama bank hanya pada metode transfer bank dan menerima nomor VA', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: {
        transaction_id: 'tx-2',
        order_id: 'KM-2',
        payment_method: 'bank_transfer',
        gross_amount: 1500000,
        status: 'pending',
        qr_string: null,
        qr_url: null,
        va_number: '12345678901',
        bank: 'bca',
        expires_at: '2026-12-05T12:00:00.000Z',
      },
      error: null,
    });

    const res = await svc.createTenantPayment({
      invoiceId: 'bill-1',
      paymentMethod: 'bank_transfer',
      bank: 'bca',
    });

    expect(mocks.invoke).toHaveBeenCalledWith('create-payment', {
      body: { invoice_id: 'bill-1', payment_method: 'bank_transfer', bank: 'bca' },
    });
    expect(res.va_number).toBe('12345678901');
    expect(res.bank).toBe('bca');
  });

  it('meminta sinkronisasi status berdasarkan order_id', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: { order_id: 'KM-ORDER-1', mapped_status: 'success', changed: true },
      error: null,
    });

    const res = await svc.syncTenantPaymentStatus('KM-ORDER-1');
    expect(mocks.invoke).toHaveBeenCalledWith('payment-status', {
      body: { order_id: 'KM-ORDER-1' },
    });
    expect(res).toEqual({ mapped_status: 'success', changed: true });
  });

  it('memetakan error ACTIVE_TRANSACTION_EXISTS untuk mencegah transaksi ganda', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: {
          json: async () => ({ code: 'ACTIVE_TRANSACTION_EXISTS', error: 'Masih ada transaksi aktif' }),
        },
      },
    });

    await expect(
      svc.createTenantPayment({ invoiceId: 'bill-1', paymentMethod: 'qris' }),
    ).rejects.toThrow('Masih ada transaksi aktif untuk tagihan ini');
  });

  it('owner CRUD dan tagihan tenant tetap tersedia', () => {
    for (const fn of ['getPayments', 'getPayment', 'createPayment', 'updatePayment', 'deletePayment', 'getMyBills', 'getMyPaymentTransactions']) {
      expect(typeof (svc as Record<string, unknown>)[fn]).toBe('function');
    }
  });
});

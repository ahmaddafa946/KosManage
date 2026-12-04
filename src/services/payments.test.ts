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
    mocks.invoke.mockResolvedValue({ data: { transaction_id: 'tx-1', order_id: 'KM-1' }, error: null });
  });

  it('membuat payment intent hanya dengan invoice_id dan metode, bukan nominal dari client', async () => {
    await svc.createTenantPayment({ invoiceId: 'bill-1', paymentMethod: 'qris' });

    expect(mocks.invoke).toHaveBeenCalledWith('create-payment', {
      body: { invoice_id: 'bill-1', payment_method: 'qris' },
    });
  });

  it('mengirim nama bank hanya pada metode transfer bank', async () => {
    await svc.createTenantPayment({
      invoiceId: 'bill-1',
      paymentMethod: 'bank_transfer',
      bank: 'bca',
    });

    expect(mocks.invoke).toHaveBeenCalledWith('create-payment', {
      body: { invoice_id: 'bill-1', payment_method: 'bank_transfer', bank: 'bca' },
    });
  });

  it('meminta sinkronisasi status berdasarkan order_id', async () => {
    await svc.syncTenantPaymentStatus('KM-ORDER-1');
    expect(mocks.invoke).toHaveBeenCalledWith('payment-status', {
      body: { order_id: 'KM-ORDER-1' },
    });
  });

  it('owner CRUD dan tagihan tenant tetap tersedia', () => {
    for (const fn of ['getPayments', 'getPayment', 'createPayment', 'updatePayment', 'deletePayment', 'getMyBills', 'getMyPaymentTransactions']) {
      expect(typeof (svc as Record<string, unknown>)[fn]).toBe('function');
    }
  });
});

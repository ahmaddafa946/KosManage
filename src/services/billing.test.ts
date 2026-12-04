import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

import { generatePropertyBills } from './billing';

describe('generatePropertyBills', () => {
  beforeEach(() => mocks.rpc.mockReset());

  it('memanggil RPC dengan properti, periode, dan jatuh tempo tanpa mengirim nominal dari client', async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ eligible_count: 4, created_count: 3, skipped_count: 1 }],
      error: null,
    });

    const result = await generatePropertyBills('property-1', '2026-12', '2026-12-05');

    expect(mocks.rpc).toHaveBeenCalledWith('generate_property_bills', {
      p_property_id: 'property-1',
      p_billing_period: '2026-12',
      p_due_date: '2026-12-05',
    });
    expect(result).toEqual({
      eligible_count: 4,
      created_count: 3,
      skipped_count: 1,
    });
  });

  it('melempar error jika backend gagal', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('PROPERTY_ACCESS_DENIED') });
    await expect(
      generatePropertyBills('other-property', '2026-12', '2026-12-05'),
    ).rejects.toThrow('PROPERTY_ACCESS_DENIED');
  });

  it('menolak respons RPC kosong agar UI tidak menampilkan hasil palsu', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    await expect(
      generatePropertyBills('property-1', '2026-12', '2026-12-05'),
    ).rejects.toThrow('Respons pembuatan tagihan tidak valid');
  });
});

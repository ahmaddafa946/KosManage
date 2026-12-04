import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  generatePropertyBills: vi.fn(),
}));
vi.mock('@/services/billing', () => ({
  generatePropertyBills: mocks.generatePropertyBills,
}));

import MonthlyBillingDialog from './MonthlyBillingDialog';

describe('MonthlyBillingDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.generatePropertyBills.mockResolvedValue({
      eligible_count: 4,
      created_count: 3,
      skipped_count: 1,
    });
  });

  it('memanggil batch billing dan menampilkan hasil yang dikembalikan backend', async () => {
    const onGenerated = vi.fn();
    render(
      <MonthlyBillingDialog
        open
        onOpenChange={vi.fn()}
        propertyId="property-1"
        onGenerated={onGenerated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Buat Tagihan' }));

    await waitFor(() => {
      expect(mocks.generatePropertyBills).toHaveBeenCalledWith(
        'property-1',
        expect.stringMatching(/^\d{4}-\d{2}$/),
        expect.stringMatching(/^\d{4}-\d{2}-05$/),
      );
    });
    expect(await screen.findByText(/3 tagihan baru berhasil dibuat/)).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(onGenerated).toHaveBeenCalledTimes(1);
  });

  it('menolak tanggal jatuh tempo yang berada di luar periode', async () => {
    render(
      <MonthlyBillingDialog
        open
        onOpenChange={vi.fn()}
        propertyId="property-1"
        onGenerated={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Tanggal jatuh tempo'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buat Tagihan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tanggal jatuh tempo harus berada di dalam bulan tagihan yang dipilih.',
    );
    expect(mocks.generatePropertyBills).not.toHaveBeenCalled();
  });

  it('memetakan error PROPERTY_ACCESS_DENIED menjadi pesan Bahasa Indonesia ramah', async () => {
    mocks.generatePropertyBills.mockRejectedValueOnce(new Error('PROPERTY_ACCESS_DENIED'));
    render(
      <MonthlyBillingDialog
        open
        onOpenChange={vi.fn()}
        propertyId="other-property"
        onGenerated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Buat Tagihan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Anda tidak memiliki akses ke properti ini.',
    );
  });
});

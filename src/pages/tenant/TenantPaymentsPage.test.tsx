import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TenantPaymentsPage from './TenantPaymentsPage';

const mocks = vi.hoisted(() => ({
  getMyBills: vi.fn(),
  getMyPaymentTransactions: vi.fn(),
  createTenantPayment: vi.fn(),
  syncTenantPaymentStatus: vi.fn(),
}));

vi.mock('@/services/payments', () => ({
  getMyBills: mocks.getMyBills,
  getMyPaymentTransactions: mocks.getMyPaymentTransactions,
  createTenantPayment: mocks.createTenantPayment,
  syncTenantPaymentStatus: mocks.syncTenantPaymentStatus,
}));

describe('TenantPaymentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMyBills.mockResolvedValue([
      {
        id: 'bill-1',
        billing_period: '2026-12',
        due_date: '2026-12-05',
        amount_due: 1500000,
        amount_paid: 0,
        status: 'unpaid',
        payment_method: null,
        payment_reference: null,
        payment_date: null,
      },
      {
        id: 'bill-2',
        billing_period: '2026-11',
        due_date: '2026-11-05',
        amount_due: 1500000,
        amount_paid: 1500000,
        status: 'paid',
        payment_method: 'qris',
        payment_reference: 'KM-ORDER-OLD',
        payment_date: '2026-11-02',
      },
    ]);
    mocks.getMyPaymentTransactions.mockResolvedValue([]);
    mocks.createTenantPayment.mockResolvedValue({
      transaction_id: 'tx-1',
      order_id: 'KM-ORDER-1',
      payment_method: 'qris',
      gross_amount: 1500000,
      status: 'pending',
      qr_string: 'QR-STRING',
      qr_url: 'https://example.test/qr.png',
      va_number: null,
      bank: null,
      expires_at: '2026-12-05T12:00:00.000Z',
    });
    mocks.syncTenantPaymentStatus.mockResolvedValue({ mapped_status: 'pending' });
  });

  it('membuat transaksi QRIS melalui gateway, bukan pelunasan simulasi di client', async () => {
    render(<TenantPaymentsPage />);

    expect(await screen.findByText('Tagihan Aktif (1)')).toBeInTheDocument();
    expect(screen.queryByText(/Simulasi/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Buat Pembayaran/i }));

    await waitFor(() => {
      expect(mocks.createTenantPayment).toHaveBeenCalledWith({
        invoiceId: 'bill-1',
        paymentMethod: 'qris',
      });
    });
    expect(await screen.findByText(/Transaksi pembayaran berhasil dibuat/i)).toBeInTheDocument();
  });

  it('menampilkan instruksi QRIS untuk transaksi yang masih menunggu pembayaran', async () => {
    mocks.getMyPaymentTransactions.mockResolvedValue([{
      id: 'tx-1',
      payment_id: 'bill-1',
      tenant_id: 'tenant-1',
      order_id: 'KM-ORDER-1',
      payment_method: 'qris',
      gross_amount: 1500000,
      status: 'pending',
      qr_string: 'QR-STRING',
      qr_url: 'https://example.test/qr.png',
      va_number: null,
      bank: null,
      expires_at: '2026-12-05T12:00:00.000Z',
      created_at: '2026-12-04T10:00:00.000Z',
    }]);
    render(<TenantPaymentsPage />);

    expect(await screen.findByAltText('Kode QRIS pembayaran')).toBeInTheDocument();
    expect(screen.getByText('KM-ORDER-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Periksa Status/i })).toBeInTheDocument();
  });

  it('menampilkan Virtual Account untuk bank_transfer dan menyembunyikan tombol buat saat waiting_confirmation', async () => {
    mocks.getMyPaymentTransactions.mockResolvedValue([{
      id: 'tx-va',
      payment_id: 'bill-1',
      tenant_id: 'tenant-1',
      order_id: 'KM-VA-1',
      payment_method: 'bank_transfer',
      gross_amount: 1500000,
      status: 'waiting_confirmation',
      qr_string: null,
      qr_url: null,
      va_number: '880012345678',
      bank: 'bca',
      expires_at: '2026-12-05T12:00:00.000Z',
      created_at: '2026-12-04T10:00:00.000Z',
    }]);

    render(<TenantPaymentsPage />);

    expect(await screen.findByText('880012345678')).toBeInTheDocument();
    expect(screen.getByText('BCA')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buat Pembayaran/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Periksa Status/i }));
    await waitFor(() => expect(mocks.syncTenantPaymentStatus).toHaveBeenCalledWith('KM-VA-1'));
  });
});

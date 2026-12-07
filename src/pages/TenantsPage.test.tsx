import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TenantsPage from './TenantsPage';

const mocks = vi.hoisted(() => ({
  getTenants: vi.fn(),
  getTenantConsentsByProperty: vi.fn(),
  getAvailableRooms: vi.fn(),
  getRooms: vi.fn(),
  getWhatsAppDemoStatus: vi.fn(),
  sendWhatsAppDemoMessage: vi.fn(),
}));

vi.mock('@/hooks/useProperty', () => ({
  useProperty: () => ({
    property: { id: 'prop-1', owner_id: 'owner-1', name: 'Kos A' },
    loading: false,
  }),
}));

vi.mock('@/services/tenants', () => ({
  getTenants: mocks.getTenants,
  getTenantConsentsByProperty: mocks.getTenantConsentsByProperty,
  getWhatsAppDemoStatus: mocks.getWhatsAppDemoStatus,
  sendWhatsAppDemoMessage: mocks.sendWhatsAppDemoMessage,
  createTenant: vi.fn(),
  updateTenant: vi.fn(),
  deactivateTenant: vi.fn(),
  deleteTenant: vi.fn(),
}));

vi.mock('@/services/rooms', () => ({
  getAvailableRooms: mocks.getAvailableRooms,
  getRooms: mocks.getRooms,
}));

describe('TenantsPage — Owner WhatsApp consent visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAvailableRooms.mockResolvedValue([]);
    mocks.getRooms.mockResolvedValue([
      { id: 'room-1', property_id: 'prop-1', room_number: '101', price: 1500000, status: 'occupied' },
    ]);
    mocks.getTenants.mockResolvedValue([
      {
        id: 't-1',
        property_id: 'prop-1',
        room_id: 'room-1',
        name: 'Budi Santoso',
        phone: '6281234567890',
        start_date: '2026-01-01',
        rent_price: 1500000,
        status: 'active',
      },
      {
        id: 't-2',
        property_id: 'prop-1',
        room_id: null,
        name: 'Siti Aminah',
        phone: '6289876543210',
        start_date: '2026-02-01',
        rent_price: 1400000,
        status: 'active',
      },
      {
        id: 't-3',
        property_id: 'prop-1',
        room_id: null,
        name: 'Andi Wijaya',
        phone: '6281122334455',
        start_date: '2026-03-01',
        rent_price: 1300000,
        status: 'active',
      },
    ]);
    mocks.getTenantConsentsByProperty.mockResolvedValue({
      't-1': {
        id: 'c-1',
        property_id: 'prop-1',
        tenant_id: 't-1',
        phone_number: '6281234567890',
        consent_status: 'opted_in',
        consent_source: 'whatsapp_inbound_keyword',
        consented_at: '2026-12-03T10:00:00Z',
        opted_out_at: null,
      },
      't-2': {
        id: 'c-2',
        property_id: 'prop-1',
        tenant_id: 't-2',
        phone_number: '6289876543210',
        consent_status: 'opted_out',
        consent_source: 'whatsapp_inbound_keyword',
        consented_at: '2026-12-01T10:00:00Z',
        opted_out_at: '2026-12-03T11:00:00Z',
      },
    });
    mocks.getWhatsAppDemoStatus.mockResolvedValue({ demoMode: false });
    mocks.sendWhatsAppDemoMessage.mockResolvedValue({
      status: 'sent',
      wamid: 'wamid.demo.123',
      recipient: '628999800177',
    });
  });

  it('menampilkan badge status persetujuan WhatsApp (Disetujui, Dicabut, Belum Setuju) untuk setiap penghuni', async () => {
    render(<TenantsPage />);

    await waitFor(() => expect(screen.getByText('Budi Santoso')).toBeInTheDocument());
    expect(screen.getByText('Disetujui')).toBeInTheDocument();
    expect(screen.getByText('Dicabut')).toBeInTheDocument();
    expect(screen.getByText('Belum Setuju')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kirim Pesan WhatsApp Demo/i })).not.toBeInTheDocument();
  });

  it('menampilkan tombol Kirim Pesan WhatsApp Demo saat demoMode aktif dan menampilkan status diterima Meta (sent)', async () => {
    mocks.getWhatsAppDemoStatus.mockResolvedValue({ demoMode: true });
    render(<TenantsPage />);

    const demoBtn = await screen.findByRole('button', { name: /Kirim Pesan WhatsApp Demo/i });
    fireEvent.click(demoBtn);

    await waitFor(() => expect(mocks.sendWhatsAppDemoMessage).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Diterima Meta \(sent\)/i)).toBeInTheDocument();
    expect(screen.getByText(/wamid\.demo\.123/)).toBeInTheDocument();
  });
});

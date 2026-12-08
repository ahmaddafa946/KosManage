import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TenantsPage from './TenantsPage';

const mocks = vi.hoisted(() => ({
  getTenants: vi.fn(),
  getAvailableRooms: vi.fn(),
  getRooms: vi.fn(),
}));

vi.mock('@/hooks/useProperty', () => ({
  useProperty: () => ({
    property: { id: 'prop-1', owner_id: 'owner-1', name: 'Kos A' },
    loading: false,
  }),
}));

vi.mock('@/services/tenants', () => ({
  getTenants: mocks.getTenants,
  createTenant: vi.fn(),
  updateTenant: vi.fn(),
  deactivateTenant: vi.fn(),
  deleteTenant: vi.fn(),
}));

vi.mock('@/services/rooms', () => ({
  getAvailableRooms: mocks.getAvailableRooms,
  getRooms: mocks.getRooms,
}));

describe('TenantsPage', () => {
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
        status: 'inactive',
      },
    ]);
  });

  it('menampilkan daftar penghuni tanpa kolom atau tombol WhatsApp', async () => {
    render(<TenantsPage />);

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    expect(screen.getByText('Siti Aminah')).toBeInTheDocument();
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.queryByText(/whatsapp/i)).not.toBeInTheDocument();
  });
});

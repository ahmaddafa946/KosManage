import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantReportsPage from './TenantReportsPage';

const mocks = vi.hoisted(() => ({
  getMyTenantOccupancy: vi.fn(),
  getMyMaintenanceReports: vi.fn(),
  createMaintenanceReport: vi.fn(),
  uploadMaintenanceReportPhoto: vi.fn(),
  suggestMaintenanceReport: vi.fn(),
}));

vi.mock('@/services/tenantDashboard', () => ({ getMyTenantOccupancy: mocks.getMyTenantOccupancy }));
vi.mock('@/services/maintenance', () => ({
  getMyMaintenanceReports: mocks.getMyMaintenanceReports,
  createMaintenanceReport: mocks.createMaintenanceReport,
  uploadMaintenanceReportPhoto: mocks.uploadMaintenanceReportPhoto,
  suggestMaintenanceReport: mocks.suggestMaintenanceReport,
}));

describe('TenantReportsPage (Slice 11, FR-140)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMyTenantOccupancy.mockResolvedValue({
      tenant: { id: 't1', property_id: 'p1', room_id: 'r1' },
      room: { id: 'r1', room_number: 'A-01' },
    });
    mocks.getMyMaintenanceReports.mockResolvedValue([
      { id: 'm1', title: 'AC bocor', description: 'Air menetes', category: 'AC', priority: 'high', status: 'in_progress', created_at: '2026-09-29', image_url: null },
    ]);
    mocks.createMaintenanceReport.mockResolvedValue({
      id: 'm2', title: 'Lampu mati', description: 'Tidak menyala', category: 'other', priority: 'medium', status: 'submitted', created_at: '2026-09-30', image_url: null,
    });
  });

  it('menampilkan laporan milik tenant dan tombol buat laporan', async () => {
    render(<MemoryRouter><TenantReportsPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('AC bocor')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Buat Laporan/ })).toBeInTheDocument();
    expect(screen.getByText('Sedang Diproses')).toBeInTheDocument();
  });

  it('meminta saran AI dan hanya mengubah form setelah pengguna menerapkannya', async () => {
    mocks.suggestMaintenanceReport.mockResolvedValueOnce({
      suggested_title: 'Kebocoran pipa kamar mandi',
      improved_description: 'Air menetes terus dari sambungan pipa kamar mandi.',
      suggested_category: 'plumbing',
      suggested_priority: 'high',
      reason: 'Deskripsi menyebut kebocoran air yang terus terjadi.',
      safety_note: 'Hindari area licin dan segera hubungi pengelola.',
    });
    render(<MemoryRouter><TenantReportsPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('AC bocor')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Buat Laporan/ }));
    fireEvent.change(screen.getByLabelText('Judul'), { target: { value: 'Pipa bocor' } });
    fireEvent.change(screen.getByLabelText('Deskripsi'), { target: { value: 'Air terus menetes' } });
    expect(screen.getByLabelText('Judul')).toHaveValue('Pipa bocor');
    expect(screen.getByLabelText('Deskripsi')).toHaveValue('Air terus menetes');

    const aiButton = screen.getByRole('button', { name: /Bantu rapikan dengan AI/i });
    expect(aiButton).toBeEnabled();
    fireEvent.click(aiButton);
    await waitFor(() => expect(mocks.suggestMaintenanceReport).toHaveBeenCalledTimes(1));

    expect(await screen.findByText('Kebocoran pipa kamar mandi')).toBeInTheDocument();
    expect(mocks.suggestMaintenanceReport).toHaveBeenCalledWith({
      title: 'Pipa bocor',
      description: 'Air terus menetes',
      category: 'other',
      priority: 'medium',
    });

    fireEvent.click(screen.getByRole('button', { name: /Terapkan saran AI/i }));
    expect(screen.getByLabelText('Judul')).toHaveValue('Kebocoran pipa kamar mandi');
    expect(screen.getByLabelText('Deskripsi')).toHaveValue('Air menetes terus dari sambungan pipa kamar mandi.');
    expect(screen.getByRole('combobox', { name: 'Kategori laporan' })).toHaveTextContent('Plumbing');
  });

  it('dapat mengajukan laporan baru tanpa field ownership/status dari form', async () => {
    render(<MemoryRouter><TenantReportsPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('AC bocor')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Buat Laporan/ }));
    fireEvent.change(screen.getByLabelText('Judul'), { target: { value: 'Lampu mati' } });
    fireEvent.change(screen.getByLabelText('Deskripsi'), { target: { value: 'Tidak menyala' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajukan Laporan' }));
    await waitFor(() => expect(mocks.createMaintenanceReport).toHaveBeenCalledWith(
      { propertyId: 'p1', tenantId: 't1', roomId: 'r1', roomNumber: 'A-01' },
      { title: 'Lampu mati', description: 'Tidak menyala', category: 'other', priority: 'medium' },
    ));
  });
});

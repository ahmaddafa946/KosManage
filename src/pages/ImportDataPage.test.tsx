import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ImportDataPage from './ImportDataPage';

const mocks = vi.hoisted(() => ({
  fetchExistingPropertyData: vi.fn(),
  executeImport: vi.fn(),
  downloadTemplateFile: vi.fn(),
  downloadErrorReportCsv: vi.fn(),
}));

vi.mock('@/hooks/useProperty', () => ({
  useProperty: () => ({
    property: { id: 'prop-1', owner_id: 'owner-1', name: 'Kost Gacor' },
    loading: false,
  }),
}));

vi.mock('@/services/excelImport', () => ({
  fetchExistingPropertyData: mocks.fetchExistingPropertyData,
  executeImport: mocks.executeImport,
}));

vi.mock('@/lib/excelImport/parser', async () => {
  const actual = await vi.importActual<typeof import('@/lib/excelImport/parser')>('@/lib/excelImport/parser');
  return {
    ...actual,
    downloadTemplateFile: mocks.downloadTemplateFile,
    downloadErrorReportCsv: mocks.downloadErrorReportCsv,
  };
});

describe('ImportDataPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchExistingPropertyData.mockResolvedValue({
      rooms: [{ id: 'r-1', room_number: '101', status: 'available', price: 1500000 }],
      tenants: [],
      payments: [],
    });
  });

  it('menampilkan 4 kategori import, mengunduh template, mem-preview CSV, konfirmasi, dan menampilkan hasil import', async () => {
    mocks.executeImport.mockResolvedValue({
      totalProcessed: 2,
      successCount: 1,
      failedCount: 0,
      skippedDuplicateCount: 1,
      failures: [],
    });

    render(
      <MemoryRouter>
        <ImportDataPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(mocks.fetchExistingPropertyData).toHaveBeenCalledWith('prop-1');
    });

    expect(screen.getByRole('tab', { name: /Import Kamar/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Import Penghuni/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Import Data Sewa/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Import Riwayat Pembayaran/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Unduh Template/i }));
    expect(mocks.downloadTemplateFile).toHaveBeenCalledWith('rooms');

    const csv = 'room_number,floor,price,status\n201,2,1500000,available\n101,1,1500000,available\n';
    const file = new File([csv], 'kamar.csv', { type: 'text/csv' });
    const input = screen.getByLabelText(/Pilih file Excel atau CSV/i);
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Preview & Validasi Data')).toBeInTheDocument();
      expect(screen.getByText('Valid: 1')).toBeInTheDocument();
      expect(screen.getByText('Duplikat: 1')).toBeInTheDocument();
    });

    // Tidak langsung menyimpan sebelum Owner konfirmasi
    expect(mocks.executeImport).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Konfirmasi & Import/i }));
    await waitFor(() => {
      expect(screen.getByText('Konfirmasi Import Kamar')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Ya, Mulai Import/i }));
    await waitFor(() => {
      expect(mocks.executeImport).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Import Selesai')).toBeInTheDocument();
    });
  });
});

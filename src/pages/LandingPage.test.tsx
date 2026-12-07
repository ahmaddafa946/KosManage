import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage';

vi.mock('@/features/theme/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    toggleTheme: vi.fn(),
  }),
}));

describe('LandingPage', () => {
  it('menampilkan navbar, hero headline, CTA /login dan /register, 6 fitur utama, serta cara kerja', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', {
        name: /Kelola Kos Lebih Mudah, Semua dalam Satu Tempat\./i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /KosManage membantu pemilik kos mengelola kamar, penghuni, pembayaran, dan laporan operasional melalui satu aplikasi yang praktis dan terorganisir\./i,
      ),
    ).toBeInTheDocument();

    // Navbar & CTA links to /login and /register
    const loginLinks = screen.getAllByRole('link', { name: /^Masuk$/i });
    expect(loginLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of loginLinks) {
      expect(link).toHaveAttribute('href', '/login');
    }

    const registerLinks = screen.getAllByRole('link', { name: /Daftar|Mulai Sekarang/i });
    expect(registerLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of registerLinks) {
      expect(link).toHaveAttribute('href', '/register');
    }

    // 6 Fitur Utama
    expect(screen.getByText('Manajemen Kamar')).toBeInTheDocument();
    expect(screen.getByText('Manajemen Penghuni')).toBeInTheDocument();
    expect(screen.getByText('Pencatatan Pembayaran')).toBeInTheDocument();
    expect(screen.getByText('Laporan Keuangan')).toBeInTheDocument();
    expect(screen.getByText('Laporan Pemeliharaan')).toBeInTheDocument();
    expect(screen.getByText('Dashboard Operasional')).toBeInTheDocument();

    // 4 Langkah Cara Kerja
    expect(screen.getByText(/Daftarkan akun Owner/i)).toBeInTheDocument();
    expect(screen.getByText(/Atur data kos dan kamar/i)).toBeInTheDocument();
    expect(screen.getByText(/Tambahkan penghuni/i)).toBeInTheDocument();
    expect(screen.getByText(/Kelola pembayaran dan pantau laporan/i)).toBeInTheDocument();
  });
});

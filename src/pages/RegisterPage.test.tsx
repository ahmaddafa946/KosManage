import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from './RegisterPage';

const mockSignUp = vi.hoisted(() => vi.fn());
const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    loading: false,
    signUp: mockSignUp,
  }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menolak email dan password tidak valid dengan pesan Bahasa Indonesia', async () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: 'Budi Pemilik' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'bukan-email' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Daftar Akun Owner/i }));

    expect(await screen.findByText(/Format email tidak valid/i)).toBeInTheDocument();
    expect(screen.getByText(/Password minimal 6 karakter/i)).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('menolak jika konfirmasi password tidak cocok', async () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: 'Budi Pemilik' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'budi@kosmanage.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Rahasia123!' } });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), { target: { value: 'Berbeda999!' } });
    fireEvent.click(screen.getByRole('button', { name: /Daftar Akun Owner/i }));

    expect(await screen.findByText(/Konfirmasi password tidak cocok/i)).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('registrasi Owner mengirim accountType owner tanpa field role dan mengarahkan ke /dashboard saat sesi langsung aktif', async () => {
    mockSignUp.mockResolvedValueOnce({ requiresEmailVerification: false });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: 'Pak Budi' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'pakbudi@kosmanage.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Rahasia123!' } });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), { target: { value: 'Rahasia123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Daftar Akun Owner/i }));

    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith({
        fullName: 'Pak Budi',
        email: 'pakbudi@kosmanage.test',
        password: 'Rahasia123!',
        accountType: 'owner',
      }),
    );
    expect(mockSignUp.mock.calls[0]?.[0]).not.toHaveProperty('role');
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true });
  });

  it('mengizinkan tenant mendaftar memakai email yang sudah dicatat oleh pemilik', async () => {
    mockSignUp.mockResolvedValueOnce({ requiresEmailVerification: true });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Penghuni Kos/i }));
    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: 'Tenant Uji' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'tenant.uji@example.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Rahasia123!' } });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), { target: { value: 'Rahasia123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Daftar Akun Penghuni/i }));

    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith({
        fullName: 'Tenant Uji',
        email: 'tenant.uji@example.test',
        password: 'Rahasia123!',
        accountType: 'tenant',
      }),
    );
    expect(await screen.findByText(/Setelah verifikasi dan login, KosManage akan menghubungkan akun dengan data penghuni berdasarkan email/i)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('menampilkan instruksi verifikasi email dalam Bahasa Indonesia ketika verifikasi email aktif', async () => {
    mockSignUp.mockResolvedValueOnce({ requiresEmailVerification: true });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), { target: { value: 'Ibu Sari' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'ibusari@kosmanage.test' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Rahasia123!' } });
    fireEvent.change(screen.getByLabelText(/Konfirmasi Password/i), { target: { value: 'Rahasia123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Daftar Akun Owner/i }));

    expect(await screen.findByText(/Pendaftaran berhasil/i)).toBeInTheDocument();
    expect(screen.getByText(/verifikasi/i)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

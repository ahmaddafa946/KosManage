import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from './LoginPage';

const mockSignIn = vi.hoisted(() => vi.fn());
const mockSignInWithGoogle = vi.hoisted(() => vi.fn());
const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    loading: false,
    signIn: mockSignIn,
    signInWithGoogle: mockSignInWithGoogle,
  }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menyediakan aksi masuk dengan Google melalui AuthContext', async () => {
    mockSignInWithGoogle.mockResolvedValueOnce(undefined);
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lanjutkan dengan Google/i }));
    await waitFor(() => expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1));
  });

  it('tidak menampilkan tombol atau petunjuk akun demo pada halaman login', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /akun demo/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/owner@kosmanage\.dev/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /daftar sekarang/i })).toBeInTheDocument();
  });

  it('mengarahkan Owner ke /dashboard dan Tenant ke /tenant setelah login berhasil', async () => {
    mockSignIn.mockResolvedValueOnce('owner');
    const { unmount } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@kosmanage.dev' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'KosManage!dev1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true }));
    unmount();

    mockNavigate.mockClear();
    mockSignIn.mockResolvedValueOnce('tenant');
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'tenant@kosmanage.dev' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'KosManage!dev1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/tenant', { replace: true }));
  });
});

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { RoleGuard } from '@/features/auth/ProtectedRoute';

const mockGetSession = vi.hoisted(() => vi.fn());
const mockOnAuthStateChange = vi.hoisted(() => vi.fn());
const mockSignInWithPassword = vi.hoisted(() => vi.fn());
const mockSignInWithOAuth = vi.hoisted(() => vi.fn());
const mockMaybeSingle = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: mockOnAuthStateChange,
      signInWithPassword: mockSignInWithPassword,
      signInWithOAuth: mockSignInWithOAuth,
      signOut: vi.fn(),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockMaybeSingle,
        }),
      }),
    }),
  },
}));

function TestLoginButton() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  return (
    <button
      onClick={async () => {
        await signIn('owner@kosmanage.test', 'secret');
        navigate('/dashboard', { replace: true });
      }}
    >
      Masuk
    </button>
  );
}

describe('AuthContext post-login redirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: null } });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('meminta Supabase OAuth Google dengan redirect ke origin aplikasi', async () => {
    mockSignInWithOAuth.mockResolvedValueOnce({ data: { provider: 'google', url: 'https://accounts.google.test' }, error: null });

    function GoogleButton() {
      const { signInWithGoogle } = useAuth();
      return <button onClick={() => void signInWithGoogle()}>Google</button>;
    }

    render(
      <AuthProvider>
        <MemoryRouter>
          <GoogleButton />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: 'select_account' },
      },
    }));
  });

  it('memuat user dan profile sebelum signIn selesai agar RoleGuard langsung ke dashboard', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: 'tok', user: { id: 'u-1', email: 'owner@kosmanage.test' } },
        user: { id: 'u-1', email: 'owner@kosmanage.test' },
      },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { id: 'u-1', role: 'owner', full_name: 'Owner Test' },
      error: null,
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<TestLoginButton />} />
            <Route
              path="/dashboard"
              element={
                <RoleGuard allow={['owner']}>
                  <div>Owner Home</div>
                </RoleGuard>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Masuk' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(screen.getByText('Owner Home')).toBeTruthy());
  });
});

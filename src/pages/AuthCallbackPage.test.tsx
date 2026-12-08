import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthCallbackPage from './AuthCallbackPage';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      exchangeCodeForSession: mocks.exchangeCodeForSession,
      signOut: mocks.signOut,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.maybeSingle,
        }),
      }),
    }),
  },
}));

function renderCallback(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/dashboard" element={<div>Owner Dashboard</div>} />
        <Route path="/tenant" element={<div>Tenant Dashboard</div>} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuthCallbackPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menukar PKCE code dan mengarahkan Owner ke /dashboard', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: 'owner-1' } } },
      error: null,
    });
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'owner-1', role: 'owner', full_name: 'Owner Google' },
      error: null,
    });

    renderCallback('/auth/callback?code=pkce-code-123');

    await waitFor(() => {
      expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith('pkce-code-123');
      expect(screen.getByText('Owner Dashboard')).toBeInTheDocument();
    });
  });

  it('mengarahkan Tenant ke /tenant saat session sudah tersedia', async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'tenant-1' } } },
      error: null,
    });
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'tenant-1', role: 'tenant', full_name: 'Tenant Google' },
      error: null,
    });

    renderCallback('/auth/callback');

    await waitFor(() => {
      expect(screen.getByText('Tenant Dashboard')).toBeInTheDocument();
    });
  });

  it('menampilkan pesan jelas saat pengguna membatalkan Google OAuth (access_denied)', async () => {
    renderCallback('/auth/callback?error=access_denied&error_description=User+cancelled');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/dibatalkan/i);
    });
  });

  it('menolak dan logout jika profile tidak memiliki role valid', async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u-bad' } } },
      error: null,
    });
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'u-bad', role: 'superuser' },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: null });

    renderCallback('/auth/callback');

    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(/role akun tidak valid/i);
    });
  });
});

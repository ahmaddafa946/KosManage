import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProtectedRoute, PublicHomeRoute, RoleGuard } from '@/features/auth/ProtectedRoute';
import * as AuthCtx from '@/features/auth/AuthContext';
import { OWNER_NAV, TENANT_NAV } from '@/lib/nav';

function mockAuth(user: object | null, role: unknown) {
  vi.spyOn(AuthCtx, 'useAuth').mockReturnValue({
    user,
    profile: role === undefined ? null : { role },
    loading: false,
    signOut: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
  } as unknown as ReturnType<typeof AuthCtx.useAuth>);
}

function App({ at, allow = ['owner'] }: { at: string; allow?: ('owner' | 'tenant')[] }) {
  return (
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/" element={<PublicHomeRoute><div>Landing Page</div></PublicHomeRoute>} />
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/register" element={<div>Register Page</div>} />
        <Route
          element={
            <ProtectedRoute>
              <RoleGuard allow={['owner']}>
                <div>Owner Layout</div>
              </RoleGuard>
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<div>Owner Home</div>} />
          <Route path="/rooms" element={<div>Rooms Page</div>} />
        </Route>
        <Route path="/dashboard-direct" element={<RoleGuard allow={['owner']}><div>Owner Direct</div></RoleGuard>} />
        <Route path="/tenant" element={<RoleGuard allow={['tenant']}><div>Tenant Home</div></RoleGuard>} />
        <Route path="/test" element={<RoleGuard allow={allow}><div>Guarded</div></RoleGuard>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.restoreAllMocks());

describe('PublicHomeRoute & RoleGuard matrix', () => {
  it('unauthenticated user can access "/" Landing Page', () => {
    mockAuth(null, undefined);
    render(<App at="/" />);
    expect(screen.getByText('Landing Page')).toBeTruthy();
  });

  it('authenticated owner opening "/" is redirected to /dashboard', () => {
    mockAuth({ id: 'u1' }, 'owner');
    render(<App at="/" />);
    expect(screen.getByText('Owner Layout')).toBeTruthy();
  });

  it('authenticated tenant opening "/" is redirected to /tenant', () => {
    mockAuth({ id: 'u2' }, 'tenant');
    render(<App at="/" />);
    expect(screen.getByText('Tenant Home')).toBeTruthy();
  });

  it('unauthenticated user opening /dashboard or /rooms is redirected to /login', () => {
    mockAuth(null, undefined);
    const { unmount } = render(<App at="/dashboard" />);
    expect(screen.getByText('Login Page')).toBeTruthy();
    unmount();

    render(<App at="/rooms" />);
    expect(screen.getByText('Login Page')).toBeTruthy();
  });

  it('owner opens owner route -> PASS', () => {
    mockAuth({ id: 'u1' }, 'owner');
    render(<App at="/test" allow={['owner']} />);
    expect(screen.getByText('Guarded')).toBeTruthy();
  });

  it('owner opens tenant route -> redirect to /dashboard (no loop)', () => {
    mockAuth({ id: 'u1' }, 'owner');
    render(<App at="/tenant" allow={['tenant']} />);
    expect(screen.getByText('Owner Layout')).toBeTruthy();
  });

  it('tenant opens tenant route -> PASS', () => {
    mockAuth({ id: 'u2' }, 'tenant');
    render(<App at="/tenant" allow={['tenant']} />);
    expect(screen.getByText('Tenant Home')).toBeTruthy();
  });

  it('tenant opens owner route /dashboard -> redirect to /tenant', () => {
    mockAuth({ id: 'u2' }, 'tenant');
    render(<App at="/dashboard" />);
    expect(screen.getByText('Tenant Home')).toBeTruthy();
  });

  it('invalid/missing role -> fail closed to login', () => {
    mockAuth({ id: 'u3' }, 'admin');
    render(<App at="/test" allow={['owner', 'tenant']} />);
    expect(screen.getByText('Login Page')).toBeTruthy();
  });

  it('null profile -> fail closed to login', () => {
    mockAuth({ id: 'u4' }, undefined);
    render(<App at="/test" allow={['tenant']} />);
    expect(screen.getByText('Login Page')).toBeTruthy();
  });
});

describe('nav separation (D8)', () => {
  it('owner nav has 7 items with Dashboard pointing to /dashboard and existing routes preserved', () => {
    const labels = OWNER_NAV.map((i) => i.label);
    expect(labels).toEqual(['Dashboard', 'Kamar', 'Penghuni', 'Pembayaran', 'Laporan', 'Laporan Keuangan', 'Import Data']);
    expect(OWNER_NAV[0]?.to).toBe('/dashboard');
    expect(OWNER_NAV.map((i) => i.to)).toEqual([
      '/dashboard',
      '/rooms',
      '/tenants',
      '/payments',
      '/reports',
      '/financial-reports',
      '/import',
    ]);
  });

  it('tenant nav has 5 items, no owner-only entries', () => {
    const labels = TENANT_NAV.map((i) => i.label);
    expect(labels).toEqual(['Dashboard', 'Kamar Saya', 'Pembayaran', 'Laporan Saya', 'Riwayat']);
    expect(labels).not.toContain('Penghuni');
    expect(labels).not.toContain('Laporan Keuangan');
    expect(labels).not.toContain('Import Data');
  });
});

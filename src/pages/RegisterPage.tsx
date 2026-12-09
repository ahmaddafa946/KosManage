import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { getHomePath, isValidRole } from '@/lib/roles';
import { registerSchema } from '@/schemas/auth';
import { mapSupabaseError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface RegisterFieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const { user, profile, loading, signUp } = useAuth();
  const navigate = useNavigate();

  const [accountType, setAccountType] = useState<'owner' | 'tenant'>('owner');\n  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!loading && user && isValidRole(profile?.role)) {
    return <Navigate to={getHomePath(profile.role)} replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const errs: RegisterFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]) as keyof RegisterFieldErrors;
        if (
          (key === 'fullName' || key === 'email' || key === 'password' || key === 'confirmPassword') &&
          !errs[key]
        ) {
          errs[key] = issue.message;
        }
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setBusy(true);
    try {
      const result = await signUp({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
        accountType,
      });

      if (result.requiresEmailVerification) {
        setVerificationSent(true);
      } else {
        navigate(accountType === 'tenant' ? '/tenant' : '/dashboard', { replace: true });
      }
    } catch (err) {
      setFormError(mapSupabaseError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[8%] top-[10%] h-48 w-48 rounded-full bg-cyan-300/30 blur-3xl dark:bg-cyan-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[8%] right-[8%] h-64 w-64 rounded-full bg-blue-400/25 blur-3xl dark:bg-blue-500/10"
      />

      <Card className="glass-strong relative w-full max-w-md overflow-hidden rounded-[1.75rem]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent"
        />

        <CardHeader className="space-y-4 p-7 pb-4 sm:p-8 sm:pb-5">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Beranda
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-white/80 dark:ring-white/10">
              <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">KosManage</p>
              <p className="text-xs text-muted-foreground">Pendaftaran akun KosManage</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <CardTitle className="text-2xl tracking-tight sm:text-[1.65rem]">
              {accountType === 'owner' ? 'Buat akun Owner' : 'Buat akun Penghuni'}
            </CardTitle>
            <CardDescription className="text-sm leading-6">
              {accountType === 'owner'
                ? 'Daftarkan akun pemilik kos untuk mengelola properti, kamar, penghuni, dan pembayaran.'
                : 'Buat akun untuk mengakses informasi kamar, tagihan, dan laporan kos Anda.'}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="p-7 pt-1 sm:p-8 sm:pt-1">
          {verificationSent ? (
            <div role="status" className="space-y-5 py-2">
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">Pendaftaran berhasil!</p>
                  <p className="leading-relaxed">
                    Silakan periksa kotak masuk email <strong>{email}</strong> dan klik tautan verifikasi sebelum masuk.
                    {accountType === 'tenant'
                      ? ' Setelah verifikasi dan login, KosManage akan menghubungkan akun dengan data penghuni berdasarkan email.'
                      : ' Setelah verifikasi, Anda dapat masuk ke dashboard pemilik kos.'}
                  </p>
                </div>
              </div>

              <Button asChild className="h-11 w-full rounded-xl">
                <Link to="/login">Lanjut ke Halaman Masuk</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label>Daftar sebagai</Label>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Jenis akun">
                  <Button
                    type="button"
                    variant={accountType === 'owner' ? 'default' : 'outline'}
                    className="h-10 rounded-xl"
                    aria-pressed={accountType === 'owner'}
                    onClick={() => setAccountType('owner')}
                    disabled={busy}
                  >
                    Pemilik Kos
                  </Button>
                  <Button
                    type="button"
                    variant={accountType === 'tenant' ? 'default' : 'outline'}
                    className="h-10 rounded-xl"
                    aria-pressed={accountType === 'tenant'}
                    onClick={() => setAccountType('tenant')}
                    disabled={busy}
                  >
                    Penghuni Kos
                  </Button>
                </div>
                {accountType === 'tenant' && (
                  <p className="rounded-xl border border-primary/15 bg-primary/5 px-3 py-2 text-xs leading-5 text-muted-foreground">
                    Pastikan email ini sama dengan email yang sudah dicatat pemilik kos pada data penghuni aktif.
                    Akun akan dihubungkan setelah email diverifikasi.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Nama Lengkap</Label>
                <Input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Contoh: Ahmad Pratama"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                />
                {fieldErrors.fullName && <p className="text-xs text-destructive">{fieldErrors.fullName}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="registerEmail">Email</Label>
                <Input
                  id="registerEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.email)}
                />
                {fieldErrors.email && <p className="text-xs text-destructive">{fieldErrors.email}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="registerPassword">Password</Label>
                <Input
                  id="registerPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.password)}
                />
                {fieldErrors.password && <p className="text-xs text-destructive">{fieldErrors.password}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Konfirmasi Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Ulangi password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                />
                {fieldErrors.confirmPassword && (
                  <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
                )}
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/15 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                >
                  {formError}
                </p>
              )}

              <Button type="submit" className="h-11 w-full rounded-xl text-[0.95rem]" disabled={busy}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Memproses pendaftaran...' : accountType === 'owner' ? 'Daftar Akun Owner' : 'Daftar Akun Penghuni'}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Sudah memiliki akun?{' '}
                <Link to="/login" className="font-semibold text-primary hover:underline">
                  Masuk di sini
                </Link>
              </p>

              <div className="flex items-start gap-2 rounded-xl border border-white/60 bg-white/35 px-3 py-2.5 text-xs leading-5 text-muted-foreground backdrop-blur-xl dark:border-white/10 dark:bg-white/5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  {accountType === 'owner'
                    ? 'Akun pemilik kos diprovisi melalui autentikasi Supabase.'
                    : 'Akun penghuni hanya dapat terhubung ke data penghuni aktif dengan email terverifikasi; pendaftaran tidak memberi akses ke properti lain.'}
                </span>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

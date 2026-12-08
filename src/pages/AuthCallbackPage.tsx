import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Building2, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getHomePath, isValidRole } from '@/lib/roles';
import { mapSupabaseError } from '@/lib/errors';
import type { Profile } from '@/types/database';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

async function loadProfileWithRetry(userId: string, attempts = 3): Promise<Profile | null> {
  for (let i = 0; i < attempts; i++) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (!error && data) {
      return data as Profile;
    }
    if (i < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return null;
}

export default function AuthCallbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeOAuthCallback() {
      const searchParams = new URLSearchParams(location.search);
      const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));

      const oauthError = searchParams.get('error') ?? hashParams.get('error');
      const oauthErrorDescription =
        searchParams.get('error_description') ?? hashParams.get('error_description');

      if (oauthError) {
        if (active) {
          setErrorMessage(
            mapSupabaseError(new Error(`${oauthError}: ${oauthErrorDescription ?? ''}`)),
          );
        }
        return;
      }

      try {
        let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        const code = searchParams.get('code');
        if (!sessionData.session && code) {
          const { data: exchanged, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          sessionData = { session: exchanged.session };
        }

        const user = sessionData.session?.user;
        if (!user) {
          if (active) {
            setErrorMessage(
              'Sesi Google tidak terbentuk. Pastikan Redirect URL sudah terdaftar dan coba masuk kembali.',
            );
          }
          return;
        }

        const profile = await loadProfileWithRetry(user.id);
        if (!profile) {
          if (active) {
            setErrorMessage(
              'Profil akun belum tersedia di database. Silakan coba lagi atau hubungi administrator.',
            );
          }
          return;
        }

        if (!isValidRole(profile.role)) {
          await supabase.auth.signOut();
          if (active) {
            setErrorMessage('Role akun tidak valid untuk mengakses KosManage.');
          }
          return;
        }

        if (active) {
          navigate(getHomePath(profile.role), { replace: true });
        }
      } catch (err) {
        if (active) {
          setErrorMessage(mapSupabaseError(err));
        }
      }
    }

    void completeOAuthCallback();
    return () => {
      active = false;
    };
  }, [location.hash, location.search, navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="glass-strong w-full max-w-md rounded-2xl">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10">
            <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          <CardTitle className="text-lg">
            {errorMessage ? 'Autentikasi Google Gagal' : 'Menyelesaikan Masuk dengan Google'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {errorMessage ? (
            <>
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-left text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              <div className="flex justify-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/login">Kembali ke Masuk</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Halaman Daftar</Link>
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
              <p>Memverifikasi sesi dan profil akun KosManage Anda...</p>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

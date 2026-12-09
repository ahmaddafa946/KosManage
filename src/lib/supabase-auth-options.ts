export interface SupabaseAuthOptions {
  persistSession: boolean;
  autoRefreshToken: boolean;
  detectSessionInUrl: boolean;
}

/**
 * Browser OAuth providers redirect back with a PKCE authorization code.
 * Supabase JS must inspect the URL and exchange that code for a session.
 * Keep this enabled for the Web client; otherwise Google sign-in can redirect
 * successfully but the returned browser session is never established.
 */
export function getSupabaseAuthOptions(): SupabaseAuthOptions {
  return {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  };
}

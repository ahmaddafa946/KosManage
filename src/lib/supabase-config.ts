/**
 * Canonical backend for every deployed KosManage Web build.
 *
 * Staging is the single active database while the project is being tested.
 * The public publishable key is safe for browser use; RLS and authenticated
 * user JWTs continue to enforce access. Never place service-role/secret keys here.
 */
export const CANONICAL_SUPABASE_CONFIG = Object.freeze({
  url: 'https://dwtczpljhjdqtpfhdmte.supabase.co',
  anonKey: 'sb_publishable_fyCj0DHkcXe6piIYfVmGjQ_ij_djy_6',
});

export function getSupabaseConfig(): typeof CANONICAL_SUPABASE_CONFIG {
  return CANONICAL_SUPABASE_CONFIG;
}

import { describe, expect, it } from 'vitest';
import { getSupabaseAuthOptions } from './supabase-auth-options';

describe('getSupabaseAuthOptions', () => {
  it('lets Supabase exchange the OAuth callback code from the browser URL', () => {
    expect(getSupabaseAuthOptions()).toEqual({
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    });
  });
});

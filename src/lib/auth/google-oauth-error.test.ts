import { describe, expect, it } from 'vitest';
import { getGoogleOAuthCallbackError } from './google-oauth-error';

describe('getGoogleOAuthCallbackError', () => {
  it('shows a registration prompt when Supabase rejects an unregistered Google account in the query string', () => {
    const result = getGoogleOAuthCallbackError({
      search: '?error=access_denied&error_description=Google%20signups%20are%20not%20allowed.',
      hash: '',
    });

    expect(result).toBe(
      'Akun Google ini belum terdaftar di KosManage. Silakan buat akun terlebih dahulu melalui menu Daftar, lalu masuk kembali dengan Google.',
    );
  });

  it('reads OAuth errors returned in the URL fragment', () => {
    const result = getGoogleOAuthCallbackError({
      search: '',
      hash: '#error=access_denied&error_description=Akun%20Google%20belum%20terdaftar',
    });

    expect(result).toContain('Akun Google ini belum terdaftar');
  });

  it('returns null when the callback URL has no OAuth error', () => {
    expect(getGoogleOAuthCallbackError({ search: '?from=landing', hash: '' })).toBeNull();
  });
});

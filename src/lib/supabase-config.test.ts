import { describe, expect, it } from 'vitest';
import { getSupabaseConfig } from './supabase-config';

describe('canonical Supabase configuration', () => {
  it('uses the latest Staging project as the only active web backend', () => {
    expect(getSupabaseConfig()).toEqual({
      url: 'https://dwtczpljhjdqtpfhdmte.supabase.co',
      anonKey: 'sb_publishable_fyCj0DHkcXe6piIYfVmGjQ_ij_djy_6',
    });
  });
});

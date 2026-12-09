import { createClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from '@/lib/supabase-config';
import { getSupabaseAuthOptions } from '@/lib/supabase-auth-options';

// All environments intentionally share the same current KosManage database.
// This avoids Vercel Preview/Production variables silently splitting test data.
const { url: supabaseUrl, anonKey: supabaseAnonKey } = getSupabaseConfig();

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: getSupabaseAuthOptions(),
});

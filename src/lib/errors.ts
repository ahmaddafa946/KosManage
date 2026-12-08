import { PostgrestError } from '@supabase/supabase-js';

const GENERIC = 'Gagal menyimpan. Silakan coba lagi.';

export function mapSupabaseError(error: unknown): string {
  if (!error) return GENERIC;
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as PostgrestError)?.code ?? (error as { code?: string })?.code;

  if (/invalid login|invalid.*credentials|email.*password.*salah/i.test(msg)) return 'Email atau password salah.';
  if (/PROPERTY_ACCESS_DENIED|AUTHENTICATION_REQUIRED/i.test(msg)) {
    return 'Anda tidak memiliki akses ke properti ini.';
  }
  if (/unsupported provider|provider is not enabled|google.*not enabled/i.test(msg)) {
    return 'Login Google belum diaktifkan pada server Supabase Staging. Hubungi administrator untuk mengaktifkan Google Provider.';
  }
  if (/\baccess_denied\b|user_cancelled|cancelled|canceled|dibatalkan/i.test(msg)) {
    return 'Proses masuk dengan Google dibatalkan.';
  }
  if (/redirect_uri_mismatch|redirect.*not allowed/i.test(msg)) {
    return 'Redirect URL Google OAuth belum terdaftar pada allowlist Supabase / Google Cloud Console.';
  }
  if (/invalid_client|unauthorized_client/i.test(msg)) {
    return 'Konfigurasi Google OAuth Client ID atau Secret tidak valid.';
  }
  if (/oauth|exchange.*code|bad_oauth_state/i.test(msg)) {
    return 'Autentikasi Google gagal diselesaikan. Silakan coba masuk kembali.';
  }
  if (/INVALID_BILLING_PERIOD/i.test(msg)) return 'Format periode tagihan tidak valid.';
  if (/INVALID_DUE_DATE/i.test(msg)) return 'Tanggal jatuh tempo harus berada di dalam bulan tagihan yang dipilih.';
  if (/user already registered|already registered|email sudah terdaftar/i.test(msg)) {
    return 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.';
  }
  if (/email address.*invalid|unable to validate email/i.test(msg)) {
    return 'Alamat email tidak valid atau tidak dapat digunakan.';
  }
  if (/email not confirmed|belum diverifikasi/i.test(msg)) {
    return 'Email belum diverifikasi. Silakan periksa kotak masuk email Anda.';
  }
  if (/password should be at least|weak_password/i.test(msg)) {
    return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (/rate limit|over_email_send_rate_limit|too many requests/i.test(msg)) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat lagi.';
  }
  if (/jwt|expired|session/i.test(msg) && /expir/i.test(msg)) return 'Sesi berakhir. Silakan login kembali.';
  if (code === '23505' || /duplicate|already exists|unique/i.test(msg)) {
    if (/room_number|rooms/i.test(msg)) return 'Nomor kamar sudah digunakan.';
    if (/billing_period|tenant_id/i.test(msg)) return 'Tagihan periode ini sudah ada untuk penghuni tersebut.';
    return 'Data duplikat. Data sudah ada.';
  }
  if (/active tenant|double|already.*occup|one active/i.test(msg)) return 'Kamar sudah ditempati penghuni aktif.';
  if (/maintenance/i.test(msg)) return 'Kamar sedang maintenance.';
  if (/active tenant|delete.*room|occupied/i.test(msg) && /delet/i.test(msg)) return 'Kamar masih memiliki penghuni aktif.';
  if (/active tenant must have/i.test(msg)) return 'Penghuni aktif wajib memiliki kamar.';
  if (/property.*match/i.test(msg)) return 'Data tidak sesuai properti Anda.';
  if (/amount|negative|check/i.test(msg) && /negat|check|amount/i.test(msg)) return 'Nominal tidak valid. Jumlah tidak boleh negatif.';
  if (code === 'PGRST116' || /not found|no rows|tidak ditemukan/i.test(msg)) return 'Data tidak ditemukan atau tidak dapat diakses.';
  if (/failed to fetch|network|offline|koneksi/i.test(msg)) return 'Gagal terhubung. Periksa koneksi Anda.';
  if (/row-level|rls|policy|permission|unauthorized|forbidden/i.test(msg)) return 'Data tidak ditemukan atau tidak dapat diakses.';
  return GENERIC;
}

export function computePaymentStatusLocal(amountDue: number, amountPaid: number, dueDate: string, asOf: Date = new Date()): 'unpaid' | 'partial' | 'paid' | 'overdue' {
  if (amountPaid >= amountDue) return 'paid';
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const ref = new Date(asOf);
  ref.setHours(0, 0, 0, 0);
  if (ref.getTime() > due.getTime()) return 'overdue';
  if (amountPaid > 0) return 'partial';
  return 'unpaid';
}

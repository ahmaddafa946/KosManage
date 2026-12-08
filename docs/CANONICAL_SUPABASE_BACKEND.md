# Canonical Supabase backend

KosManage Web currently uses one canonical backend for local and deployed builds:

- Project: `KosManage-Staging`
- Project reference: `dwtczpljhjdqtpfhdmte`
- URL: `https://dwtczpljhjdqtpfhdmte.supabase.co`

The browser client configuration is kept in `src/lib/supabase-config.ts` so stale Vercel environment variables cannot silently route one deployment to another database.

The former Production project (`aamizrsuxbaaiiafrile`) is not used by the current Web build. Its existing records remain untouched in that project as a preserved archive; this change does not copy, merge, or delete those records.

The Staging project has the latest Telegram schema and current test configuration. Keep bot tokens, webhook secrets, and service-role/secret keys in Supabase Edge Function secrets only. Never add them to this repository or browser bundle.

# KosManage

Modern desktop application for small-to-medium boarding house (kos) management.

 > **Platform direction:** Owner uses KosManage Web and Mobile; tenants use the responsive web portal without requiring a mobile app. Tenant PWA installation is optional.

<!-- Screenshot: add a current app screenshot when visual assets are prepared. -->

## Features

- Authentication (email/password and Google OAuth via Supabase Auth)
- Dashboard (occupancy, income, arrears)
- Room management
- Tenant management
- Payment tracking with computed statuses
- Operational and financial reports
- Owner portal: full kos management on desktop and mobile browsers
- Tenant portal: dashboard, room, payments, maintenance reports, history, profile
- Optional tenant PWA installation; browser access remains fully supported

## Architecture overview

```text
Responsive React + TypeScript Web (Owner + Tenant) → Supabase (Auth + PostgreSQL + Storage + RLS)
                 │
                 └→ Tauri (Rust) optional thin desktop shell

Owner Flutter Mobile ────────────────────────────────┘
```

Details: [ARCHITECTURE.md](ARCHITECTURE.md)

## Tech stack

| Layer | Technology |
|-------|------------|
| Web | React, TypeScript, Vite (responsive Owner + Tenant portals) |
| Mobile | Flutter Owner app (existing) |
| Desktop shell | Tauri 2 (optional) |
| Frontend | React, TypeScript, Vite |
| Styling / UI | Tailwind CSS, shadcn/ui, Lucide |
| Backend data | Supabase PostgreSQL + Auth |
| Validation | Zod (client); SQL constraints/triggers (server) |
| Package manager | npm |

## Requirements

- Node.js LTS, npm
- Rust + Tauri Windows prerequisites (for app bootstrap)
- Supabase project / CLI (for migrations & seed)
- Git

## Documentation (SSOT)

| Document | Purpose |
|----------|---------|
| [PRD.md](PRD.md) | Product requirements (ID) |
| [REQUIREMENTS.md](REQUIREMENTS.md) | FR / NFR / SEC IDs |
| [ASSUMPTIONS.md](ASSUMPTIONS.md) | MVP assumptions (ID) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design |
| [DATABASE.md](DATABASE.md) | Schema & integrity |
| [API.md](API.md) | Data operations catalog |
| [UI-UX.md](UI-UX.md) | Visual & UX (ID) |
| [SECURITY.md](SECURITY.md) | Auth, RLS, secrets |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Setup & workflow |
| [TESTING.md](TESTING.md) | Test strategy |
| [AGENTS.md](AGENTS.md) | Rules for AI coding agents |

## Setup

1. Clone the repository.
2. Copy environment file:

```bash
cp .env.example .env
```

3. Fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (never commit real secrets).
4. Apply database migrations (Supabase CLI), e.g. `supabase db reset` when configured.
5. Install dependencies with `npm ci`, then run `npm run dev` for the responsive web portal.
6. Optional desktop shell: `npm run tauri dev` (Rust/Cargo required).

### Demo seed (local)

- Email: `owner@kosmanage.dev`
- Password: `KosManage!dev1`

See [supabase/seed.sql](supabase/seed.sql).

## Environment

| Variable | Description |
|----------|-------------|
| `VITE_SUPABASE_URL` | Supabase API URL |
| `VITE_SUPABASE_ANON_KEY` | Publishable anon key |

Do **not** use the service-role key in the desktop client.

## Development / testing / build

Documented in [DEVELOPMENT.md](DEVELOPMENT.md). App scripts become available after Tauri/React bootstrap.

## Project structure

```text
/
├── README.md, PRD.md, REQUIREMENTS.md, ...
├── supabase/
│   ├── migrations/     # versioned SQL
│   └── seed.sql
├── src/                # React application
└── src-tauri/          # Tauri/Rust thin desktop shell
```

## Tenant access

Tenants use the responsive web portal from a link shared by the owner (for example, through WhatsApp). They do not need to install the mobile app. The browser may offer an optional PWA install prompt; dismissing it does not block access. The service worker caches only the static app shell/assets and must never cache authenticated Supabase API data.

## Database

PostgreSQL tables: `profiles`, `properties`, `rooms`, `tenants`, `payments`.

Ownership-based RLS, occupancy triggers, and payment status computation are defined in:

- [DATABASE.md](DATABASE.md)
- [supabase/migrations/20260326000000_init_kosmanage.sql](supabase/migrations/20260326000000_init_kosmanage.sql)

## Contributing

1. Keep SSOT docs consistent with code and migrations.
2. Follow [AGENTS.md](AGENTS.md) and [SECURITY.md](SECURITY.md).
3. Prefer small PRs focused on one module.
4. Do not expand into future-scope features while MVP is incomplete.

## License

To be determined by the repository owner.

---

# v2.0 — Implemented

Owner & Tenant expansion: role-based auth, master facilities + checkbox, rental countdown Asia/Jakarta, maintenance reports + private photo Storage, payment additive (QRIS/reference/URL/paid_at, simulasi berlabel), tenant dashboards/profile, dan pemisahan Laporan vs Laporan Keuangan. Baseline produk v1.0; expansion ini menjadi v2.0. Tanpa Liquid Glass redesign.

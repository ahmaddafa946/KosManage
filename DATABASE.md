# DATABASE — KosManage

PostgreSQL on Supabase. Schema is the source of truth for integrity and authorization.

## Entity relationship

```text
profiles 1 ─── N properties
properties 1 ─── N rooms
rooms 1 ─── N tenants
tenants 1 ─── N payments
properties 1 ─── N tenants
properties 1 ─── N payments
```

```mermaid
erDiagram
  profiles ||--o{ properties : owns
  properties ||--o{ rooms : has
  rooms ||--o{ tenants : hosts
  properties ||--o{ tenants : has
  tenants ||--o{ payments : pays
  properties ||--o{ payments : has
  rooms ||--o{ payments : references
```

## Tables

### profiles

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK, FK → `auth.users(id)` ON DELETE CASCADE |
| full_name | text | YES | |
| created_at | timestamptz | NO | default `now()` |
| updated_at | timestamptz | NO | default `now()` |

**Purpose:** App profile mirrored from auth user.  
**Indexes:** PK on `id`.

### properties

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK, default `gen_random_uuid()` |
| owner_id | uuid | NO | FK → `profiles(id)` ON DELETE CASCADE |
| name | text | NO | |
| address | text | YES | |
| created_at | timestamptz | NO | default `now()` |
| updated_at | timestamptz | NO | default `now()` |

**Purpose:** Boarding house (kos) owned by a user. MVP uses one primary property per owner (AS-001); schema allows many.  
**Indexes:** `idx_properties_owner_id` on `owner_id`.

### rooms

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK |
| property_id | uuid | NO | FK → `properties(id)` ON DELETE CASCADE |
| room_number | text | NO | unique per property |
| floor | int | YES | |
| price | numeric(12,2) | NO | CHECK `>= 0` |
| status | text | NO | `available` \| `occupied` \| `maintenance` |
| facilities | text | YES | free-text / comma-separated for MVP |
| notes | text | YES | |
| created_at | timestamptz | NO | default `now()` |
| updated_at | timestamptz | NO | default `now()` |

**Constraints:**
- `UNIQUE (property_id, room_number)`
- `CHECK (status IN ('available','occupied','maintenance'))`
- `CHECK (price >= 0)`

**Indexes:**
- `idx_rooms_property_id`
- `idx_rooms_property_status` on `(property_id, status)`

### tenants

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK |
| property_id | uuid | NO | FK → `properties(id)` ON DELETE CASCADE |
| room_id | uuid | YES | FK → `rooms(id)` ON DELETE RESTRICT; required when active |
| name | text | NO | |
| phone | text | YES | |
| email | text | YES | |
| identity_number | text | YES | KTP-like; dummy in seed |
| start_date | date | NO | |
| end_date | date | YES | |
| rent_price | numeric(12,2) | NO | CHECK `>= 0` |
| deposit | numeric(12,2) | YES | CHECK `>= 0` or NULL |
| status | text | NO | `active` \| `inactive` |
| notes | text | YES | |
| created_at | timestamptz | NO | default `now()` |
| updated_at | timestamptz | NO | default `now()` |

**Constraints:**
- `CHECK (status IN ('active','inactive'))`
- `CHECK (rent_price >= 0)`
- `CHECK (deposit IS NULL OR deposit >= 0)`
- `CHECK (end_date IS NULL OR end_date >= start_date)`
- `CHECK (status <> 'active' OR room_id IS NOT NULL)` — active tenant must have room
- **Partial unique:** `UNIQUE (room_id) WHERE status = 'active' AND room_id IS NOT NULL` — one active tenant per room

**Indexes:**
- `idx_tenants_property_id`
- `idx_tenants_room_id`
- `idx_tenants_property_status`

### payments

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK |
| property_id | uuid | NO | FK → `properties(id)` ON DELETE CASCADE |
| tenant_id | uuid | NO | FK → `tenants(id)` ON DELETE RESTRICT |
| room_id | uuid | YES | FK → `rooms(id)` ON DELETE SET NULL; denormalized snapshot of room at billing |
| billing_period | text | NO | e.g. `2026-03` (YYYY-MM) |
| due_date | date | NO | |
| amount_due | numeric(12,2) | NO | CHECK `>= 0` |
| amount_paid | numeric(12,2) | NO | default 0, CHECK `>= 0` |
| payment_date | date | YES | |
| payment_method | text | YES | `cash` \| `transfer` \| `ewallet` \| `qris` |
| status | text | NO | computed: `unpaid` \| `partial` \| `paid` \| `overdue` |
| notes | text | YES | |
| created_at | timestamptz | NO | default `now()` |
| updated_at | timestamptz | NO | default `now()` |

**Constraints:**
- `UNIQUE (tenant_id, billing_period)`
- `CHECK (amount_due >= 0 AND amount_paid >= 0)`
- `CHECK (status IN ('unpaid','partial','paid','overdue'))`
- `CHECK (payment_method IS NULL OR payment_method IN ('cash','transfer','ewallet','qris'))`
- `CHECK (billing_period ~ '^[0-9]{4}-[0-9]{2}$')`

**Indexes:**
- `idx_payments_property_id`
- `idx_payments_tenant_id`
- `idx_payments_property_status`
- `idx_payments_due_date`
- `idx_payments_billing_period`

### notifications (shared Web/Mobile event feed)

| Column | Type | Nullable | Notes |
|--------|------|----------|-------|
| id | uuid | NO | PK, default `gen_random_uuid()` |
| profile_id | uuid | NO | FK → `profiles(id)` ON DELETE CASCADE; recipient account |
| title | varchar(200) | NO | Short notification title |
| message | text | NO | Human-readable message |
| type | varchar(50) | NO | Event identifier, e.g. `maintenance_created`, `maintenance_status_changed`, `billing_created` |
| data | jsonb | NO | Default `{}`; related entity IDs/deep-link metadata |
| is_read | boolean | NO | Default `false` |
| created_at | timestamptz | NO | Default `now()` |

**Purpose:** One persisted notification feed shared by the Tenant Web portal and Owner Mobile application. The client displays the latest 50 rows; the unread badge is counted independently over all unread rows for the signed-in profile.

**Indexes:** `idx_notifications_profile (profile_id, is_read, created_at DESC)`.

**RLS and privileges:**
- `SELECT`: authenticated user can read only rows where `profile_id = auth.uid()`.
- `UPDATE`: authenticated user can update only their own rows; the `WITH CHECK` keeps `profile_id` unchanged.
- No authenticated `INSERT` or `DELETE`; application clients cannot forge notifications. Event rows are inserted by trusted database triggers or server-side functions.
- RLS stays enabled; authenticated receives only `SELECT, UPDATE` table privileges. Realtime publication is enabled for `public.notifications`.

**Canonical migration source:** The shared Supabase project is managed from the Mobile repository, not by a duplicate Web-side schema. The relevant tracked migrations are:
- `ahmaddafa946/KosManage_MobileApp/supabase/migrations/20261008000000_payment_billing_system.sql` — creates the table, index, and initial own-row policies.
- `.../20261008100000_payment_reliability_hardening.sql` — hardens notification SELECT/UPDATE policies.
- `.../20261203140000_grant_table_privileges_for_roles.sql` — grants authenticated only SELECT/UPDATE on notifications.
- `.../20261209090000_notification_center_maintenance_events.sql` — persists maintenance events and adds notifications to `supabase_realtime`.

The Web repository intentionally does not duplicate these migrations; schema changes are authored and applied through the canonical Mobile backend repository so the shared database has one migration history.

## Why these tables (and not more)

| Table | Business reason |
|-------|-----------------|
| profiles | Link auth user to app profile |
| properties | Multi-property-ready ownership root |
| rooms | Core inventory |
| tenants | Occupancy records |
| payments | Billing per period |

**Not in MVP:** `staff`, `roles`, `documents`, `utilities` — no clear MVP business need (see ASSUMPTIONS). The `notifications` table is part of the shared operational schema described above.

## Status computation (payments)

Authoritative function `compute_payment_status(amount_due, amount_paid, due_date, as_of date default current_date)`:

1. If `amount_paid >= amount_due` → `paid`
2. Else if `as_of > due_date` → `overdue`
3. Else if `amount_paid > 0` → `partial`
4. Else → `unpaid`

`BEFORE INSERT OR UPDATE` trigger on `payments` sets `status` from this function. Client-supplied status is ignored/overwritten.

## Room occupancy sync

Trigger on `tenants` after insert/update/delete:

1. If tenant becomes `active` with `room_id`: set that room `status = occupied` (room must not be `maintenance` — enforced by trigger raising exception).
2. Recompute previous room (on room change or deactivate): if no remaining active tenants → set `available` **unless** current status is `maintenance`.
3. Reject assigning active tenant to room with status `maintenance`.
4. Reject assigning active tenant to room that already has another active tenant (partial unique also enforces).

## Updated_at

Shared trigger `set_updated_at()` on all tables before update.

## Profile provisioning

Trigger on `auth.users` after insert: create `profiles` row with `id = new.id`.

Optional: after profile create, do **not** auto-create property in DB trigger (keep explicit in app on first login) — app creates first property. Seed creates property for demo user.

## RLS summary

All tables enable RLS. Policies use ownership via `properties.owner_id = auth.uid()` (profiles use `id = auth.uid()`). See `SECURITY.md` for full policy matrix.

Helper (security definer, stable):

```sql
is_property_owner(p_property_id uuid) returns boolean
-- exists (select 1 from properties where id = p_property_id and owner_id = auth.uid())
```

## Migrations

| File | Purpose |
|------|---------|
| `supabase/migrations/20260326000000_init_kosmanage.sql` (Web bootstrap baseline) | Initial Web-owned schema objects |
| Shared backend — see `ahmaddafa946/KosManage_MobileApp/supabase/migrations/` | Canonical operational schema, including notifications, billing, maintenance, shared RLS and Realtime |

## Seed

`supabase/seed.sql`:

- 1 owner profile (linked to a documented auth user UUID placeholder)
- 1 property
- 25 rooms (mix of available / occupied / maintenance)
- ~21 active tenants
- payments: paid, partial, unpaid, overdue mix

Seed uses dummy PII only. Auth user must exist or be created via Supabase Auth before FK to `auth.users` works — seed documents the expected flow.

## Dashboard query guidance

Prefer aggregate queries scoped by `property_id`:

- Room counts by status: `GROUP BY status`
- Active tenant count: `WHERE status = 'active'`
- Income this month: payments filtered by `billing_period` or `payment_date`
- Outstanding: `status IN ('unpaid','partial','overdue')`

Avoid unbounded selects without filters as data grows.

---

# v2.0 Planned Schema Delta (NOT YET APPLIED — no migration file in this stage)

## profiles
- ADD role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','tenant'))
- ADD email text NULL (display copy, D1); ADD phone text NULL
- Sync aman dari auth.users via trigger/app (final di migration); profiles.email bukan auth source.

## tenants
- ADD profile_id uuid NULL REFERENCES profiles(id) ON DELETE SET NULL
- Partial unique: UNIQUE (profile_id) WHERE status='active' AND profile_id IS NOT NULL
- Index idx_tenants_profile_id.

## facilities (new)
- id uuid PK; property_id FK→properties CASCADE; name text NOT NULL; is_active bool DEFAULT true; timestamps
- UNIQUE (property_id, (lower(btrim(name)))) — final di migration; idx_facilities_property + partial active.

## room_facilities (new M2M)
- room_id FK→rooms CASCADE; facility_id FK→facilities RESTRICT/CASCADE (final: CASCADE on room, RESTRICT on facility bila dipakai); PK (room_id, facility_id).

## rooms.facilities legacy
- PRESERVE; DEPRECATED read-only; migrasi parse '+' dan ',' → master per property (corrective 20260331); stop write baru (UI checkbox only).

## maintenance_reports (new)
- id PK; property_id FK CASCADE; room_id FK SET NULL; tenant_id FK RESTRICT; title; description; category CHECK (AC/electrical/plumbing/furniture/internet/other); priority (low/medium/high); status (submitted/in_progress/resolved/closed) DEFAULT submitted; image_url NULL; created_at/updated_at; resolved_at NULL.
- CHECK transisi dasar + trigger resolved_at (final di migration).
- Indexes: property_id, tenant_id, status, (property_id, status).

## payments additive
- KEEP status/payment_method/payment_date canonical (D3).
- ADD payment_method value 'qris' ke CHECK; ADD payment_reference text NULL; ADD payment_url text NULL; ADD paid_at timestamptz NULL.
- Trigger status existing dipertahankan.

## RLS plan
- helper pindah private.is_property_owner hardened (D5); policies rooms/tenants/payments/facilities/room_facilities via ownership; maintenance_reports: tenant own (tenant.profile_id=auth.uid()), owner via property; UPDATE USING+WITH CHECK semua.
- Storage policies bucket maintenance-reports private (final di migration).

## Migration strategy
- Satu/lebih migration additive berurutan: 1) profiles+tenants link 2) facilities+M2M+legacy backfill 3) maintenance_reports 4) payments additive 5) helper private + RLS + storage. Backfill non-destruktif; rollback = drop new objects only.

## daysRemaining (computed, NOT stored)
- Derived in src/lib/rental.ts from tenants.end_date vs Jakarta calendar date. No column, no trigger.

## maintenance_reports (Slice 5, FR-110..112)
- id PK; property_id FK CASCADE; room_id FK SET NULL; tenant_id FK RESTRICT; title/description bounded; category/priority/status CHECKs; image_url NULL (planned, Slice 6 fills via Storage); timestamps + resolved_at NULL.
- Lifecycle source of truth: forward-only submitted->in_progress->resolved->closed (trigger guard_maintenance_transition). resolved_at set on resolve, retained on closed, else NULL.
- Integrity trigger: tenant.property match, room match + tenant current room, active-tenant INSERT.
- Indexes: property_id, tenant_id, status, (property_id, status), room_id.

## Maintenance photo storage (Slice 6 implementation)
- Bucket maintenance-reports PRIVATE, 5MB, JPEG/PNG/WebP. Path {property_id}/{tenant_id}/{report_id}/{filename}.
- image_url stores OBJECT PATH, never signed URL. Trigger guard_maintenance_image_url enforces prefix + rejects URLs/traversal.

# FITORA core database — Phase 2

**Current implementation: Phase 8.** This document retains the original Phase 2 record below. The [Phase 8 integration report](../docs/PHASE_8_INTEGRATION.md) describes current tables, RLS, Storage, notifications, Realtime, test results and limitations. All 15 application tables now have RLS; only rentals and notifications are published to Realtime. A 15-minute Cron job generates daily return/overdue inbox reminders.

Project: [FITORA Development](https://supabase.com/dashboard/project/pkxuxdkgrdnddfcmmiyw), organization **Coffee and Code**, Singapore (`ap-southeast-1`), Free plan. PostgreSQL 17. Project URL: `https://pkxuxdkgrdnddfcmmiyw.supabase.co`.

This document records the Phase 2 foundation; its access and test descriptions below are historical. Phase 3 added secure authentication and write policies. Phase 4 connected catalog/rental reads. Phase 5 added transaction-safe checkout and simulated payments. Phase 6 added scoped owner APIs and photo Storage. See the [Phase 3 security report](../docs/PHASE_3_AUTH_SECURITY.md), [Phase 4 integration report](../docs/PHASE_4_INTEGRATION.md), [Phase 5 transaction report](../docs/PHASE_5_RENTALS.md) and [Phase 6 owner report](../docs/PHASE_6_OWNER_UI.md) for historical behavior. Phase 7 adds protected rental transitions, pickup QR, return inspections and Realtime; see the [Phase 7 report](../docs/PHASE_7_RENTAL_MANAGEMENT.md) for current behavior.

## Applied migrations

| Version | Purpose |
| --- | --- |
| `20261013142806_core_database.sql` | Eight core tables, nine status/role enums, money/date constraints, foreign keys, uniqueness, indexes, timestamps, rental price protection and subtotal integrity. |
| `20261013142816_core_access.sql` | RLS and explicit grants: published catalog reads, own profile reads, customer/owner rental reads. No client writes yet. |
| `20261013143131_generated_total_constraints.sql` | Explicit NOT NULL on generated rental and line totals. |
| `20261014005415_authentication_and_roles.sql` | Secure profile trigger, protected role/column grants, customer/owner RLS and atomic pickup booking. |
| `20261014012941_customer_rental_catalog_reads.sql` | Customer-scoped historical shop/item/variant reads for existing rentals. |
| `20261014090109_rental_checkout_payments.sql` | Authoritative availability/quotes, locked idempotent reservations, payments, references and stock-reduction protection. |
| `20261014142827_owner_mobile_ui.sql` | Scoped owner contacts/dashboard, pending booking decisions, atomic inventory editing and photo Storage policies. |
| `20261015011456_rental_lifecycle_statuses.sql` | Ready-for-pickup and rented status labels, committed separately. |
| `20261015011506_rental_qr_returns.sql` | Protected lifecycle, private QR credentials, returns/fees, pending reservations, overdue stock and Realtime. |
| `20261015012600_pickup_stock_guard.sql` | Physical availability check under locks before pickup. |
| `20261015071646_supporting_customer_features.sql` | Favorites, verified reviews, inbox events, receipt metadata, cancellation, derived analytics, avatar/shop/receipt Storage policies and notification Realtime. |
| `20261015071659_rental_reminder_schedule.sql` | Hosted Cron schedule for durable return/overdue reminders. |

Files were initially created by the Supabase CLI and synchronized to the versions assigned by the hosted migration service. Local filenames match the hosted migration history. Seed data is deliberately separate from schema migrations.

## Tables and relationships

- `profiles.id` references an actual `auth.users.id`; the profile UUID is not generated independently. Roles: `customer`, `shop_owner`, `admin`.
- `shops.owner_id → profiles.id`. One owner can own multiple shops; a shop has one owner in this core model.
- `items → shops, categories`; `item_variants → items`; `item_images → items`.
- `rentals → profiles` (customer) and `shops`.
- `rental_items → rentals, items` and a composite `(variant_id, item_id)` FK to `item_variants`. A variant cannot be assigned to the wrong item. A trigger also rejects an item belonging to a different shop than the rental.

All eight tables have UUID primary keys and TIMESTAMPTZ creation/update fields. Required data uses NOT NULL. Updates preserve `created_at` and refresh `updated_at` server-side. Archiving is preferred over deleting catalog data referenced by rental history.

Unique constraints/indexes cover usernames, normalized category names, item/size/color combinations, one variant per rental, image paths/order per item, and at most one primary image per item. A primary image is optional while preparing a listing.

## Money and calendar contract

All money is **NUMERIC(12,2)**, in PHP; no floating-point SQL money columns. Negative/NaN amounts and invalid quantities are rejected.

This core implementation uses a **daily rate** and an **exclusive return date**: November 1 to November 3 is two rental days. `rental_days = return_date - rental_start_date`. Same-day periods are rejected. These are calendar DATE fields; business timezone is Asia/Manila. Shop opening/closing hours are TIME without a timezone. Overnight shop hours are not supported in this initial model.

- `rental_items.agreed_rental_price` stores the agreed daily price and never reads the current item price after booking.
- Line `subtotal` is generated as `quantity × agreed_rental_price × rental_days`.
- Rental `total_amount` is generated as `subtotal + service_fee + delivery_fee + deposit_amount + penalty_amount`.
- Deferred database constraints require header subtotal to equal the sum of lines at transaction completion. A header with a nonzero subtotal and its lines must be inserted in **one database transaction**, not separate REST requests.
- Booked line identity/quantity/price/duration and rental customer/shop/calendar dates are immutable. Rescheduling or changing a line requires a deliberate later cancellation/rebooking workflow.
- Generated totals must be omitted from INSERT/UPDATE payloads. Supabase's generated types may list them as writable even though PostgreSQL rejects explicit values.

The Phase 1 frontend currently uses a flat period price. Phase 3 must reconcile that display/quote behavior with the daily-rate database contract before connecting checkout. Stock quantity is physical inventory count, **not** availability for a requested period. This phase does not prevent overlapping bookings; the future transaction must lock and validate stock/date overlap before any customer booking writes are enabled.

## Access boundary

RLS is enabled on every core table. Anonymous users can read active shops and available catalog records. Signed-in users can read their own profile and rentals; shop owners can read rentals for their own shops and their draft catalog. Private profiles are not publicly readable. All direct client writes are denied, including role promotion and price/payment manipulation.

The `admin` enum is reserved; it does not grant unrestricted client access. Trusted server operations provision profiles/roles and seed data. There is no signup profile trigger yet; secure profile provisioning, account-status enforcement, approved owner mutations, and booking RPCs belong to Phase 3. No secret/service-role key belongs in the Expo bundle.

## Development seeds

Applied and verified:

| Data | Count / contents |
| --- | --- |
| Auth users / profiles | Two confirmed Auth accounts created through the Dashboard: `customer@fitora.example` (Mika Santos), `owner@fitora.example` (Rosa Orbong). Passwords remain with the user. |
| Shop | Orbong's Rental Shop; illustrative SJDM address/coordinates, 10:00–18:00. |
| Categories | Dresses, Suits, Traditional Wear. |
| Items | Pink Flower Dress, ₱450/day, ₱500 deposit; Formal Tuxedo, ₱550/day, ₱700 deposit. |
| Variants | XS/S/M/L/XL for each item; Pink dress / Black tuxedo; sample quantities 1–2. |
| Images | Two planned object paths. The files/bucket have **not** been uploaded/created. |
| Rentals / lines | Zero. Verification rentals were rolled back, not left as real bookings. |

Names, contact addresses, coordinates, prices, stock and deposits are development examples, not verified business policies. Optional phone/image fields are null rather than inventing private contact details.

`seed.sql` creates categories and can run after normal local database reset. `seed_development.sql` requires the two real Auth accounts first, resolves their actual IDs, and inserts the shop/catalog. Both scripts can be rerun without duplicates and avoid overwriting existing edited data. No seed SQL inserts into `auth.users` or `auth.identities`.

To seed a fresh development installation:

1. Apply migrations through the CLI or hosted migration tooling.
2. Create the two users through Dashboard → Authentication → Users → Add user, with auto-confirm, or use the optional server script below.
3. Run `seed.sql`, then `seed_development.sql` in a trusted SQL session. Do not put development identities/data into a production project.

Optional supported Auth Admin API alternative (not needed for the already-created users): copy `.env.seed.example` to ignored `.env.seed.local`, supply a server-only key locally, then run from the repository root:

```sh
node --env-file=.env.seed.local scripts/seed-auth.mjs
```

The script uses the supported `/auth/v1/admin/users` endpoint with auto-confirm, does not send invitation emails, does not reset existing passwords, and stores newly generated credentials only in ignored `.seed-credentials.local.json`. It is restricted to this development project or localhost. Never import it into the app. See [Supabase Admin createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser).

## Generated types

`src/types/database.ts` was generated directly from the deployed Supabase schema after all migrations. It includes Row/Insert/Update shapes, relationships, enum unions and table helper types. PostgreSQL NUMERIC maps to TypeScript `number` in this output; financial calculations remain authoritative in PostgreSQL.

For future regeneration, authenticate the CLI, then run `scripts/generate-database-types.ps1` or use:

```sh
npx supabase gen types --project-id pkxuxdkgrdnddfcmmiyw --schema public
```

Save successful output as UTF-8 in `src/types/database.ts`. The PowerShell helper leaves the old file untouched if generation fails.

## Tests and results

```sh
npm ci --prefix supabase/tests
npm test --prefix supabase/tests
npm run typecheck
npm run lint
```

On Windows with blocked PowerShell npm scripts, use `npm.cmd` / `npx.cmd`.

- Three migrations applied successfully on the hosted PostgreSQL 17 project.
- **31 isolated PostgreSQL tests passed** using pinned PGlite. The local test harness has a minimal Auth contract test double; it never writes fabricated users to Supabase. Real Auth service behavior is not part of this local test harness.
- `tests/live-smoke.sql` passed on the hosted project using the actual confirmed Auth IDs. Tests cover generated totals, unchanged historical prices, bad stock/variant rejection, customer/owner reads, unrelated-user isolation, anonymous reads and denied writes. Every test mutation rolls back.
- Seed rerun verified: 2 profiles, 1 shop, 3 categories, 2 items, 10 variants, 2 image rows; zero rental artifacts.
- Root application TypeScript and ESLint checks both passed after adding the generated types and database tooling.
- Security advisor: no schema/RLS findings. One Auth warning remains: leaked-password protection is disabled; [Supabase documents this as a Pro-plan feature](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). The approved Free plan was retained.
- Performance advisor: informational unused-index notices on a new/lightly-used database. These support the upcoming query patterns and were retained.

## Phase 3 needs

Connect the existing frontend to Auth and the typed client, add secure profile provisioning and user-scoped queries, provision Storage/upload images, and implement server-authoritative booking with date/stock concurrency checks. Introduce state-transition/payment controls and minimal customer QR support only when authorized. Add saved delivery address/payment-method fields or related entities before persisting those checkout choices; the requested Phase 2 schema has fulfillment method/payment **status**, but no address/payment **method** column. Actual pickup/return event timestamps, cancellation policy and idempotency also remain future schema work.

No owner UI, messages, notifications, reviews, maps, advanced inventory tables or checkout integration were built in Phase 2.

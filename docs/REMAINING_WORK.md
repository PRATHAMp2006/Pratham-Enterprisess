# Current Source Audit — Pratham Enterprises

Audit basis: `pratham-enterprises(2).zip`, inspected on 2026-11-07. This is a source-code review, not a live Supabase penetration test or production deployment verification.

## Verified locally

- `npm test`: 6 tests passed. These tests mostly exercise simulations and helper logic; they do not prove database/RLS/Edge Function security.
- `npm run lint`: passed.
- `tsc -p frontend/tsconfig.json --noEmit`: passed.
- `npm run migrate:data -- --dry-run`: completed using the local JSON export. This validates a local mapping plan only, not a live Supabase import.
- Vite production build: not verified from the included `node_modules` because the packaged Rollup Linux optional binary was missing. Reinstall using `npm ci` before testing the production build.

## Critical remaining work

1. Replace plaintext OTP handling. `assign-technician` writes `otp_display`, the PostgreSQL RPC compares `otp_display` instead of `otp_code_hash`, service request queries select `*`, and technician queries can retrieve the OTP column. Remove the default customer-facing OTP fallback `4829`. Generate and verify OTP server-side, use a keyed hash, deliver it only to the customer, and never expose it through technician/service-list queries.
2. Fix OTP attempt persistence. `verify_otp_and_complete_job` increments attempts and then raises an exception for a wrong OTP. The failed statement's changes are rolled back; return a structured failure after persisting the counter (or use a separate safe transaction design).
3. Make role and row authorization comprehensive. Review profile access for assigned technicians, service request status transitions, service report field-level updates, attendance fields, and staff deletion/deactivation. The technician job view needs customer details required to perform an assigned job without exposing unrelated customer information.
4. Restrict notification dispatch. `send-notification` lets staff/technicians target any existing profile and accepts a caller-supplied `recipientEmail`; restrict recipient/type based on role and business event, remove caller-controlled email overrides, escape email content, add rate limiting, and record delivery outcomes.
5. Make Edge Function writes transactional or handle every error. `create-staff` ignores errors from profile/staff/technician inserts; `assign-technician` ignores assignment-log and notification errors; `generate-invoice` ignores invoice-item and notification errors. Return success only when required writes have succeeded.
6. Route invoice creation through `generate-invoice`. `billingService.create` currently inserts invoice and items directly. Derive prices/tax from trusted configuration/catalog data, use a safe invoice-number sequence, and create invoice plus items atomically.
7. Prevent client-side payment status changes. `billingService.markAsPaid` directly updates an invoice and then inserts a payment record separately, ignores payment insert errors, and can manufacture a transaction reference. Use an authorized atomic payment-recording operation or verified payment-provider webhook.
8. Complete invoice PDF handling. The current PDF utility uses hardcoded fallback GSTIN/address/phone/email, fixed 9% CGST + 9% SGST, client-side generation/upload, and a one-page hand-built PDF. Remove fake legal details, validate configured company/tax details before invoicing, calculate applicable tax based on verified transaction settings, generate PDFs reliably server-side, and store them in private Storage.
9. Complete actual uploads. Technician task fields accept before/after image URLs rather than uploading files. The signature is stored as a data URL in the database. Upload images/signatures into the existing private Storage buckets and store only object paths in the database.
10. Complete AMC history. Renewal currently edits the existing contract row in place. Create a new renewal record linked through `previous_contract_id` so prior contracts remain auditable.
11. Complete service scheduling. `service_schedules` has no assigned technician field and the UI has no technician assignment. Add scheduling/assignment workflow, visit completion linkage, and update AMC completed-visit counts consistently.
12. Fix attendance atomicity and database validation. Frontend check-in/check-out uses multiple independent writes; enforce check-in/check-out transitions and immutable timestamps with a transaction/RPC and database constraints.
13. Complete staff lifecycle. `UserManagement` deletes from `profiles`, but there is no corresponding Auth user deletion/deactivation operation; the profiles RLS policies also do not provide a delete policy. Implement a privileged, audited staff deactivation/deletion workflow and role-change side-effects.
14. Fix auth listener initialization. `authStore.checkAuth` returns before registering `onAuthStateChange` when there is no session. Register the listener independently of whether a session exists, and ensure it remains active through sign-in/sign-out/token refresh.
15. Separate Admin, CRM and Manager experiences and permissions. They currently share `/admin` routes and `AdminDashboard`; implement genuinely role-appropriate dashboard content and permissions, not just hidden navigation items.
16. Enable and test Realtime. The layout subscribes to `notifications`, but the migrations do not add the table to the `supabase_realtime` publication. Enable it in a migration or project configuration and verify delivery.
17. Fix and verify the SQLite import before any live run. The current dry-run only prepares in-memory plans. The live importer ignores many Supabase write errors, does not create invoice_items, omits `installed_asset_id` when importing service requests and `service_request_id` for schedules, and has a customer-profile conflict: the auth trigger auto-creates a random customer_id, then the importer upserts on customer_id while user_id is already unique. This can break customer/asset/request relationships while the script still reports success. Reconcile the trigger/import strategy, check every error, import in a controlled/idempotent order, and verify target counts/foreign keys from the live database.
18. Provision existing users safely. The importer creates users with random temporary passwords but does not send password setup/reset invitations. Use a supported invitation/reset workflow; do not expose generated passwords.
19. Replace SQL seed's direct `auth.users` inserts and demo identities with a development-only supported Auth Admin seeding process. Never run demo credentials or personal-looking demo data against production.
20. Expand tests to run against an actual local Supabase stack or test project: RLS cross-user/cross-role access, storage access, Edge Function auth, OTP expiry/replay/attempt persistence, payment integrity, migration idempotency and end-to-end workflows.
21. Update documentation. `MIGRATION_REPORT.md` and `SECURITY.md` currently claim items are verified that the current source does not implement or the local review could not verify. The deployment guide uses `--no-verify-jwt`; deploy these authenticated functions with JWT verification enabled unless a carefully justified alternative is implemented.

## Cleanup performed in this source snapshot

- Excluded `.git/` from the distributable ZIP. The Git history contains old Express/Prisma/SQLite backend files; preserve the original repository separately. If that history was pushed to a remote, review/purge sensitive historical database artifacts before making the repository public.
- Excluded the root `node_modules/` directory (about 393 MiB uncompressed); run `npm ci` after extraction.
- Excluded `.env.local` and `frontend/.env`. The uploaded `.env.local` contained service-side secret variables; rotate them if they are real credentials.
- Excluded the two SQLite `.db.bak` binary backups from the source snapshot. Keep them securely offline.
- Retained `backup/sqlite_export.json` only because the current migration script requires it. It contains sensitive business/user information; do not commit or publish it. `.gitignore` already excludes `backup/`.
- Removed unused frontend dependencies `@radix-ui/react-icons`, `@radix-ui/react-slot`, and `class-variance-authority` after confirming there are no imports/usages. Kept `tailwindcss-animate` because Tailwind config loads it.

## Production gate

Do not deploy this version for real customer use until the critical security items, data import, payments/invoices, storage workflows, and role-based integration tests are complete and verified against a real Supabase environment.

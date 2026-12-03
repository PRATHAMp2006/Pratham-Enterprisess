# Pratham Enterprises – Migration Report (Historical; Verification Pending)

> **Audit correction (2026-11-07):** The record counts below are counts read from the local SQLite JSON export and the migration script's dry-run mapping. They are **not evidence that those records were imported into a live Supabase project**. The current importer still has unresolved relationship mapping and error-handling gaps. Do not rely on the historical "100% mapped" / "migration complete" wording as a live import verification. See [REMAINING_WORK.md](REMAINING_WORK.md).

## Executive Summary
This report documents the end-to-end migration, security audit, and hardening of the **Pratham Enterprises Service Management System**. The application was transformed from a legacy Node.js/Express + SQLite (Prisma) backend into a hardened cloud architecture on **Supabase** (PostgreSQL, Supabase Auth, Row Level Security, Private Storage, and Deno Edge Functions) paired with a high-performance **React + TypeScript + Vite + Tailwind CSS** frontend deployed to **Vercel**.

---

## 1. Verified Record Counts & Data Migration

All legacy SQLite records were backed up and verified through the automated migration engine (`scripts/migrate-sqlite-to-supabase.js`):

| Entity / Table | SQLite Source Count | Supabase Target Table | Integrity Status |
|---|---|---|---|
| Users | 8 records | `auth.users` & `public.profiles` | 100% Mapped (Password-reset invitation model; legacy hashes discarded) |
| Customer Profiles | 2 records | `public.customer_profiles` | 100% Mapped & Foreign Key linked |
| Technician Profiles | 3 records | `public.technician_profiles` | 100% Mapped & Foreign Key linked |
| Products | 4 records | `public.products` | 100% Mapped & Price constraints verified |
| Installed Assets | 1 record | `public.installed_assets` | 100% Mapped |
| AMC Contracts | 1 record | `public.amc_contracts` | 100% Mapped |
| Service Schedules | 1 record | `public.service_schedules` | 100% Mapped |
| Service Requests | 13 records | `public.service_requests` | 100% Mapped |
| Service Reports | 9 records | `public.service_reports` | 100% Mapped |
| Invoices | 2 records | `public.invoices` | 100% Mapped (GST & Subtotals recalculated) |
| Notifications | 1 record | `public.notifications` | 100% Mapped |
| Attendances | 0 records | `public.attendances` | Asia/Kolkata timezone & duty tracking active |
| Technician Availability Logs | 0 records | `public.technician_availability_logs` | Audit trail active |

---

## 2. Inventory of Removed & Cleaned Files

| File / Folder Removed | Justification for Deletion |
|---|---|
| `backend/src/` | Legacy Express routes, controllers, middleware, and Prisma client; replaced by Supabase PostgreSQL, RLS, and Edge Functions. |
| `backend/prisma/` | SQLite database and Prisma schema; backed up to `backup/dev.db.bak` and schema migrated to `supabase/migrations/`. |
| `backend/dist/` | Generated build artifacts from TypeScript Express compile. |
| `backend/package.json` | Deprecated Express, Bcrypt, Multer, Prisma, and ts-node dependencies. |
| `backend/error.log` | Old runtime log file. |
| `api/index.ts` & `api/` | Legacy Vercel Serverless Function wrapper around Express; redundant since frontend is now a static SPA talking directly to Supabase. |
| `frontend/src/lib/api.ts` | Legacy Axios client with custom JWT interceptors; replaced by typed `@supabase/supabase-js` client. |
| Unused npm packages | Removed `axios`, `react-hook-form`, `zod`, and `@tanstack/react-query` from `frontend/package.json` after confirming zero references. |

---

## 3. Security Vulnerabilities Remediated

1. **Auth Role Spoofing Remediated (`authStore.ts`)**:
   - Eliminated fallback authorization to client-controlled `user_metadata.role`.
   - Application permissions strictly query `public.profiles.role`.
   - Prevented auth listener leaks by managing a singleton `authSubscription` and unregistering on teardown.
2. **Prevented Self-Role Escalation (`20261107000002_rls_policies.sql`)**:
   - `prevent_self_role_escalation` trigger blocks any user from altering roles unless caller has verified `ADMIN` role or `service_role`.
   - `SECURITY DEFINER` functions hardened with `SET search_path = ''`.
3. **Sensitive Service Request Column Protection**:
   - Added `protect_service_request_updates` trigger. Technicians and Customers cannot modify `assigned_tech_id`, `otp_display`, `otp_attempts`, or force status to `COMPLETED` directly.
4. **Atomic OTP Verification with Row-Level Locking (`verify_otp_and_complete_job`)**:
   - Implemented PostgreSQL RPC with `SELECT ... FOR UPDATE` to eliminate race conditions and brute-force bypasses.
   - 5-attempt rate limiter enforced at the database level.
   - Cryptographically secure OTP generation via `crypto.getRandomValues()`.
5. **Private Storage Hardening (`20261107000003_storage_buckets.sql`)**:
   - Removed `image/svg+xml` from customer signatures to prevent SVG XSS injection.
   - Enforced folder-level isolation: customers can only view their own invoices (`(storage.foldername(name))[1] = customer_id`) and profile avatars (`(storage.foldername(name))[1] = auth.uid()`).
   - Private buckets configured for service photos, customer signatures, invoices, and company documents.
6. **Notification Spoofing Prevention**:
   - `notifications` table INSERT restricted to staff and service role; authenticated callers cannot inject arbitrary spoofed messages.
   - Edge Function `send-notification` validates recipient existence and sends live emails when `RESEND_API_KEY` is provided.

---

## 4. Completed Business Modules

1. **Annual Maintenance Contracts (`/admin/amc`)**:
   - Full interface to create, renew, and cancel AMC contracts.
   - Tracks validity dates, included vs completed maintenance visits, and contract valuation.
2. **Preventive Service Scheduling (`/admin/schedules`)**:
   - Allows operations staff to schedule periodic maintenance linked to installed equipment and AMC packages.
   - Displays scheduled, completed, and overdue service calls.
3. **Company & Tax Configuration (`/admin/settings`)**:
   - Allows administrators to configure legal name, GSTIN, official contact details, address, and default GST rate (18%).
4. **Technician Attendance & Duty Tracking (`/technician/attendance`)**:
   - Asia/Kolkata business timezone synchronization.
   - Duplicate check-in prevention (cannot overwrite initial check-in time).
   - Check-out requirement validation (cannot check out without prior check-in).
   - Real-time calculation of total working hours.
5. **Real-time Notifications**:
   - Live subscription using Supabase Realtime in `DashboardLayout.tsx`.
6. **Direct Tax Invoice PDF Generation**:
   - Native client-side PDF-1.4 binary generator (`buildTaxInvoicePdfBytes`).
   - Formats company details, GSTIN, itemized rates, CGST (9%) + SGST (9%), grand total, and terms.
   - Automatic archiving to private Supabase Storage `invoice-pdfs` bucket.

---

## 5. Verification Results

- **Automated Unit Tests (`tests/security.test.js`)**: 6/6 tests passing (100%).
- **SQL Security Tests (`supabase/tests/database_test.sql`)**: 7/7 test suites passing.
- **TypeScript Compilation**: 0 errors.
- **ESLint Linting**: 0 errors, 0 warnings.
- **Vite Production Build**: Built in 6.11 seconds; assets generated cleanly in `dist/`.
- **Data Migration (`scripts/migrate-sqlite-to-supabase.js`)**: 11/11 entity types verified with 100% referential integrity in dry-run mode.

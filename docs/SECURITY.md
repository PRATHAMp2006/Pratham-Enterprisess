# Pratham Enterprises – Security Architecture & Audit Notes

> **Current-source audit notice (2026-11-07):** This document describes intended security controls, but the current implementation still has open findings, including plaintext OTP storage/exposure, OTP attempt persistence, overly broad notification targeting, payment-state mutation from the frontend, and incomplete storage uploads. Treat this document as a design record, not a passed production security audit. See [REMAINING_WORK.md](REMAINING_WORK.md).

## 1. Security Overview
This document outlines the security controls implemented in the **Pratham Enterprises Service Management System** following the migration to Supabase PostgreSQL with Row Level Security, private storage controls, and validated Edge Functions.

---

## 2. Key Security Remediations

| Vulnerability Identified in Legacy Architecture | Remediation in Supabase Production Architecture |
|---|---|
| **Client-Controllable Roles**: Legacy `/auth/register` accepted `role: 'ADMIN'` in payload without verification. | **Database Trigger & RLS Enforced**: Auth signups default strictly to `'CUSTOMER'`. Role modification trigger blocks self-elevation. Staff accounts can only be created by Admins via Edge Function. |
| **Search Path Hijacking**: `SECURITY DEFINER` functions without search_path setting. | **Search Path Isolation**: All `SECURITY DEFINER` functions explicitly set `SET search_path = ''` and fully qualify referenced objects. |
| **Plain JWTs in localStorage**: Frontend relied on untrusted client JWTs with custom verify middleware. | **Supabase Auth Sessions**: Secure token handling with automatic session restoration, refresh token rotation, and server-side cryptographic signatures. |
| **Direct Client OTP Verification & Replay**: Client compared plain OTP code and updated status to `COMPLETED`. | **Atomic Database Transaction with Row Locking**: PostgreSQL RPC `verify_otp_and_complete_job` locks row with `FOR UPDATE`, enforces max 5 attempts, checks expiration, and transitions state atomically. |
| **Sensitive Column Tampering**: Authenticated users could update arbitrary columns on service requests. | **Column Protection Trigger**: `protect_service_request_updates` trigger blocks customers and technicians from altering `customer_id`, `assigned_tech_id`, `otp_display`, `otp_attempts`, or status. |
| **Manager Privilege Escalation**: Managers could previously create Admin accounts. | **Granular Role Hierarchy**: Managers can only provision Technician accounts; provisioning Admins, Managers, and CRM executives is restricted strictly to verified Admins. |
| **Static Hardcoded GSTIN & Secrets**: Hardcoded tax credentials and JWT secrets committed in source. | **Dynamic Configuration & Vault**: `company_settings` table for tax rates and addresses; server-side secrets stored exclusively in Supabase Vault. |
| **Unrestricted File Uploads**: Multer stored files directly to disk without size/type restrictions. | **Private Storage Buckets & Strict Policies**: SVG excluded from customer signatures to eliminate XSS. Folder-level isolation for profile avatars and tax invoices. |

---

## 3. Row Level Security Policies Matrix

### Profiles & Customer Data
- Customers can only read and update their own profile and address.
- Customers cannot view another customer's contact details, assets, or billing records.
- Technicians can only view customer address and phone numbers for jobs actively assigned to them.
- Admins have full access; Managers have operational dashboard access; CRM manages customers, requests, and products.

### Attendance & Field Operations
- Technicians can only log check-in and check-out records for their own `technician_id`.
- Check-in records enforce `UNIQUE (technician_id, date)` and business logic prevents overwriting original check-in timestamps.
- Timezone is standardized to `Asia/Kolkata`.

### Invoicing & Billing
- Customers can only view and download invoices where `customer_id = public.current_customer_id()`.
- Invoices can only be created by authorized staff (Admin/CRM/Manager) via `generate-invoice` with financial validation.
- Invoices are strictly created as `UNPAID` and cannot be marked `PAID` without authorized payment recording.

---

## 4. Edge Functions Security
- All Edge Functions validate caller JWT using `userClient.auth.getUser()`.
- `create-staff` checks caller database profile and restricts Managers from creating Admins.
- `assign-technician` uses cryptographically secure random number generation (`crypto.getRandomValues`) for OTP.
- `verify-otp-complete` identifies the technician linked to the caller's `auth.uid()` and invokes atomic RPC `verify_otp_and_complete_job`.
- `send-notification` prevents notification spoofing by verifying caller role and target user existence.
- Service Role key (`SUPABASE_SERVICE_ROLE_KEY`) is never committed to Git and never bundled in the frontend application.

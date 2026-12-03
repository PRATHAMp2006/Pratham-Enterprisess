# Pratham Enterprises – Service Management System

> **Production-readiness notice:** This repository is a development snapshot and is **not yet approved for production use**. Follow [docs/REMAINING_WORK.md](docs/REMAINING_WORK.md) before deploying or importing real customer data. The historical migration/security report contains claims that still require verification against the current source and a live Supabase environment.

A production-ready full-stack service management and field operations platform for **Pratham Enterprises Mysore** (Water Purifier & Softener Sales & Service).

Powered by **React + TypeScript + Vite + Tailwind CSS** on the frontend, **Supabase** (PostgreSQL, Auth, Storage, Row Level Security, Edge Functions) on the backend, and hosted on **Vercel**.

---

## Architecture Overview

```
├── frontend/             # React 18 + TypeScript + Vite + Tailwind CSS Single Page Application
│   ├── src/
│   │   ├── layouts/      # Responsive DashboardLayout with live notification drawer
│   │   ├── pages/        # Admin, CRM, Manager, Technician & Customer dashboards & workflows
│   │   ├── services/     # Typed Supabase queries & mutations
│   │   ├── store/        # Zustand Auth Store with Supabase session restoration
│   │   └── lib/          # Supabase client configuration
├── supabase/             # Supabase database & serverless backend
│   ├── migrations/       # Version-controlled SQL migrations (19 tables, RLS, Storage)
│   ├── functions/        # Deno Edge Functions (create-staff, assign-tech, verify-otp, invoices)
│   ├── tests/            # Database constraint & RLS validation tests
│   └── seed.sql          # Development & testing seed data
├── backup/               # Cold backups of legacy SQLite database & JSON record export
└── docs/                 # Complete architectural, schema, security & migration documentation
```

---

## Key Modules & Features

- **Supabase Authentication**: Secure email & password auth with session persistence. Public signups are strictly restricted to `CUSTOMER` accounts; staff accounts are created via authenticated Admin controls.
- **Granular Row Level Security (RLS)**: Active across all 19 application tables. Customers only see their own equipment, service calls, and invoices. Technicians only access assigned jobs and their own attendance.
- **Field Technician Workflow**: Job acceptance, GPS-assisted shift attendance check-in/out, before-and-after photo uploads, digital signature pad, and secure 4-digit customer OTP verification.
- **Installed Equipment & AMC Registry**: Serial number tracking, dynamic warranty calculations, AMC contract renewals, and scheduled periodic maintenance visits.
- **GST Invoicing**: Automatic 18% GST (9% CGST + 9% SGST) tax calculation, discount tracking, and printable tax receipts formatted with company GSTIN.
- **In-App Notifications**: Real-time alert notifications for job assignments, status changes, and new invoices.

---

## Quick Start

### 1. Environment Setup
Create `frontend/.env`:
```ini
VITE_SUPABASE_URL=https://<your-project-id>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-anon-key>
```

### 2. Run Database Migrations
Apply migrations from `supabase/migrations/` and optional seed from `supabase/seed.sql` in your Supabase SQL Editor or via CLI:
```bash
npx supabase db push
```

### 3. Start Frontend Development Server
```bash
npm install
npm run dev
```

### 4. Build for Production
```bash
npm run build
```

---

## Documentation Links

- [Database Schema & ERD](docs/DATABASE_SCHEMA.md)
- [Developer Setup Guide](docs/SETUP_GUIDE.md)
- [Vercel & Supabase Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Security & RLS Audit](docs/SECURITY.md)
- [Database Migration & Verification Report](docs/MIGRATION_REPORT.md)


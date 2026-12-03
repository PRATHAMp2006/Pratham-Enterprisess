# Pratham Enterprises – Developer & Local Setup Guide

This guide walks through configuring and running the **Pratham Enterprises Service Management System** on local machines and connecting to Supabase.

---

## 1. Prerequisites
- Node.js (v18.x or v20.x or higher)
- npm or pnpm
- Docker Desktop (if using local Supabase CLI emulator) or a free Supabase cloud project
- Supabase CLI (`npx supabase` or `npm install -g supabase`)

---

## 2. Environment Configuration

1. In the `frontend` folder, create a `.env` file based on `.env.example`:
```bash
cp frontend/.env.example frontend/.env
```

2. Populate the required keys from your Supabase Dashboard:
```ini
VITE_SUPABASE_URL=https://<your-project-id>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-anon-publishable-key>
```

---

## 3. Database Initialization (Supabase Cloud or Local)

### Option A: Using Supabase Cloud Project (Recommended)
1. Navigate to the **SQL Editor** in your Supabase Dashboard.
2. Execute the migrations in order:
   - `supabase/migrations/20261107000001_initial_schema.sql`
   - `supabase/migrations/20261107000002_rls_policies.sql`
   - `supabase/migrations/20261107000003_storage_buckets.sql`
3. Run the development seed file to load initial products, services, demo accounts, and sample data:
   - `supabase/seed.sql`

### Option B: Using Supabase Local CLI
```bash
# Start local Supabase containers (PostgreSQL, Studio, Auth, Storage, Edge Runtime)
npx supabase start

# Apply all migrations and seed data automatically
npx supabase db reset
```
Local Studio dashboard will be accessible at `http://localhost:54323`.

---

## 4. Deploying Edge Functions (Optional for Cloud)
```bash
npx supabase functions deploy create-staff
npx supabase functions deploy assign-technician
npx supabase functions deploy verify-otp-complete
npx supabase functions deploy generate-invoice
npx supabase functions deploy send-notification
```

---

## 5. Starting the Frontend
```bash
# Install frontend dependencies (if not already installed)
npm install

# Start the Vite local development server
npm run dev
```
The application will launch at `http://localhost:5173`.

---

## 6. Default Demo Credentials

| Role | Email | Password | Access Level |
|---|---|---|---|
| **Admin** | `admin@pratham.com` | `admin123` | Full system control, user management, financials |
| **CRM** | `crm@pratham.com` | `crm123` | Customer management, dispatch, quotes |
| **Manager** | `manager@pratham.com` | `manager123` | Operational tracking, attendance, reports |
| **Technician** | `tech1@pratham.com` | `tech123` | Task execution, attendance check-in, OTP verification |
| **Customer** | `customer@pratham.com` | `customer123` | Asset dashboard, raise service calls, view receipts |


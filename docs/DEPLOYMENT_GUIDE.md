# Pratham Enterprises – Production Deployment Guide (Vercel & Supabase)

## Target Architecture

```
[ Customer / Staff Browsers & Mobile ]
                 │
                 ├── (Static SPA Hosting & CDN) ──────> [ Vercel ]
                 │                                         │ (Vite React Build)
                 │                                         │
                 └── (API, Auth, RLS, Storage) ────────> [ Supabase Cloud ]
                                                           ├── Supabase PostgreSQL
                                                           ├── Supabase Auth (JWT)
                                                           ├── Supabase Row Level Security
                                                           ├── Supabase Storage Buckets
                                                           └── Supabase Edge Functions (Deno)
```

---

## 1. Supabase Backend Setup

1. **Create Project**: Go to [supabase.com](https://supabase.com) and create a new project named `pratham-enterprises`.
2. **Apply Migrations**:
   - Link project via CLI: `npx supabase link --project-ref <your-project-ref>`
   - Push migrations: `npx supabase db push`
3. **Storage Buckets**: Verified automatically created by `20261107000003_storage_buckets.sql`.
4. **Deploy Edge Functions**:
   ```bash
   npx supabase functions deploy create-staff
   npx supabase functions deploy assign-technician
   npx supabase functions deploy verify-otp-complete
   npx supabase functions deploy generate-invoice
   npx supabase functions deploy send-notification
   ```
5. **Set Secrets in Supabase Vault**:
   ```bash
   npx supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service-role-secret>
   ```

---

## 2. Vercel Frontend Deployment

### Step 1: Connect Git Repository
1. Log in to [Vercel](https://vercel.com).
2. Click **Add New Project** and select your GitHub repository: `pratham-enterprises`.

### Step 2: Configure Project Settings in Vercel
- **Framework Preset**: `Vite`
- **Root Directory**: `./` (Root directory, as `vercel.json` coordinates build)
- **Build Command**: `cd frontend && npm run build`
- **Output Directory**: `frontend/dist`
- **Install Command**: `npm install`

### Step 3: Configure Production Environment Variables
In the Vercel Project Dashboard (**Settings -> Environment Variables**), add:

| Key | Value | Target |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Production, Preview, Development |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `<your-supabase-anon-key>` | Production, Preview, Development |

> **SECURITY NOTE**: Never add `SUPABASE_SERVICE_ROLE_KEY` to Vercel environment variables. The service role key is strictly server-side and must only reside in Supabase Edge Functions.

### Step 4: Deploy & Verify
1. Click **Deploy**. Vercel will install dependencies, compile TypeScript, run Vite bundle, and deploy to their global Edge CDN.
2. Verify Single Page Application rewrites:
   - Navigate directly to `/admin`, `/technician/tasks`, `/customer/billing`.
   - Refreshing any route must serve `/index.html` seamlessly without 404s.


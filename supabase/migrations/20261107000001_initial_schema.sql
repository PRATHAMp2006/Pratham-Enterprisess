-- Migration: 20261107000001_initial_schema.sql
-- Description: Core Schema for Pratham Enterprises Service Management System

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Custom Types / Enums
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('ADMIN', 'CRM', 'MANAGER', 'TECHNICIAN', 'CUSTOMER');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE request_status AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE asset_status AS ENUM ('ACTIVE', 'INACTIVE', 'UNDER_MAINTENANCE', 'DECOMMISSIONED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE amc_status AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING_RENEWAL', 'RENEWED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE invoice_status AS ENUM ('UNPAID', 'PAID', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE tech_availability AS ENUM ('AVAILABLE', 'ON_JOB', 'ON_LEAVE', 'OFF_DUTY');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 1. Profiles Table (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT UNIQUE,
    role user_role NOT NULL DEFAULT 'CUSTOMER',
    is_active BOOLEAN NOT NULL DEFAULT true,
    avatar_url TEXT,
    aadhar_number TEXT,
    blood_group TEXT,
    home_address TEXT,
    permanent_address TEXT,
    personal_email TEXT,
    personal_phone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Staff Details (Additional metadata for Admin / CRM / Manager / Tech)
CREATE TABLE IF NOT EXISTS public.staff_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    employee_code TEXT UNIQUE NOT NULL,
    department TEXT NOT NULL DEFAULT 'Operations',
    designation TEXT NOT NULL,
    joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
    emergency_contact_name TEXT,
    emergency_contact_phone TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Customer Profiles
CREATE TABLE IF NOT EXISTS public.customer_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    customer_id TEXT UNIQUE NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Mysore',
    pincode TEXT DEFAULT '570001',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Technician Profiles
CREATE TABLE IF NOT EXISTS public.technician_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    technician_id TEXT UNIQUE NOT NULL,
    photo_url TEXT,
    availability_status tech_availability NOT NULL DEFAULT 'AVAILABLE',
    skills TEXT[] DEFAULT ARRAY['RO Repair', 'Water Softener', 'Installation']::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Products & Inventory Catalog
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL DEFAULT 'PRODUCT', -- 'PRODUCT' or 'SERVICE'
    name TEXT NOT NULL,
    description TEXT,
    price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Service Catalog
CREATE TABLE IF NOT EXISTS public.service_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Water Purifier',
    description TEXT,
    base_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (base_price >= 0),
    estimated_hours NUMERIC(4, 1) DEFAULT 1.0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Installed Assets
CREATE TABLE IF NOT EXISTS public.installed_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id TEXT NOT NULL REFERENCES public.customer_profiles(customer_id) ON DELETE RESTRICT,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    model_name TEXT NOT NULL,
    serial_number TEXT UNIQUE,
    installation_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    warranty_start_date TIMESTAMPTZ,
    warranty_end_date TIMESTAMPTZ,
    installation_address TEXT NOT NULL,
    installation_notes TEXT,
    status asset_status NOT NULL DEFAULT 'ACTIVE',
    installed_by_tech_id TEXT REFERENCES public.technician_profiles(technician_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. AMC Contracts
CREATE TABLE IF NOT EXISTS public.amc_contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_number TEXT UNIQUE NOT NULL,
    customer_id TEXT NOT NULL REFERENCES public.customer_profiles(customer_id) ON DELETE RESTRICT,
    installed_asset_id UUID NOT NULL REFERENCES public.installed_assets(id) ON DELETE CASCADE,
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ NOT NULL,
    contract_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (contract_amount >= 0),
    included_visits INT NOT NULL DEFAULT 4 CHECK (included_visits >= 0),
    completed_visits INT NOT NULL DEFAULT 0 CHECK (completed_visits >= 0),
    status amc_status NOT NULL DEFAULT 'ACTIVE',
    renewal_status TEXT NOT NULL DEFAULT 'NONE', -- 'NONE', 'PENDING', 'RENEWED', 'LAPSED'
    renewal_notes TEXT,
    previous_contract_id UUID REFERENCES public.amc_contracts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Service Schedules (Periodic / Preventive Maintenance)
CREATE TABLE IF NOT EXISTS public.service_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    installed_asset_id UUID NOT NULL REFERENCES public.installed_assets(id) ON DELETE CASCADE,
    amc_contract_id UUID REFERENCES public.amc_contracts(id) ON DELETE SET NULL,
    customer_id TEXT NOT NULL REFERENCES public.customer_profiles(customer_id) ON DELETE RESTRICT,
    assigned_tech_id TEXT REFERENCES public.technician_profiles(technician_id) ON DELETE SET NULL,
    due_date TIMESTAMPTZ NOT NULL,
    scheduled_start_time TIMESTAMPTZ,
    scheduled_end_time TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'SCHEDULED', -- 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'OVERDUE'
    service_type TEXT NOT NULL DEFAULT 'PERIODIC_MAINTENANCE',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Service Requests
CREATE TABLE IF NOT EXISTS public.service_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id TEXT NOT NULL REFERENCES public.customer_profiles(customer_id) ON DELETE RESTRICT,
    description TEXT NOT NULL,
    status request_status NOT NULL DEFAULT 'PENDING',
    assigned_tech_id TEXT REFERENCES public.technician_profiles(technician_id) ON DELETE SET NULL,
    scheduled_date TIMESTAMPTZ,
    notes TEXT,
    otp_code_hash TEXT, -- Stored hash of OTP (e.g. SHA-256 or bcrypt)
    otp_display TEXT, -- Encrypted/protected for dispatch
    otp_expires_at TIMESTAMPTZ,
    otp_attempts INT NOT NULL DEFAULT 0,
    installed_asset_id UUID REFERENCES public.installed_assets(id) ON DELETE SET NULL,
    service_schedule_id UUID REFERENCES public.service_schedules(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Technician Assignments Log (Audit trail)
CREATE TABLE IF NOT EXISTS public.technician_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES public.service_requests(id) ON DELETE CASCADE,
    technician_id TEXT NOT NULL REFERENCES public.technician_profiles(technician_id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'ASSIGNED', -- 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'COMPLETED'
    rejection_reason TEXT,
    notes TEXT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    responded_at TIMESTAMPTZ
);

-- 12. Service Reports
CREATE TABLE IF NOT EXISTS public.service_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID UNIQUE NOT NULL REFERENCES public.service_requests(id) ON DELETE CASCADE,
    before_image_url TEXT,
    after_image_url TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'COMPLETED',
    next_service_date TIMESTAMPTZ,
    rating INT CHECK (rating BETWEEN 1 AND 5),
    feedback TEXT,
    parts_replaced TEXT,
    part_number TEXT,
    customer_signature TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Invoices
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT UNIQUE NOT NULL,
    customer_id TEXT NOT NULL REFERENCES public.customer_profiles(customer_id) ON DELETE RESTRICT,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
    discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (discount >= 0),
    gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (gst_rate >= 0),
    gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (gst_amount >= 0),
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
    status invoice_status NOT NULL DEFAULT 'UNPAID',
    pdf_url TEXT,
    amc_contract_id UUID REFERENCES public.amc_contracts(id) ON DELETE SET NULL,
    service_request_id UUID REFERENCES public.service_requests(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. Invoice Items
CREATE TABLE IF NOT EXISTS public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (unit_price >= 0),
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
    item_type TEXT NOT NULL DEFAULT 'SERVICE', -- 'PRODUCT', 'SERVICE', 'AMC', 'PART'
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. Payment Records
CREATE TABLE IF NOT EXISTS public.payment_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    payment_mode TEXT NOT NULL DEFAULT 'UPI', -- 'CASH', 'UPI', 'CARD', 'NETBANKING', 'CHEQUE'
    transaction_ref TEXT,
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. Attendances
CREATE TABLE IF NOT EXISTS public.attendances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id TEXT NOT NULL REFERENCES public.technician_profiles(technician_id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    check_in TIMESTAMPTZ DEFAULT now(),
    check_out TIMESTAMPTZ,
    location TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_tech_date UNIQUE (technician_id, date)
);

-- 17. Technician Availability Logs
CREATE TABLE IF NOT EXISTS public.technician_availability_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id TEXT NOT NULL REFERENCES public.technician_profiles(technician_id) ON DELETE CASCADE,
    status tech_availability NOT NULL,
    reason TEXT,
    start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_time TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 18. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'GENERAL', -- 'SERVICE_REMINDER', 'AMC_EXPIRY', 'JOB_ASSIGNMENT', 'STATUS_UPDATE', 'INVOICE'
    link TEXT,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 19. Company Settings
CREATE TABLE IF NOT EXISTS public.company_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name TEXT NOT NULL DEFAULT 'Pratham Enterprises',
    tagline TEXT DEFAULT 'Water Purifier & Softener Sales & Service',
    gstin TEXT NOT NULL DEFAULT '29ABCDE1234F1Z5',
    email TEXT NOT NULL DEFAULT 'contact@prathamenterprises.in',
    phone TEXT NOT NULL DEFAULT '+91 9876543210',
    address TEXT NOT NULL DEFAULT 'Mysore City, Karnataka, India',
    pincode TEXT NOT NULL DEFAULT '570001',
    default_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create Indexes for High Performance
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_cust_id ON public.customer_profiles(customer_id);
CREATE INDEX IF NOT EXISTS idx_technician_profiles_tech_id ON public.technician_profiles(technician_id);
CREATE INDEX IF NOT EXISTS idx_installed_assets_cust_id ON public.installed_assets(customer_id);
CREATE INDEX IF NOT EXISTS idx_installed_assets_status ON public.installed_assets(status);
CREATE INDEX IF NOT EXISTS idx_installed_assets_serial ON public.installed_assets(serial_number);
CREATE INDEX IF NOT EXISTS idx_amc_contracts_cust_id ON public.amc_contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_amc_contracts_asset_id ON public.amc_contracts(installed_asset_id);
CREATE INDEX IF NOT EXISTS idx_amc_contracts_status ON public.amc_contracts(status);
CREATE INDEX IF NOT EXISTS idx_service_schedules_asset_id ON public.service_schedules(installed_asset_id);
CREATE INDEX IF NOT EXISTS idx_service_schedules_tech_id ON public.service_schedules(assigned_tech_id);
CREATE INDEX IF NOT EXISTS idx_service_schedules_due_date ON public.service_schedules(due_date);
CREATE INDEX IF NOT EXISTS idx_service_requests_cust_id ON public.service_requests(customer_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_tech_id ON public.service_requests(assigned_tech_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_status ON public.service_requests(status);
CREATE INDEX IF NOT EXISTS idx_service_reports_req_id ON public.service_reports(request_id);
CREATE INDEX IF NOT EXISTS idx_invoices_cust_id ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices(status);
CREATE INDEX IF NOT EXISTS idx_attendances_tech_id ON public.attendances(technician_id);
CREATE INDEX IF NOT EXISTS idx_attendances_date ON public.attendances(date);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON public.notifications(is_read);


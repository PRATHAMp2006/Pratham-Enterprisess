-- Migration: 20261107000002_rls_policies.sql
-- Description: Hardened Row Level Security, Secure Functions, and Role Protection Triggers

-- 1. Helper Functions to evaluate security context safely (SECURITY DEFINER with empty search_path)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'ADMIN' AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('ADMIN', 'MANAGER') AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.is_crm_or_staff()
RETURNS boolean AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('ADMIN', 'CRM', 'MANAGER') AND is_active = true
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS text AS $$
    SELECT customer_id FROM public.customer_profiles WHERE user_id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.current_technician_id()
RETURNS text AS $$
    SELECT technician_id FROM public.technician_profiles WHERE user_id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

-- 2. Trigger: Automatically create Profile and Customer Record on Auth Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
    assigned_role public.user_role := 'CUSTOMER';
    full_name text;
    phone_num text;
    new_cust_id text;
    is_migrating boolean := false;
BEGIN
    full_name := COALESCE(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1));
    phone_num := new.raw_user_meta_data->>'phone';
    is_migrating := COALESCE((new.raw_user_meta_data->>'is_migration')::boolean, false);

    -- Security: Only allow non-CUSTOMER role if created by an authorized service role
    IF (auth.jwt() ->> 'role' = 'service_role') AND (new.raw_user_meta_data->>'role' IS NOT NULL) THEN
        assigned_role := (new.raw_user_meta_data->>'role')::public.user_role;
    END IF;

    -- Insert into public.profiles
    INSERT INTO public.profiles (id, email, name, phone, role, is_active)
    VALUES (new.id, new.email, full_name, phone_num, assigned_role, true)
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        name = COALESCE(EXCLUDED.name, profiles.name),
        role = CASE WHEN auth.jwt() ->> 'role' = 'service_role' THEN EXCLUDED.role ELSE profiles.role END;

    -- If CUSTOMER and NOT migrating from legacy database, create customer_profiles automatically
    IF assigned_role = 'CUSTOMER' AND NOT is_migrating THEN
        new_cust_id := COALESCE(new.raw_user_meta_data->>'customer_id', 'CUST-' || UPPER(SUBSTRING(gen_random_uuid()::text, 1, 8)));
        INSERT INTO public.customer_profiles (user_id, customer_id, address)
        VALUES (new.id, new_cust_id, COALESCE(new.raw_user_meta_data->>'address', 'Mysore'))
        ON CONFLICT (user_id) DO UPDATE
        SET customer_id = EXCLUDED.customer_id,
            address = EXCLUDED.address;
    END IF;

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Trigger: Prevent Self Role Elevation (Only ADMIN or service_role can alter user roles)
CREATE OR REPLACE FUNCTION public.prevent_self_role_escalation()
RETURNS trigger AS $$
BEGIN
    IF (NEW.role IS DISTINCT FROM OLD.role) THEN
        IF NOT public.is_admin() AND (auth.jwt() ->> 'role' != 'service_role') THEN
            RAISE EXCEPTION 'Unauthorized: Only an Administrator or system service can modify user roles.';
        END IF;
    END IF;
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

DROP TRIGGER IF EXISTS tr_prevent_role_escalation ON public.profiles;
CREATE TRIGGER tr_prevent_role_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.prevent_self_role_escalation();

-- 4. Trigger: Protect Sensitive Service Request Columns from Arbitrary Client Updates
CREATE OR REPLACE FUNCTION public.protect_service_request_updates()
RETURNS trigger AS $$
DECLARE
    caller_role public.user_role;
BEGIN
    -- System service_role can update all
    IF (auth.jwt() ->> 'role' = 'service_role') THEN
        NEW.updated_at = now();
        RETURN NEW;
    END IF;

    caller_role := public.current_user_role();

    -- Staff (ADMIN / CRM / MANAGER)
    IF caller_role IN ('ADMIN', 'CRM', 'MANAGER') THEN
        -- Protect OTP modification even for staff via ordinary UPDATE (must use assign-technician)
        IF (NEW.otp_code_hash IS DISTINCT FROM OLD.otp_code_hash) OR
           (NEW.otp_display IS DISTINCT FROM OLD.otp_display) THEN
            RAISE EXCEPTION 'Unauthorized: OTP fields cannot be modified directly via table updates.';
        END IF;
        NEW.updated_at = now();
        RETURN NEW;
    END IF;

    -- Technician Guard
    IF caller_role = 'TECHNICIAN' THEN
        IF (NEW.customer_id IS DISTINCT FROM OLD.customer_id) OR
           (NEW.assigned_tech_id IS DISTINCT FROM OLD.assigned_tech_id) OR
           (NEW.otp_code_hash IS DISTINCT FROM OLD.otp_code_hash) OR
           (NEW.otp_display IS DISTINCT FROM OLD.otp_display) OR
           (NEW.otp_expires_at IS DISTINCT FROM OLD.otp_expires_at) OR
           (NEW.otp_attempts IS DISTINCT FROM OLD.otp_attempts) THEN
            RAISE EXCEPTION 'Unauthorized: Technicians cannot modify customer, assignment, or OTP attributes directly.';
        END IF;
        -- Technician can only move from PENDING to IN_PROGRESS
        IF (NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED') THEN
            RAISE EXCEPTION 'Unauthorized: Job completion requires OTP verification via the secure service endpoint.';
        END IF;
        IF (OLD.status = 'PENDING' AND NEW.status != 'IN_PROGRESS' AND NEW.status != 'PENDING') THEN
            RAISE EXCEPTION 'Unauthorized: Technicians can only start assigned pending jobs.';
        END IF;
        NEW.updated_at = now();
        RETURN NEW;
    END IF;

    -- Customer Guard
    IF caller_role = 'CUSTOMER' THEN
        IF (NEW.assigned_tech_id IS DISTINCT FROM OLD.assigned_tech_id) OR
           (NEW.otp_code_hash IS DISTINCT FROM OLD.otp_code_hash) OR
           (NEW.otp_display IS DISTINCT FROM OLD.otp_display) OR
           (NEW.otp_expires_at IS DISTINCT FROM OLD.otp_expires_at) OR
           (NEW.otp_attempts IS DISTINCT FROM OLD.otp_attempts) THEN
            RAISE EXCEPTION 'Unauthorized: Customers cannot modify assignment or OTP attributes.';
        END IF;
        IF (NEW.status IS DISTINCT FROM OLD.status) AND NOT (OLD.status = 'PENDING' AND NEW.status = 'CANCELLED') THEN
            RAISE EXCEPTION 'Unauthorized: Customers may only cancel their own pending requests.';
        END IF;
        NEW.updated_at = now();
        RETURN NEW;
    END IF;

    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

DROP TRIGGER IF EXISTS tr_protect_service_request_updates ON public.service_requests;
CREATE TRIGGER tr_protect_service_request_updates
    BEFORE UPDATE ON public.service_requests
    FOR EACH ROW EXECUTE FUNCTION public.protect_service_request_updates();

-- 5. Trigger: Prevent Direct Client Update to Invoice PAID status
CREATE OR REPLACE FUNCTION public.protect_invoice_updates()
RETURNS trigger AS $$
BEGIN
    IF (auth.jwt() ->> 'role' = 'service_role') THEN
        NEW.updated_at = now();
        RETURN NEW;
    END IF;

    -- Only allow transition to PAID if triggered by trusted payment recording routine
    IF (NEW.status = 'PAID' AND OLD.status != 'PAID') THEN
        IF current_setting('pe.payment_verified', true) IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Unauthorized: Invoices cannot be marked PAID directly. Use the verified payment recording operation.';
        END IF;
    END IF;

    -- Prevent non-admin/crm changing totals after creation
    IF (NEW.total_amount IS DISTINCT FROM OLD.total_amount OR NEW.subtotal IS DISTINCT FROM OLD.subtotal) THEN
        IF NOT public.is_admin_or_manager() THEN
            RAISE EXCEPTION 'Unauthorized: Only authorized staff can alter invoice amounts.';
        END IF;
    END IF;

    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

DROP TRIGGER IF EXISTS tr_protect_invoice_updates ON public.invoices;
CREATE TRIGGER tr_protect_invoice_updates
    BEFORE UPDATE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.protect_invoice_updates();

-- 6. Atomic RPC: Secure OTP Verification & Service Completion with Row-Level Lock
CREATE OR REPLACE FUNCTION public.verify_otp_and_complete_job(
    p_request_id UUID,
    p_otp TEXT,
    p_notes TEXT DEFAULT NULL,
    p_before_image_url TEXT DEFAULT NULL,
    p_after_image_url TEXT DEFAULT NULL,
    p_parts_replaced TEXT DEFAULT NULL,
    p_part_number TEXT DEFAULT NULL,
    p_customer_signature TEXT DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
    v_req record;
    v_report_id UUID;
    v_cust_user_id UUID;
    v_caller_tech_id text;
    v_is_staff boolean;
    v_submitted_hash text;
BEGIN
    -- 1. Lock the service request row for update
    SELECT * INTO v_req
    FROM public.service_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Service request not found.',
            'status_code', 404
        );
    END IF;

    -- 2. Verify Caller Authorization (must be the assigned technician or staff)
    v_caller_tech_id := public.current_technician_id();
    v_is_staff := public.is_admin_or_manager();

    IF NOT v_is_staff AND (v_caller_tech_id IS NULL OR v_req.assigned_tech_id IS DISTINCT FROM v_caller_tech_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized: Only the assigned technician or authorized staff can complete this job.',
            'status_code', 403
        );
    END IF;

    -- 3. Check Status
    IF v_req.status = 'COMPLETED' THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'This service request is already completed.',
            'status_code', 400
        );
    END IF;

    IF v_req.status = 'CANCELLED' THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Cannot complete a cancelled service request.',
            'status_code', 400
        );
    END IF;

    -- 4. Check Attempt Limit
    IF v_req.otp_attempts >= 5 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Maximum OTP verification attempts (5) exceeded. Please contact support.',
            'status_code', 429
        );
    END IF;

    -- 5. Check Expiry
    IF v_req.otp_expires_at IS NOT NULL AND now() > v_req.otp_expires_at THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Verification OTP has expired. Please request a new OTP from administration.',
            'status_code', 400
        );
    END IF;

    -- 6. Verify OTP using SHA-256 hash
    v_submitted_hash := encode(digest(p_request_id::text || ':' || TRIM(p_otp) || ':PrathamSecureSalt2026', 'sha256'), 'hex');

    IF v_req.otp_code_hash IS NULL OR v_req.otp_code_hash != v_submitted_hash THEN
        -- Persist the incremented attempt count
        UPDATE public.service_requests
        SET otp_attempts = otp_attempts + 1,
            updated_at = now()
        WHERE id = p_request_id;

        RETURN jsonb_build_object(
            'success', false,
            'error', format('Invalid OTP provided. %s attempt(s) remaining.', 5 - (v_req.otp_attempts + 1)),
            'attempts', v_req.otp_attempts + 1,
            'status_code', 400
        );
    END IF;

    -- 7. Mark Request COMPLETED and invalidate OTP to prevent reuse
    UPDATE public.service_requests
    SET status = 'COMPLETED',
        otp_code_hash = NULL,
        otp_display = NULL,
        notes = COALESCE(p_notes, notes),
        updated_at = now()
    WHERE id = p_request_id;

    -- 8. Upsert Service Report
    INSERT INTO public.service_reports (
        request_id, status, notes, before_image_url, after_image_url,
        parts_replaced, part_number, customer_signature, updated_at
    )
    VALUES (
        p_request_id, 'COMPLETED', COALESCE(p_notes, 'Service verified and completed successfully'),
        p_before_image_url, p_after_image_url, p_parts_replaced, p_part_number,
        p_customer_signature, now()
    )
    ON CONFLICT (request_id) DO UPDATE SET
        status = 'COMPLETED',
        notes = EXCLUDED.notes,
        before_image_url = COALESCE(EXCLUDED.before_image_url, service_reports.before_image_url),
        after_image_url = COALESCE(EXCLUDED.after_image_url, service_reports.after_image_url),
        parts_replaced = COALESCE(EXCLUDED.parts_replaced, service_reports.parts_replaced),
        part_number = COALESCE(EXCLUDED.part_number, service_reports.part_number),
        customer_signature = COALESCE(EXCLUDED.customer_signature, service_reports.customer_signature),
        updated_at = now()
    RETURNING id INTO v_report_id;

    -- 9. Update Technician Assignment and Availability
    IF v_req.assigned_tech_id IS NOT NULL THEN
        UPDATE public.technician_assignments
        SET status = 'COMPLETED', responded_at = now()
        WHERE request_id = p_request_id AND technician_id = v_req.assigned_tech_id;

        UPDATE public.technician_profiles
        SET availability_status = 'AVAILABLE', updated_at = now()
        WHERE technician_id = v_req.assigned_tech_id;
    END IF;

    -- 10. If associated with service schedule, mark schedule completed
    IF v_req.service_schedule_id IS NOT NULL THEN
        UPDATE public.service_schedules
        SET status = 'COMPLETED', updated_at = now()
        WHERE id = v_req.service_schedule_id;
    END IF;

    -- 11. Send notification to Customer
    SELECT user_id INTO v_cust_user_id
    FROM public.customer_profiles
    WHERE customer_id = v_req.customer_id;

    IF v_cust_user_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (
            v_cust_user_id,
            'Service Completed',
            'Your service request has been verified and marked complete. Please rate your experience.',
            'STATUS_UPDATE',
            '/customer/requests'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Job verified and completed successfully',
        'report_id', v_report_id,
        'status_code', 200
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- 7. Atomic RPC: Record Invoice Payment
CREATE OR REPLACE FUNCTION public.record_invoice_payment(
    p_invoice_id UUID,
    p_amount NUMERIC,
    p_payment_mode TEXT DEFAULT 'UPI',
    p_transaction_ref TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
    v_inv record;
    v_payment_id UUID;
    v_cust_user_id UUID;
    v_ref text;
BEGIN
    -- Only Staff or service_role can record payments
    IF NOT public.is_crm_or_staff() AND (auth.jwt() ->> 'role' != 'service_role') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Only staff can record payments.', 'status_code', 403);
    END IF;

    SELECT * INTO v_inv
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invoice not found.', 'status_code', 404);
    END IF;

    IF v_inv.status = 'PAID' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invoice is already marked PAID.', 'status_code', 400);
    END IF;

    IF p_amount <= 0 OR p_amount != v_inv.total_amount THEN
        RETURN jsonb_build_object('success', false, 'error', format('Payment amount must equal total invoice amount (₹%s).', v_inv.total_amount), 'status_code', 400);
    END IF;

    v_ref := COALESCE(p_transaction_ref, 'OFFLINE-' || UPPER(SUBSTRING(gen_random_uuid()::text, 1, 8)));

    -- Insert payment record
    INSERT INTO public.payment_records (
        invoice_id, amount, payment_mode, transaction_ref, recorded_by, notes
    )
    VALUES (
        p_invoice_id, p_amount, p_payment_mode, v_ref, auth.uid(), p_notes
    )
    RETURNING id INTO v_payment_id;

    -- Mark invoice PAID with bypass variable for trigger
    PERFORM set_config('pe.payment_verified', 'true', true);

    UPDATE public.invoices
    SET status = 'PAID', updated_at = now()
    WHERE id = p_invoice_id;

    PERFORM set_config('pe.payment_verified', 'false', true);

    -- Notify Customer
    SELECT user_id INTO v_cust_user_id
    FROM public.customer_profiles
    WHERE customer_id = v_inv.customer_id;

    IF v_cust_user_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (
            v_cust_user_id,
            'Payment Received',
            format('Payment of ₹%s for invoice %s has been verified. Thank you!', p_amount, v_inv.invoice_number),
            'INVOICE',
            '/customer/billing'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Payment recorded successfully',
        'payment_id', v_payment_id,
        'status_code', 200
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- 8. Atomic RPCs: Technician Attendance (Asia/Kolkata timezone enforced)
CREATE OR REPLACE FUNCTION public.record_technician_check_in(
    p_location TEXT DEFAULT 'Mysore Service Region'
)
RETURNS jsonb AS $$
DECLARE
    v_tech_id text;
    v_today date;
    v_att record;
BEGIN
    v_tech_id := public.current_technician_id();
    IF v_tech_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Caller is not a registered technician.', 'status_code', 403);
    END IF;

    v_today := (now() AT TIME ZONE 'Asia/Kolkata')::date;

    SELECT * INTO v_att
    FROM public.attendances
    WHERE technician_id = v_tech_id AND date = v_today;

    IF FOUND AND v_att.check_in IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Technician is already checked in for today.', 'status_code', 400);
    END IF;

    INSERT INTO public.attendances (technician_id, date, check_in, location)
    VALUES (v_tech_id, v_today, now(), p_location)
    ON CONFLICT (technician_id, date) DO UPDATE
    SET check_in = COALESCE(attendances.check_in, now()),
        location = EXCLUDED.location,
        updated_at = now()
    RETURNING * INTO v_att;

    -- Set technician availability
    UPDATE public.technician_profiles
    SET availability_status = 'AVAILABLE', updated_at = now()
    WHERE technician_id = v_tech_id;

    INSERT INTO public.technician_availability_logs (technician_id, status, reason)
    VALUES (v_tech_id, 'AVAILABLE', 'Daily check-in completed');

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Checked in successfully',
        'data', row_to_json(v_att),
        'status_code', 200
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.record_technician_check_out(
    p_notes TEXT DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
    v_tech_id text;
    v_today date;
    v_att record;
BEGIN
    v_tech_id := public.current_technician_id();
    IF v_tech_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Caller is not a registered technician.', 'status_code', 403);
    END IF;

    v_today := (now() AT TIME ZONE 'Asia/Kolkata')::date;

    SELECT * INTO v_att
    FROM public.attendances
    WHERE technician_id = v_tech_id AND date = v_today;

    IF NOT FOUND OR v_att.check_in IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot check out before checking in for today.', 'status_code', 400);
    END IF;

    IF v_att.check_out IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Technician is already checked out for today.', 'status_code', 400);
    END IF;

    UPDATE public.attendances
    SET check_out = now(),
        notes = COALESCE(p_notes, notes),
        updated_at = now()
    WHERE id = v_att.id
    RETURNING * INTO v_att;

    UPDATE public.technician_profiles
    SET availability_status = 'OFF_DUTY', updated_at = now()
    WHERE technician_id = v_tech_id;

    INSERT INTO public.technician_availability_logs (technician_id, status, reason)
    VALUES (v_tech_id, 'OFF_DUTY', 'Daily check-out completed');

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Checked out successfully',
        'data', row_to_json(v_att),
        'status_code', 200
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- 9. Staff Account Deactivation / Reactivation RPC
CREATE OR REPLACE FUNCTION public.set_staff_active_status(
    p_user_id UUID,
    p_is_active BOOLEAN
)
RETURNS jsonb AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Only an Administrator can modify account active status.', 'status_code', 403);
    END IF;

    IF p_user_id = auth.uid() AND NOT p_is_active THEN
        RETURN jsonb_build_object('success', false, 'error', 'Administrators cannot deactivate their own account.', 'status_code', 400);
    END IF;

    UPDATE public.profiles
    SET is_active = p_is_active, updated_at = now()
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff profile not found.', 'status_code', 404);
    END IF;

    -- If deactivating technician, set availability to OFF_DUTY
    IF NOT p_is_active THEN
        UPDATE public.technician_profiles
        SET availability_status = 'OFF_DUTY', updated_at = now()
        WHERE user_id = p_user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'message', format('User account %s successfully.', CASE WHEN p_is_active THEN 'reactivated' ELSE 'deactivated' END),
        'status_code', 200
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- 10. Column Security: Protect OTP representation on service_requests
-- Ordinary authenticated queries cannot SELECT otp_code_hash or otp_display
REVOKE ALL ON public.service_requests FROM anon, authenticated;
GRANT SELECT (
    id, customer_id, description, status, assigned_tech_id, scheduled_date,
    notes, otp_expires_at, otp_attempts, installed_asset_id, service_schedule_id,
    created_at, updated_at
) ON public.service_requests TO authenticated;

GRANT SELECT (
    id, customer_id, description, status, assigned_tech_id, scheduled_date,
    notes, otp_expires_at, otp_attempts, installed_asset_id, service_schedule_id,
    created_at, updated_at
) ON public.service_requests TO anon;

GRANT INSERT (
    customer_id, description, scheduled_date, installed_asset_id, notes, status
) ON public.service_requests TO authenticated;

GRANT UPDATE (
    status, notes, scheduled_date
) ON public.service_requests TO authenticated;

GRANT DELETE ON public.service_requests TO authenticated;

-- Full access for service_role
GRANT ALL ON public.service_requests TO service_role;

-- 11. Enable RLS on ALL Application Tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amc_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_availability_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

-- 12. Row Level Security Policies

-- PROFILES
DROP POLICY IF EXISTS "Profiles: Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles: Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles: Only Admin can delete" ON public.profiles;

CREATE POLICY "Profiles: Users can read own profile"
    ON public.profiles FOR SELECT
    USING (
        auth.uid() = id 
        OR public.is_crm_or_staff()
        OR EXISTS (
            -- Technician can read customer's profile for active assigned job
            SELECT 1 FROM public.customer_profiles cp
            JOIN public.service_requests sr ON sr.customer_id = cp.customer_id
            WHERE cp.user_id = profiles.id
            AND sr.assigned_tech_id = public.current_technician_id()
            AND sr.status IN ('PENDING', 'IN_PROGRESS')
        )
        OR EXISTS (
            -- Customer can read assigned technician's profile
            SELECT 1 FROM public.technician_profiles tp
            JOIN public.service_requests sr ON sr.assigned_tech_id = tp.technician_id
            WHERE tp.user_id = profiles.id
            AND sr.customer_id = public.current_customer_id()
        )
    );

CREATE POLICY "Profiles: Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

CREATE POLICY "Profiles: Only Admin can delete"
    ON public.profiles FOR DELETE
    USING (public.is_admin());

-- STAFF DETAILS
DROP POLICY IF EXISTS "Staff Details: Staff view own or Admin/Manager view" ON public.staff_details;
DROP POLICY IF EXISTS "Staff Details: Only Admin can manage" ON public.staff_details;

CREATE POLICY "Staff Details: Staff view own or Admin/Manager view"
    ON public.staff_details FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_manager());

CREATE POLICY "Staff Details: Only Admin can manage"
    ON public.staff_details FOR ALL
    USING (public.is_admin());

-- CUSTOMER PROFILES
DROP POLICY IF EXISTS "Customer Profiles: Customer view own" ON public.customer_profiles;
DROP POLICY IF EXISTS "Customer Profiles: Customer update own" ON public.customer_profiles;
DROP POLICY IF EXISTS "Customer Profiles: Staff full access" ON public.customer_profiles;

CREATE POLICY "Customer Profiles: View authorized"
    ON public.customer_profiles FOR SELECT
    USING (
        user_id = auth.uid() 
        OR public.is_crm_or_staff()
        OR EXISTS (
            -- Technician can view customer profile for assigned active job
            SELECT 1 FROM public.service_requests sr
            WHERE sr.customer_id = customer_profiles.customer_id
            AND sr.assigned_tech_id = public.current_technician_id()
            AND sr.status IN ('PENDING', 'IN_PROGRESS')
        )
    );

CREATE POLICY "Customer Profiles: Customer update own"
    ON public.customer_profiles FOR UPDATE
    USING (user_id = auth.uid() OR public.is_crm_or_staff())
    WITH CHECK (user_id = auth.uid() OR public.is_crm_or_staff());

CREATE POLICY "Customer Profiles: Staff full access"
    ON public.customer_profiles FOR ALL
    USING (public.is_crm_or_staff());

-- TECHNICIAN PROFILES
DROP POLICY IF EXISTS "Technician Profiles: Viewable by authenticated users" ON public.technician_profiles;
DROP POLICY IF EXISTS "Technician Profiles: Tech update own availability" ON public.technician_profiles;
DROP POLICY IF EXISTS "Technician Profiles: Staff manage" ON public.technician_profiles;

CREATE POLICY "Technician Profiles: Viewable by authenticated users"
    ON public.technician_profiles FOR SELECT
    USING (auth.role() = 'authenticated');

CREATE POLICY "Technician Profiles: Tech update own availability"
    ON public.technician_profiles FOR UPDATE
    USING (user_id = auth.uid() OR public.is_crm_or_staff())
    WITH CHECK (user_id = auth.uid() OR public.is_crm_or_staff());

CREATE POLICY "Technician Profiles: Staff manage"
    ON public.technician_profiles FOR ALL
    USING (public.is_crm_or_staff());

-- PRODUCTS
DROP POLICY IF EXISTS "Products: Authenticated users can view active" ON public.products;
DROP POLICY IF EXISTS "Products: Staff manage" ON public.products;

CREATE POLICY "Products: Authenticated users can view active"
    ON public.products FOR SELECT
    USING (is_active = true OR public.is_crm_or_staff());

CREATE POLICY "Products: Staff manage"
    ON public.products FOR ALL
    USING (public.is_crm_or_staff());

-- SERVICE CATALOG
DROP POLICY IF EXISTS "Service Catalog: View active" ON public.service_catalog;
DROP POLICY IF EXISTS "Service Catalog: Staff manage" ON public.service_catalog;

CREATE POLICY "Service Catalog: View active"
    ON public.service_catalog FOR SELECT
    USING (is_active = true OR public.is_crm_or_staff());

CREATE POLICY "Service Catalog: Staff manage"
    ON public.service_catalog FOR ALL
    USING (public.is_crm_or_staff());

-- INSTALLED ASSETS
DROP POLICY IF EXISTS "Installed Assets: Customer view own" ON public.installed_assets;
DROP POLICY IF EXISTS "Installed Assets: Staff manage" ON public.installed_assets;

CREATE POLICY "Installed Assets: View"
    ON public.installed_assets FOR SELECT
    USING (
        customer_id = public.current_customer_id()
        OR public.is_crm_or_staff()
        OR installed_by_tech_id = public.current_technician_id()
    );

CREATE POLICY "Installed Assets: Staff manage"
    ON public.installed_assets FOR ALL
    USING (public.is_crm_or_staff());

-- AMC CONTRACTS
DROP POLICY IF EXISTS "AMC Contracts: Customer view own" ON public.amc_contracts;
DROP POLICY IF EXISTS "AMC Contracts: Staff manage" ON public.amc_contracts;

CREATE POLICY "AMC Contracts: Customer view own"
    ON public.amc_contracts FOR SELECT
    USING (
        customer_id = public.current_customer_id()
        OR public.is_crm_or_staff()
    );

CREATE POLICY "AMC Contracts: Staff manage"
    ON public.amc_contracts FOR ALL
    USING (public.is_crm_or_staff());

-- SERVICE SCHEDULES
DROP POLICY IF EXISTS "Service Schedules: Customer view own" ON public.service_schedules;
DROP POLICY IF EXISTS "Service Schedules: Staff manage" ON public.service_schedules;

CREATE POLICY "Service Schedules: View"
    ON public.service_schedules FOR SELECT
    USING (
        customer_id = public.current_customer_id()
        OR public.is_crm_or_staff()
        OR assigned_tech_id = public.current_technician_id()
        OR EXISTS (
            SELECT 1 FROM public.installed_assets ia
            WHERE ia.id = service_schedules.installed_asset_id
            AND ia.installed_by_tech_id = public.current_technician_id()
        )
    );

CREATE POLICY "Service Schedules: Staff manage"
    ON public.service_schedules FOR ALL
    USING (public.is_crm_or_staff());

-- SERVICE REQUESTS
DROP POLICY IF EXISTS "Service Requests: Customer view own, Tech view assigned, Staff view all" ON public.service_requests;
DROP POLICY IF EXISTS "Service Requests: Customer create own" ON public.service_requests;
DROP POLICY IF EXISTS "Service Requests: Update permissions" ON public.service_requests;
DROP POLICY IF EXISTS "Service Requests: Staff delete" ON public.service_requests;

CREATE POLICY "Service Requests: View"
    ON public.service_requests FOR SELECT
    USING (
        customer_id = public.current_customer_id()
        OR public.is_crm_or_staff()
        OR assigned_tech_id = public.current_technician_id()
    );

CREATE POLICY "Service Requests: Customer create own"
    ON public.service_requests FOR INSERT
    WITH CHECK (
        customer_id = public.current_customer_id()
        OR public.is_crm_or_staff()
    );

CREATE POLICY "Service Requests: Update permissions"
    ON public.service_requests FOR UPDATE
    USING (
        public.is_crm_or_staff()
        OR assigned_tech_id = public.current_technician_id()
        OR customer_id = public.current_customer_id()
    );

CREATE POLICY "Service Requests: Staff delete"
    ON public.service_requests FOR DELETE
    USING (public.is_admin_or_manager());

-- TECHNICIAN ASSIGNMENTS
DROP POLICY IF EXISTS "Tech Assignments: Tech view own, Staff view all" ON public.technician_assignments;
DROP POLICY IF EXISTS "Tech Assignments: Staff manage" ON public.technician_assignments;
DROP POLICY IF EXISTS "Tech Assignments: Tech update own status" ON public.technician_assignments;

CREATE POLICY "Tech Assignments: View"
    ON public.technician_assignments FOR SELECT
    USING (
        technician_id = public.current_technician_id()
        OR public.is_crm_or_staff()
    );

CREATE POLICY "Tech Assignments: Staff manage"
    ON public.technician_assignments FOR ALL
    USING (public.is_crm_or_staff());

CREATE POLICY "Tech Assignments: Tech update own status"
    ON public.technician_assignments FOR UPDATE
    USING (technician_id = public.current_technician_id())
    WITH CHECK (technician_id = public.current_technician_id());

-- SERVICE REPORTS
DROP POLICY IF EXISTS "Service Reports: Read permissions" ON public.service_reports;
DROP POLICY IF EXISTS "Service Reports: Tech or Staff submit" ON public.service_reports;
DROP POLICY IF EXISTS "Service Reports: Update" ON public.service_reports;

CREATE POLICY "Service Reports: Read"
    ON public.service_reports FOR SELECT
    USING (
        public.is_crm_or_staff()
        OR EXISTS (
            SELECT 1 FROM public.service_requests sr
            WHERE sr.id = service_reports.request_id
            AND (
                sr.customer_id = public.current_customer_id()
                OR sr.assigned_tech_id = public.current_technician_id()
            )
        )
    );

CREATE POLICY "Service Reports: Submit"
    ON public.service_reports FOR INSERT
    WITH CHECK (
        public.is_crm_or_staff()
        OR EXISTS (
            SELECT 1 FROM public.service_requests sr
            WHERE sr.id = service_reports.request_id
            AND sr.assigned_tech_id = public.current_technician_id()
        )
    );

CREATE POLICY "Service Reports: Update"
    ON public.service_reports FOR UPDATE
    USING (
        public.is_crm_or_staff()
        OR EXISTS (
            SELECT 1 FROM public.service_requests sr
            WHERE sr.id = service_reports.request_id
            AND (
                sr.assigned_tech_id = public.current_technician_id()
                OR sr.customer_id = public.current_customer_id()
            )
        )
    );

-- INVOICES & INVOICE ITEMS
DROP POLICY IF EXISTS "Invoices: Customer view own" ON public.invoices;
DROP POLICY IF EXISTS "Invoices: Staff manage" ON public.invoices;
DROP POLICY IF EXISTS "Invoice Items: View" ON public.invoice_items;
DROP POLICY IF EXISTS "Invoice Items: Staff manage" ON public.invoice_items;

CREATE POLICY "Invoices: Customer view own"
    ON public.invoices FOR SELECT
    USING (customer_id = public.current_customer_id() OR public.is_crm_or_staff());

CREATE POLICY "Invoices: Staff manage"
    ON public.invoices FOR ALL
    USING (public.is_crm_or_staff());

CREATE POLICY "Invoice Items: View"
    ON public.invoice_items FOR SELECT
    USING (
        public.is_crm_or_staff()
        OR EXISTS (
            SELECT 1 FROM public.invoices inv
            WHERE inv.id = invoice_items.invoice_id
            AND inv.customer_id = public.current_customer_id()
        )
    );

CREATE POLICY "Invoice Items: Staff manage"
    ON public.invoice_items FOR ALL
    USING (public.is_crm_or_staff());

-- PAYMENT RECORDS
DROP POLICY IF EXISTS "Payments: Customer view own" ON public.payment_records;
DROP POLICY IF EXISTS "Payments: Staff record" ON public.payment_records;

CREATE POLICY "Payments: Customer view own"
    ON public.payment_records FOR SELECT
    USING (
        public.is_crm_or_staff()
        OR EXISTS (
            SELECT 1 FROM public.invoices inv
            WHERE inv.id = payment_records.invoice_id
            AND inv.customer_id = public.current_customer_id()
        )
    );

CREATE POLICY "Payments: Staff record"
    ON public.payment_records FOR ALL
    USING (public.is_crm_or_staff());

-- ATTENDANCES
DROP POLICY IF EXISTS "Attendances: Tech view own, Staff view all" ON public.attendances;
DROP POLICY IF EXISTS "Attendances: Tech check-in own" ON public.attendances;
DROP POLICY IF EXISTS "Attendances: Tech update own, Staff manage" ON public.attendances;

CREATE POLICY "Attendances: View"
    ON public.attendances FOR SELECT
    USING (technician_id = public.current_technician_id() OR public.is_crm_or_staff());

CREATE POLICY "Attendances: Admin manage"
    ON public.attendances FOR ALL
    USING (public.is_admin());

-- TECHNICIAN AVAILABILITY LOGS
DROP POLICY IF EXISTS "Tech Availability: View" ON public.technician_availability_logs;
DROP POLICY IF EXISTS "Tech Availability: Tech log own" ON public.technician_availability_logs;

CREATE POLICY "Tech Availability: View"
    ON public.technician_availability_logs FOR SELECT
    USING (technician_id = public.current_technician_id() OR public.is_crm_or_staff());

CREATE POLICY "Tech Availability: Tech log own"
    ON public.technician_availability_logs FOR INSERT
    WITH CHECK (technician_id = public.current_technician_id() OR public.is_crm_or_staff());

-- NOTIFICATIONS
DROP POLICY IF EXISTS "Notifications: User view own" ON public.notifications;
DROP POLICY IF EXISTS "Notifications: User update own is_read" ON public.notifications;
DROP POLICY IF EXISTS "Notifications: Staff or system insert only" ON public.notifications;

CREATE POLICY "Notifications: User view own"
    ON public.notifications FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Notifications: User update own is_read"
    ON public.notifications FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Notifications: Staff or system insert only"
    ON public.notifications FOR INSERT
    WITH CHECK (public.is_crm_or_staff() OR auth.jwt() ->> 'role' = 'service_role');

-- COMPANY SETTINGS
DROP POLICY IF EXISTS "Company Settings: Viewable by authenticated" ON public.company_settings;
DROP POLICY IF EXISTS "Company Settings: Only Admin can update" ON public.company_settings;

CREATE POLICY "Company Settings: Viewable by authenticated"
    ON public.company_settings FOR SELECT
    USING (auth.role() = 'authenticated');

CREATE POLICY "Company Settings: Only Admin can update"
    ON public.company_settings FOR ALL
    USING (public.is_admin());

-- 13. Enable Realtime on notifications table
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
END $$;

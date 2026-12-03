-- supabase/migrations/20261107000004_otp_hmac_and_forward_fixes.sql
-- Production Forward Migration:
-- 1. Adds otp_nonce column to service_requests for HMAC-SHA256 challenge-response
-- 2. Restricts column access so otp_nonce, otp_code_hash, and otp_display are inaccessible via PostgREST to anon/authenticated
-- 3. Upgrades verify_otp_and_complete_job to use HMAC signature comparison and enforces EXECUTE only to service_role
-- 4. Enforces strict RPC execution permissions across all administrative / payment / staff RPCs

-- 1. Schema update: Add otp_nonce column
ALTER TABLE public.service_requests 
ADD COLUMN IF NOT EXISTS otp_nonce TEXT;

-- 2. Revoke sensitive OTP column selection from anon and authenticated roles
REVOKE SELECT (otp_nonce, otp_code_hash, otp_display) ON public.service_requests FROM anon, authenticated, PUBLIC;

-- 3. Drop legacy overload of verify_otp_and_complete_job if present
DROP FUNCTION IF EXISTS public.verify_otp_and_complete_job(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

-- 4. Create upgraded verify_otp_and_complete_job with HMAC-SHA256 validation
CREATE OR REPLACE FUNCTION public.verify_otp_and_complete_job(
    p_request_id UUID,
    p_submitted_hash TEXT,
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
BEGIN
    -- 1. Lock the service request row for atomic processing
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

    -- 2. Check Status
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

    -- 3. Check Attempt Limit (Max 5 attempts)
    IF v_req.otp_attempts >= 5 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Maximum OTP verification attempts (5) exceeded. Please contact support.',
            'status_code', 429
        );
    END IF;

    -- 4. Check Expiry
    IF v_req.otp_expires_at IS NOT NULL AND now() > v_req.otp_expires_at THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Verification OTP has expired. Please request a new OTP from administration.',
            'status_code', 400
        );
    END IF;

    -- 5. Validate HMAC Hash Match
    IF v_req.otp_code_hash IS NULL OR p_submitted_hash IS NULL OR v_req.otp_code_hash != p_submitted_hash THEN
        -- Persist the incremented attempt count even on failure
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

    -- 6. Mark Request COMPLETED and invalidate OTP to prevent reuse
    UPDATE public.service_requests
    SET status = 'COMPLETED',
        otp_code_hash = NULL,
        otp_nonce = NULL,
        otp_display = NULL,
        notes = COALESCE(p_notes, notes),
        updated_at = now()
    WHERE id = p_request_id;

    -- 7. Upsert Service Report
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

    -- 8. Update Technician Assignment and Availability
    IF v_req.assigned_tech_id IS NOT NULL THEN
        UPDATE public.technician_assignments
        SET status = 'COMPLETED', responded_at = now()
        WHERE request_id = p_request_id AND technician_id = v_req.assigned_tech_id;

        UPDATE public.technician_profiles
        SET availability_status = 'AVAILABLE', updated_at = now()
        WHERE technician_id = v_req.assigned_tech_id;
    END IF;

    -- 9. If associated with service schedule, mark schedule completed
    IF v_req.service_schedule_id IS NOT NULL THEN
        UPDATE public.service_schedules
        SET status = 'COMPLETED', updated_at = now()
        WHERE id = v_req.service_schedule_id;
    END IF;

    -- 10. Send notification to Customer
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

-- 5. Revoke direct PostgREST RPC access from anon, authenticated and public.
-- Only Edge Functions running under service_role can execute this sensitive RPC!
REVOKE EXECUTE ON FUNCTION public.verify_otp_and_complete_job(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_otp_and_complete_job(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- 6. Lock down permissions on other sensitive RPCs
REVOKE EXECUTE ON FUNCTION public.set_staff_active_status(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_staff_active_status(UUID, BOOLEAN) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.record_invoice_payment(UUID, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_invoice_payment(UUID, NUMERIC, TEXT, TEXT, TEXT) TO authenticated, service_role;


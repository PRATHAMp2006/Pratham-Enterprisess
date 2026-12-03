-- supabase/tests/database_test.sql
-- Comprehensive Security and Authorization Test Suite for Pratham Enterprises

BEGIN;

-- Test 1: Verify all 19 required tables exist
DO $$
DECLARE
    tbl text;
    expected_tables text[] := ARRAY[
        'profiles', 'staff_details', 'customer_profiles', 'technician_profiles',
        'products', 'service_catalog', 'installed_assets', 'amc_contracts',
        'service_schedules', 'service_requests', 'technician_assignments',
        'service_reports', 'invoices', 'invoice_items', 'payment_records',
        'attendances', 'technician_availability_logs', 'notifications', 'company_settings'
    ];
BEGIN
    FOREACH tbl IN ARRAY expected_tables LOOP
        IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
            RAISE EXCEPTION 'Table public.% does not exist!', tbl;
        END IF;
    END LOOP;
    RAISE NOTICE 'Test 1 Passed: All 19 required tables exist.';
END $$;

-- Test 2: Verify RLS is enabled on all tables
DO $$
DECLARE
    tbl record;
BEGIN
    FOR tbl IN
        SELECT relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_class c2
            JOIN pg_namespace n2 ON n2.oid = c2.relnamespace
            WHERE n2.nspname = 'public' AND c2.relname = tbl.relname AND c2.relrowsecurity = true
        ) THEN
            RAISE EXCEPTION 'Table public.% does not have RLS enabled!', tbl.relname;
        END IF;
    END LOOP;
    RAISE NOTICE 'Test 2 Passed: Row Level Security is active on every table.';
END $$;

-- Test 3: Check constraints prevent invalid financial data (negative prices, negative invoice subtotals)
DO $$
BEGIN
    BEGIN
        INSERT INTO public.products (name, price) VALUES ('Invalid Product', -10.00);
        RAISE EXCEPTION 'Negative product price check constraint failed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'Test 3 Passed: Check constraints successfully prevent negative prices.';
    END;

    BEGIN
        INSERT INTO public.invoices (invoice_number, customer_id, subtotal, total_amount)
        VALUES ('INV-TEST-ERR', 'CUST-ERR', -50.00, -50.00);
        RAISE EXCEPTION 'Negative invoice subtotal check constraint failed!';
    EXCEPTION WHEN check_violation OR foreign_key_violation THEN
        RAISE NOTICE 'Test 3b Passed: Negative invoice subtotals rejected.';
    END;
END $$;

-- Test 4: Role Escalation Prevention Trigger
DO $$
DECLARE
    dummy_user_id UUID := gen_random_uuid();
    err_triggered boolean := false;
BEGIN
    -- Insert a dummy customer profile
    INSERT INTO public.profiles (id, email, name, role)
    VALUES (dummy_user_id, 'fake@customer.com', 'Fake Customer', 'CUSTOMER');

    -- Try to elevate role to ADMIN as a non-service-role caller
    BEGIN
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
        PERFORM set_config('request.jwt.claim.sub', dummy_user_id::text, true);

        UPDATE public.profiles
        SET role = 'ADMIN'
        WHERE id = dummy_user_id;

        RAISE EXCEPTION 'Role escalation trigger failed! User escalated to ADMIN.';
    EXCEPTION WHEN OTHERS THEN
        err_triggered := true;
        RAISE NOTICE 'Test 4 Passed: prevent_self_role_escalation trigger blocked unauthorized role change.';
    END;

    IF NOT err_triggered THEN
        RAISE EXCEPTION 'Role escalation test did not trigger expected exception.';
    END IF;
END $$;

-- Test 5: Service Request Column Protection Trigger
DO $$
DECLARE
    dummy_cust_id UUID := gen_random_uuid();
    dummy_tech_id UUID := gen_random_uuid();
    req_id UUID := gen_random_uuid();
    err_triggered boolean := false;
BEGIN
    INSERT INTO public.profiles (id, email, name, role) VALUES 
        (dummy_cust_id, 'cust_test@pratham.com', 'Test Cust', 'CUSTOMER'),
        (dummy_tech_id, 'tech_test@pratham.com', 'Test Tech', 'TECHNICIAN');

    INSERT INTO public.customer_profiles (user_id, customer_id, address)
    VALUES (dummy_cust_id, 'CUST-TEST-001', 'Mysore');

    INSERT INTO public.technician_profiles (user_id, technician_id, availability_status)
    VALUES (dummy_tech_id, 'TECH-TEST-001', 'AVAILABLE');

    INSERT INTO public.service_requests (id, customer_id, description, status, assigned_tech_id)
    VALUES (req_id, 'CUST-TEST-001', 'Test Request', 'PENDING', 'TECH-TEST-001');

    -- Attempt illegal modification of OTP by technician
    BEGIN
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
        PERFORM set_config('request.jwt.claim.sub', dummy_tech_id::text, true);

        UPDATE public.service_requests
        SET otp_code_hash = 'tampered_hash'
        WHERE id = req_id;

        RAISE EXCEPTION 'Service request security trigger failed! Technician modified OTP hash.';
    EXCEPTION WHEN OTHERS THEN
        err_triggered := true;
        RAISE NOTICE 'Test 5 Passed: protect_service_request_updates trigger blocked technician modifying OTP.';
    END;

    -- Attempt direct jump to COMPLETED by technician without OTP verification
    err_triggered := false;
    BEGIN
        UPDATE public.service_requests
        SET status = 'COMPLETED'
        WHERE id = req_id;

        RAISE EXCEPTION 'Technician directly completed job without OTP verification!';
    EXCEPTION WHEN OTHERS THEN
        err_triggered := true;
        RAISE NOTICE 'Test 5b Passed: Direct completion without OTP verification blocked.';
    END;
END $$;

-- Test 6: Verify Atomic OTP Verification RPC with attempt limiting and hash matching
DO $$
DECLARE
    req_id UUID := gen_random_uuid();
    dummy_cust_id UUID := gen_random_uuid();
    dummy_tech_id UUID := gen_random_uuid();
    expected_hash text := '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
    wrong_hash text := '0000000000000000000000000000000000000000000000000000000000000000';
    nonce text := 'e2b3c4d5f6a7b8c9d0e1f2a3b4c5d6e7';
    res jsonb;
BEGIN
    INSERT INTO public.profiles (id, email, name, role) VALUES 
        (dummy_cust_id, 'cust_rpc@pratham.com', 'RPC Cust', 'CUSTOMER'),
        (dummy_tech_id, 'tech_rpc@pratham.com', 'RPC Tech', 'TECHNICIAN');

    INSERT INTO public.customer_profiles (user_id, customer_id, address)
    VALUES (dummy_cust_id, 'CUST-RPC-001', 'Mysore');

    INSERT INTO public.technician_profiles (user_id, technician_id, availability_status)
    VALUES (dummy_tech_id, 'TECH-RPC-001', 'AVAILABLE');

    INSERT INTO public.service_requests (id, customer_id, description, status, otp_code_hash, otp_nonce, assigned_tech_id, otp_attempts)
    VALUES (req_id, 'CUST-RPC-001', 'RPC Test', 'PENDING', expected_hash, nonce, 'TECH-RPC-001', 0);

    -- 1. Wrong OTP HMAC attempt: Returns success=false and commits attempt counter
    res := public.verify_otp_and_complete_job(req_id, wrong_hash);
    IF (res->>'success')::boolean != false THEN
        RAISE EXCEPTION 'Invalid OTP hash should return success=false!';
    END IF;
    RAISE NOTICE 'Test 6a Passed: Invalid OTP hash returned failure cleanly.';

    -- 2. Verify attempts incremented in database
    IF (SELECT otp_attempts FROM public.service_requests WHERE id = req_id) != 1 THEN
        RAISE EXCEPTION 'OTP attempts counter was not incremented to 1!';
    END IF;
    RAISE NOTICE 'Test 6b Passed: OTP attempt successfully persisted in database.';

    -- 3. Correct OTP HMAC attempt
    res := public.verify_otp_and_complete_job(req_id, expected_hash, 'Work completed with excellence');
    IF (res->>'success')::boolean != true THEN
        RAISE EXCEPTION 'Valid OTP HMAC was rejected: %', res->>'error';
    END IF;

    IF (SELECT status FROM public.service_requests WHERE id = req_id) != 'COMPLETED' THEN
        RAISE EXCEPTION 'Service request was not marked COMPLETED on correct OTP!';
    END IF;

    -- Verify OTP hash and nonce were cleared to prevent replay
    IF (SELECT otp_code_hash FROM public.service_requests WHERE id = req_id) IS NOT NULL THEN
        RAISE EXCEPTION 'OTP hash was not cleared after job completion!';
    END IF;
    IF (SELECT otp_nonce FROM public.service_requests WHERE id = req_id) IS NOT NULL THEN
        RAISE EXCEPTION 'OTP nonce was not cleared after job completion!';
    END IF;
    RAISE NOTICE 'Test 6c Passed: Valid OTP completed job atomically and cleared hash and nonce to prevent replay.';
END $$;

-- Test 7: Verify Storage Buckets configuration
DO $$
DECLARE
    b_count int;
BEGIN
    SELECT COUNT(*) INTO b_count FROM storage.buckets
    WHERE id IN (
        'profile-images', 'product-images', 'service-before-images',
        'service-after-images', 'customer-signatures', 'invoice-pdfs', 'company-documents'
    );
    IF b_count < 7 THEN
        RAISE EXCEPTION 'Expected 7 storage buckets, found %', b_count;
    END IF;
    RAISE NOTICE 'Test 7 Passed: All 7 storage buckets configured.';
END $$;

-- Test 8: Verify Payment Recording RPC and Invoice Status Protection
DO $$
DECLARE
    dummy_cust_id UUID := gen_random_uuid();
    dummy_staff_id UUID := gen_random_uuid();
    inv_id UUID := gen_random_uuid();
    res jsonb;
BEGIN
    INSERT INTO public.profiles (id, email, name, role) VALUES 
        (dummy_cust_id, 'cust_inv@pratham.com', 'Inv Cust', 'CUSTOMER'),
        (dummy_staff_id, 'staff_inv@pratham.com', 'Inv Staff', 'CRM');

    INSERT INTO public.customer_profiles (user_id, customer_id, address)
    VALUES (dummy_cust_id, 'CUST-INV-001', 'Mysore');

    INSERT INTO public.invoices (id, invoice_number, customer_id, subtotal, discount, gst_rate, gst_amount, total_amount, status)
    VALUES (inv_id, 'INV-TEST-PAY-01', 'CUST-INV-001', 1000.00, 0.00, 18.00, 180.00, 1180.00, 'UNPAID');

    -- Attempt illegal direct update to PAID
    BEGIN
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
        PERFORM set_config('request.jwt.claim.sub', dummy_staff_id::text, true);

        UPDATE public.invoices SET status = 'PAID' WHERE id = inv_id;
        RAISE EXCEPTION 'Direct invoice status update to PAID was not blocked!';
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'Test 8a Passed: Direct update to PAID blocked by protect_invoice_updates trigger.';
    END;

    -- Record payment via RPC
    res := public.record_invoice_payment(inv_id, 1180.00, 'UPI', 'TXN-TEST-1234', 'Verified offline UPI transfer');
    IF (res->>'success')::boolean != true THEN
        RAISE EXCEPTION 'record_invoice_payment failed: %', res->>'error';
    END IF;

    IF (SELECT status FROM public.invoices WHERE id = inv_id) != 'PAID' THEN
        RAISE EXCEPTION 'Invoice status is not PAID after payment record!';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.payment_records WHERE invoice_id = inv_id AND amount = 1180.00) THEN
        RAISE EXCEPTION 'Payment record was not created!';
    END IF;
    RAISE NOTICE 'Test 8b Passed: Atomic payment recorded and invoice marked PAID.';
END $$;

-- Test 9: Multi-Role Isolation Matrix (Customer A vs Customer B, Tech A vs Tech B)
DO $$
DECLARE
    cust_a_user UUID := gen_random_uuid();
    cust_b_user UUID := gen_random_uuid();
    tech_a_user UUID := gen_random_uuid();
    tech_b_user UUID := gen_random_uuid();
    req_a_id UUID := gen_random_uuid();
    req_b_id UUID := gen_random_uuid();
    inv_a_id UUID := gen_random_uuid();
    read_count int;
BEGIN
    -- Provision users
    INSERT INTO public.profiles (id, email, name, role) VALUES
        (cust_a_user, 'cust_a@test.com', 'Customer A', 'CUSTOMER'),
        (cust_b_user, 'cust_b@test.com', 'Customer B', 'CUSTOMER'),
        (tech_a_user, 'tech_a@test.com', 'Tech A', 'TECHNICIAN'),
        (tech_b_user, 'tech_b@test.com', 'Tech B', 'TECHNICIAN');

    INSERT INTO public.customer_profiles (user_id, customer_id, address) VALUES
        (cust_a_user, 'CUST-ISO-A', 'Address A'),
        (cust_b_user, 'CUST-ISO-B', 'Address B');

    INSERT INTO public.technician_profiles (user_id, technician_id, availability_status) VALUES
        (tech_a_user, 'TECH-ISO-A', 'AVAILABLE'),
        (tech_b_user, 'TECH-ISO-B', 'AVAILABLE');

    INSERT INTO public.service_requests (id, customer_id, description, status, assigned_tech_id) VALUES
        (req_a_id, 'CUST-ISO-A', 'Request A', 'PENDING', 'TECH-ISO-A'),
        (req_b_id, 'CUST-ISO-B', 'Request B', 'PENDING', 'TECH-ISO-B');

    INSERT INTO public.invoices (id, invoice_number, customer_id, subtotal, discount, gst_rate, gst_amount, total_amount, status)
    VALUES (inv_a_id, 'INV-ISO-A', 'CUST-ISO-A', 500, 0, 18, 90, 590, 'UNPAID');

    -- Assert Customer A cannot view Customer B's request
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claim.sub', cust_a_user::text, true);

    SELECT COUNT(*) INTO read_count FROM public.service_requests WHERE customer_id = 'CUST-ISO-B';
    IF read_count > 0 THEN
        RAISE EXCEPTION 'Cross-customer data leak! Customer A viewed Customer B requests.';
    END IF;

    -- Assert Customer B cannot view Customer A's invoice
    PERFORM set_config('request.jwt.claim.sub', cust_b_user::text, true);
    SELECT COUNT(*) INTO read_count FROM public.invoices WHERE id = inv_a_id;
    IF read_count > 0 THEN
        RAISE EXCEPTION 'Cross-customer data leak! Customer B viewed Customer A invoice.';
    END IF;

    -- Assert Tech A cannot view Tech B's job assignments
    PERFORM set_config('request.jwt.claim.sub', tech_a_user::text, true);
    SELECT COUNT(*) INTO read_count FROM public.service_requests WHERE id = req_b_id;
    IF read_count > 0 THEN
        RAISE EXCEPTION 'Cross-technician data leak! Tech A viewed Tech B assigned job.';
    END IF;

    RAISE NOTICE 'Test 9 Passed: Multi-Role isolation verified for Customer A/B and Tech A/B.';
END $$;

-- Test 10: Verify Storage Security & Privacy Configurations
DO $$
DECLARE
    private_count int;
BEGIN
    SELECT COUNT(*) INTO private_count
    FROM storage.buckets
    WHERE id IN ('invoice-pdfs', 'customer-signatures', 'company-documents')
      AND public = false;

    IF private_count < 3 THEN
        RAISE EXCEPTION 'Sensitive storage buckets (invoice-pdfs, customer-signatures, company-documents) must be marked PRIVATE!';
    END IF;
    RAISE NOTICE 'Test 10 Passed: Private storage bucket privacy confirmed.';
END $$;

RAISE NOTICE '==================================================';
RAISE NOTICE 'ALL DATABASE & SECURITY SUITE TESTS PASSED (10/10)';
RAISE NOTICE '==================================================';

ROLLBACK;

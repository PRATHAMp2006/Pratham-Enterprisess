-- Migration: 20261107000003_storage_buckets.sql
-- Description: Create Supabase Storage Buckets and Hardened Access Control Policies

-- 1. Insert storage buckets if they do not exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    ('profile-images', 'profile-images', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]),
    ('product-images', 'product-images', true, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]),
    ('service-before-images', 'service-before-images', false, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]),
    ('service-after-images', 'service-after-images', false, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]),
    ('customer-signatures', 'customer-signatures', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]), -- Note: SVG excluded to prevent XSS
    ('invoice-pdfs', 'invoice-pdfs', false, 20971520, ARRAY['application/pdf']::text[]),
    ('company-documents', 'company-documents', false, 20971520, ARRAY['application/pdf', 'image/png', 'image/jpeg']::text[])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage Security Policies on storage.objects

-- PROFILES: Public read, but upload/update/delete restricted to user's folder auth.uid()
CREATE POLICY "Public Read: Profile and Product Images"
    ON storage.objects FOR SELECT
    USING (bucket_id IN ('profile-images', 'product-images'));

CREATE POLICY "Upload Profile Images: Own Folder Only"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'profile-images' 
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Update Profile Images: Own Folder Only"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'profile-images' 
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- PRODUCTS: Staff manage product images
CREATE POLICY "Staff Manage Product Images"
    ON storage.objects FOR ALL
    USING (
        bucket_id = 'product-images' 
        AND public.is_crm_or_staff()
    );

-- SERVICE IMAGES (Before & After): Private buckets
CREATE POLICY "Service Images: Read by Staff, Assigned Tech, or Customer"
    ON storage.objects FOR SELECT
    USING (
        bucket_id IN ('service-before-images', 'service-after-images')
        AND (
            public.is_crm_or_staff()
            OR EXISTS (
                SELECT 1 FROM public.service_requests sr
                WHERE sr.id::text = (storage.foldername(name))[1]
                AND (
                    sr.customer_id = public.current_customer_id()
                    OR sr.assigned_tech_id = public.current_technician_id()
                )
            )
        )
    );

CREATE POLICY "Service Images: Upload by Staff or Assigned Tech"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id IN ('service-before-images', 'service-after-images')
        AND (
            public.is_crm_or_staff()
            OR EXISTS (
                SELECT 1 FROM public.service_requests sr
                WHERE sr.id::text = (storage.foldername(name))[1]
                AND sr.assigned_tech_id = public.current_technician_id()
            )
        )
    );

-- CUSTOMER SIGNATURES: Private bucket
CREATE POLICY "Customer Signatures: Read by Staff or Customer"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'customer-signatures'
        AND (
            public.is_crm_or_staff()
            OR EXISTS (
                SELECT 1 FROM public.service_requests sr
                WHERE sr.id::text = (storage.foldername(name))[1]
                AND (
                    sr.customer_id = public.current_customer_id()
                    OR sr.assigned_tech_id = public.current_technician_id()
                )
            )
        )
    );

CREATE POLICY "Customer Signatures: Upload by Staff or Assigned Tech"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'customer-signatures'
        AND (
            public.is_crm_or_staff()
            OR EXISTS (
                SELECT 1 FROM public.service_requests sr
                WHERE sr.id::text = (storage.foldername(name))[1]
                AND sr.assigned_tech_id = public.current_technician_id()
            )
        )
    );

-- INVOICE PDFS: Private bucket
CREATE POLICY "Invoices: View by Customer or Staff"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'invoice-pdfs'
        AND (
            public.is_crm_or_staff()
            OR (storage.foldername(name))[1] = public.current_customer_id()
        )
    );

CREATE POLICY "Invoices: Staff upload or generate"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'invoice-pdfs'
        AND (public.is_crm_or_staff() OR auth.jwt() ->> 'role' = 'service_role')
    );

-- COMPANY DOCUMENTS: Staff only
CREATE POLICY "Company Documents: Staff only"
    ON storage.objects FOR ALL
    USING (
        bucket_id = 'company-documents'
        AND public.is_crm_or_staff()
    );

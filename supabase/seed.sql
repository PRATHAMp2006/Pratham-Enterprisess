-- Seed Data: Development & Testing Seed for Pratham Enterprises
-- Note: User provisioning is handled via supported Supabase Auth Admin APIs / Edge Functions.
-- Never insert users directly into auth.users through seed SQL script.

-- 1. Company Settings
INSERT INTO public.company_settings (id, company_name, tagline, gstin, email, phone, address, pincode, default_gst_rate)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'Pratham Enterprises Mysore',
    'Pure Water Solutions & RO Water Softener Experts',
    '29ABCDE1234F1Z5',
    'service@prathamenterprises.in',
    '+91 98765 43210',
    '#142, 8th Main, Saraswathipuram, Mysore, Karnataka',
    '570009',
    18.00
) ON CONFLICT (id) DO UPDATE SET
    company_name = EXCLUDED.company_name,
    tagline = EXCLUDED.tagline,
    gstin = EXCLUDED.gstin,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    address = EXCLUDED.address,
    pincode = EXCLUDED.pincode,
    default_gst_rate = EXCLUDED.default_gst_rate;

-- 2. Products
INSERT INTO public.products (id, type, name, description, price, stock, is_active, image_url)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'PRODUCT', 'Pratham RO + UV + TDS Water Purifier 10L', 'Multi-stage RO purification with mineral cartridge, 10L food-grade storage tank', 15499.00, 25, true, 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=500&auto=format&fit=crop'),
    ('b0000000-0000-0000-0000-000000000002', 'PRODUCT', 'Pratham Automatic Water Softener 25L', 'Ion-exchange automatic water softener with digital regeneration controller for whole house', 32000.00, 12, true, 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=500&auto=format&fit=crop'),
    ('b0000000-0000-0000-0000-000000000003', 'PRODUCT', 'Pratham High-Flow Carbon Sediment Filter', 'High density 5-micron pre-sediment spun candle with PP housing', 650.00, 150, true, null),
    ('b0000000-0000-0000-0000-000000000004', 'PRODUCT', 'Pratham 80 GPD RO Membrane Replacement', 'High rejection thin-film composite 80 GPD reverse osmosis membrane', 1850.00, 60, true, null)
ON CONFLICT (id) DO NOTHING;

-- 3. Service Catalog
INSERT INTO public.service_catalog (id, title, category, description, base_price, estimated_hours, is_active)
VALUES
    ('c0000000-0000-0000-0000-000000000001', 'Comprehensive RO Periodic Maintenance', 'Water Purifier', 'Complete sanitization, 3-stage filter cleaning, TDS check, pressure inspection', 499.00, 1.5, true),
    ('c0000000-0000-0000-0000-000000000002', 'Water Softener Resin Regeneration & Brine Service', 'Water Softener', 'Resin backwash, regeneration test, brine tank refill, hardness test', 850.00, 2.0, true),
    ('c0000000-0000-0000-0000-000000000003', 'RO Membrane Replacement Service', 'Water Purifier', 'Removal of old membrane, flush housing, install 80 GPD membrane and flow restrictor', 650.00, 1.0, true),
    ('c0000000-0000-0000-0000-000000000004', 'New Unit Installation & Wall Mount', 'Installation', 'Standard installation with pre-filter, diverter valve, inlet plumbing and electrical setup', 799.00, 2.5, true)
ON CONFLICT (id) DO NOTHING;

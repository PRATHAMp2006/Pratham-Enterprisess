# Pratham Enterprises – PostgreSQL / Supabase Database Architecture

## Overview
This document specifies the PostgreSQL relational database schema for the **Pratham Enterprises Service Management System**. The system is built on Supabase, featuring PostgreSQL 15+, Row Level Security (RLS), custom composite types, and automated triggers.

---

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    profiles ||--o| customer_profiles : "1-to-1"
    profiles ||--o| technician_profiles : "1-to-1"
    profiles ||--o| staff_details : "1-to-1"
    profiles ||--o{ notifications : "receives"
    customer_profiles ||--o{ installed_assets : "owns"
    customer_profiles ||--o{ service_requests : "creates"
    customer_profiles ||--o{ invoices : "billed"
    customer_profiles ||--o{ amc_contracts : "holds"
    technician_profiles ||--o{ service_requests : "assigned"
    technician_profiles ||--o{ attendances : "logs"
    technician_profiles ||--o{ technician_assignments : "tracked"
    products ||--o{ installed_assets : "installs"
    installed_assets ||--o{ amc_contracts : "covered by"
    installed_assets ||--o{ service_schedules : "scheduled"
    service_requests ||--o| service_reports : "yields"
    invoices ||--o{ invoice_items : "contains"
    invoices ||--o{ payment_records : "settled by"
```

---

## Enumerations & Types

| Enum Name | Allowed Values | Purpose |
|---|---|---|
| `user_role` | `ADMIN`, `CRM`, `MANAGER`, `TECHNICIAN`, `CUSTOMER` | Role-based authorization |
| `request_status` | `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` | Service call lifecycle |
| `asset_status` | `ACTIVE`, `INACTIVE`, `UNDER_MAINTENANCE`, `DECOMMISSIONED` | Physical unit operating status |
| `amc_status` | `ACTIVE`, `EXPIRED`, `CANCELLED`, `PENDING_RENEWAL`, `RENEWED` | AMC lifecycle |
| `invoice_status` | `UNPAID`, `PAID`, `CANCELLED` | Billing settlement status |
| `tech_availability` | `AVAILABLE`, `ON_JOB`, `ON_LEAVE`, `OFF_DUTY` | Real-time technician state |

---

## Tables Specification

### 1. `profiles`
Primary user profile tied directly to `auth.users`.
- `id` (UUID, PK): References `auth.users(id) ON DELETE CASCADE`.
- `email` (TEXT, UNIQUE, NOT NULL): User email.
- `name` (TEXT, NOT NULL): Full name.
- `phone` (TEXT, UNIQUE): Primary contact number.
- `role` (`user_role`, NOT NULL, DEFAULT `'CUSTOMER'`).
- `avatar_url` (TEXT): Profile photo.
- Staff metadata: `aadhar_number`, `blood_group`, `home_address`, `permanent_address`, `personal_email`, `personal_phone`.
- Timestamps: `created_at`, `updated_at`.

### 2. `customer_profiles`
Specialized entity for service clients.
- `id` (UUID, PK): Default `gen_random_uuid()`.
- `user_id` (UUID, UNIQUE): References `profiles(id)`.
- `customer_id` (TEXT, UNIQUE): Human-readable customer code (e.g. `CUST-1001`).
- `address` (TEXT, NOT NULL): Default installation location.
- `city` (TEXT, NOT NULL, DEFAULT `'Mysore'`).
- `pincode` (TEXT): Postal code.

### 3. `technician_profiles`
Field technician records.
- `id` (UUID, PK): Default `gen_random_uuid()`.
- `user_id` (UUID, UNIQUE): References `profiles(id)`.
- `technician_id` (TEXT, UNIQUE): Human-readable code (e.g. `TECH-001`).
- `photo_url` (TEXT): Badge / avatar.
- `availability_status` (`tech_availability`, DEFAULT `'AVAILABLE'`).
- `skills` (TEXT[]): Service competencies (RO, Softeners, Plumbing, etc.).

### 4. `products`
Inventory catalog for water purifiers, softeners, filter cartridges, and replacement components.
- `id` (UUID, PK).
- `type` (TEXT, DEFAULT `'PRODUCT'`): `'PRODUCT'` or `'SERVICE'`.
- `name` (TEXT, NOT NULL).
- `description` (TEXT).
- `price` (NUMERIC(12,2), NOT NULL, CHECK `price >= 0`).
- `stock` (INT, NOT NULL, CHECK `stock >= 0`).
- `is_active` (BOOLEAN, DEFAULT `true`).
- `image_url` (TEXT).

### 5. `service_catalog`
Standard billable service offerings.
- `id` (UUID, PK).
- `title` (TEXT, NOT NULL).
- `category` (TEXT, NOT NULL): E.g. `Water Purifier`, `Water Softener`, `Installation`.
- `base_price` (NUMERIC(12,2), CHECK `base_price >= 0`).
- `estimated_hours` (NUMERIC(4,1), DEFAULT `1.0`).
- `is_active` (BOOLEAN, DEFAULT `true`).

### 6. `installed_assets`
Specific equipment installed on customer premises.
- `id` (UUID, PK).
- `customer_id` (TEXT, FK): References `customer_profiles(customer_id)`.
- `product_id` (UUID, FK, NULLABLE): References `products(id)`.
- `model_name` (TEXT, NOT NULL).
- `serial_number` (TEXT, UNIQUE, NULLABLE).
- `installation_date` (TIMESTAMPTZ, DEFAULT `now()`).
- `warranty_start_date` / `warranty_end_date` (TIMESTAMPTZ).
- `installation_address` (TEXT, NOT NULL).
- `installation_notes` (TEXT).
- `status` (`asset_status`, DEFAULT `'ACTIVE'`).
- `installed_by_tech_id` (TEXT, FK): References `technician_profiles(technician_id)`.

### 7. `amc_contracts`
Annual Maintenance Contracts linked to installed assets.
- `id` (UUID, PK).
- `contract_number` (TEXT, UNIQUE, NOT NULL).
- `customer_id` (TEXT, FK): References `customer_profiles(customer_id)`.
- `installed_asset_id` (UUID, FK): References `installed_assets(id)`.
- `start_date` / `end_date` (TIMESTAMPTZ, NOT NULL).
- `contract_amount` (NUMERIC(12,2), CHECK `contract_amount >= 0`).
- `included_visits` (INT, DEFAULT `4`).
- `completed_visits` (INT, DEFAULT `0`).
- `status` (`amc_status`, DEFAULT `'ACTIVE'`).
- `renewal_status` (TEXT, DEFAULT `'NONE'`).

### 8. `service_requests`
Primary service dispatch calls.
- `id` (UUID, PK).
- `customer_id` (TEXT, FK): References `customer_profiles(customer_id)`.
- `description` (TEXT, NOT NULL).
- `status` (`request_status`, DEFAULT `'PENDING'`).
- `assigned_tech_id` (TEXT, FK): References `technician_profiles(technician_id)`.
- `scheduled_date` (TIMESTAMPTZ).
- `notes` (TEXT).
- `otp_display` (TEXT): 4-digit verification code.
- `otp_attempts` (INT, DEFAULT `0`).
- `installed_asset_id` (UUID, FK, NULLABLE): References `installed_assets(id)`.

### 9. `service_reports`
Completion reports submitted upon OTP verification.
- `id` (UUID, PK).
- `request_id` (UUID, UNIQUE, FK): References `service_requests(id)`.
- `before_image_url` / `after_image_url` (TEXT).
- `notes` (TEXT).
- `parts_replaced` (TEXT).
- `customer_signature` (TEXT, base64 or storage URL).
- `rating` (INT, CHECK `rating BETWEEN 1 AND 5`).
- `feedback` (TEXT).

### 10. `invoices` & `invoice_items`
Indian GST-compliant tax invoicing.
- `invoices`: `id`, `invoice_number`, `customer_id`, `subtotal`, `discount`, `gst_rate` (18.00), `gst_amount`, `total_amount`, `status`, `pdf_url`.
- `invoice_items`: `id`, `invoice_id`, `description`, `quantity`, `unit_price`, `amount`, `item_type`.
- `payment_records`: `id`, `invoice_id`, `amount`, `payment_date`, `payment_mode` (`UPI`, `CASH`, `CARD`, `NETBANKING`), `transaction_ref`.

### 11. `attendances` & `technician_availability_logs`
Field operations monitoring.
- `attendances`: `id`, `technician_id`, `date`, `check_in`, `check_out`, `location`, `notes`. Enforces `UNIQUE (technician_id, date)`.
- `technician_availability_logs`: Audit trail of duty status changes.

### 12. `notifications`
In-app messaging and alert channel.
- `id`, `user_id`, `title`, `message`, `type`, `link`, `is_read`, `created_at`.

### 13. `company_settings`
Configurable business profile.
- Company Name, GSTIN (`29ABCDE1234F1Z5`), Contact Email, Phone, Address, Default GST rate (18.00%).


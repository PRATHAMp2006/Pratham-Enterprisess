import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key';

export const isPlaceholderSupabase = supabaseUrl.includes('placeholder.supabase.co');

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type UserRole = 'ADMIN' | 'CRM' | 'MANAGER' | 'TECHNICIAN' | 'CUSTOMER';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  avatar_url?: string | null;
  aadhar_number?: string | null;
  blood_group?: string | null;
  home_address?: string | null;
  permanent_address?: string | null;
  personal_email?: string | null;
  personal_phone?: string | null;
  created_at: string;
  updated_at: string;
  customer_profiles?: {
    customer_id: string;
    address: string;
    city: string;
    pincode: string;
  }[];
  technician_profiles?: {
    technician_id: string;
    availability_status: string;
    skills?: string[];
  }[];
}


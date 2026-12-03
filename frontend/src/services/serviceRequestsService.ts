import { supabase } from '../lib/supabase';

export interface ServiceRequest {
  id: string;
  customer_id: string;
  description: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  assigned_tech_id?: string | null;
  scheduled_date?: string | null;
  notes?: string | null;
  otp_display?: string | null;
  installed_asset_id?: string | null;
  created_at: string;
  customer_profiles?: {
    customer_id: string;
    address: string;
    city: string;
    profiles?: {
      name: string;
      email: string;
      phone?: string | null;
    };
  };
  technician_profiles?: {
    technician_id: string;
    availability_status: string;
    profiles?: {
      name: string;
      phone?: string | null;
    };
  };
  service_reports?: {
    id: string;
    status: string;
    notes?: string | null;
    before_image_url?: string | null;
    after_image_url?: string | null;
    next_service_date?: string | null;
    rating?: number | null;
    feedback?: string | null;
    parts_replaced?: string | null;
    customer_signature?: string | null;
  }[];
}

export const serviceRequestsService = {
  async getAll(): Promise<ServiceRequest[]> {
    const { data, error } = await supabase
      .from('service_requests')
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone)),
        technician_profiles(technician_id, availability_status, profiles(name, phone)),
        service_reports(*)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as ServiceRequest[];
  },

  async getCustomerRequests(customerId: string): Promise<ServiceRequest[]> {
    const { data, error } = await supabase
      .from('service_requests')
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone)),
        technician_profiles(technician_id, availability_status, profiles(name, phone)),
        service_reports(*)
      `)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as ServiceRequest[];
  },

  async getTechnicianJobs(technicianId: string): Promise<ServiceRequest[]> {
    const { data, error } = await supabase
      .from('service_requests')
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone)),
        service_reports(*)
      `)
      .eq('assigned_tech_id', technicianId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as ServiceRequest[];
  },

  async create(payload: { customer_id: string; description: string; scheduled_date?: string; installed_asset_id?: string }): Promise<ServiceRequest> {
    // Security: Request begins as PENDING. OTP is generated server-side upon assignment.
    const { data, error } = await supabase
      .from('service_requests')
      .insert({
        customer_id: payload.customer_id,
        description: payload.description,
        scheduled_date: payload.scheduled_date ? new Date(payload.scheduled_date).toISOString() : null,
        installed_asset_id: payload.installed_asset_id || null,
        status: 'PENDING',
      })
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone))
      `)
      .single();

    if (error) throw error;
    return data as unknown as ServiceRequest;
  },

  async assignTechnician(requestId: string, technicianId: string, scheduledDate?: string, notes?: string) {
    // Security: Invokes privileged server-side Edge Function for technician assignment and secure OTP generation
    const { data, error } = await supabase.functions.invoke('assign-technician', {
      body: {
        requestId,
        technicianId,
        scheduledDate,
        notes,
      },
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data.request;
  },

  async startJob(requestId: string) {
    // Technician starts job
    const { data, error } = await supabase
      .from('service_requests')
      .update({
        status: 'IN_PROGRESS',
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async completeWithOtp(payload: {
    requestId: string;
    otp: string;
    notes?: string;
    beforeImageUrl?: string;
    afterImageUrl?: string;
    partsReplaced?: string;
    customerSignature?: string;
  }) {
    // Security: Invokes privileged Edge Function for atomic verification, attempt limiting, and job completion
    const { data, error } = await supabase.functions.invoke('verify-otp-complete', {
      body: payload,
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data;
  },

  async submitFeedback(requestId: string, rating: number, feedback: string) {
    const { data, error } = await supabase
      .from('service_reports')
      .update({
        rating,
        feedback,
        updated_at: new Date().toISOString(),
      })
      .eq('request_id', requestId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },
};

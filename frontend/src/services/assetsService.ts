import { supabase } from '../lib/supabase';

export interface InstalledAsset {
  id: string;
  customer_id: string;
  product_id?: string | null;
  model_name: string;
  serial_number?: string | null;
  installation_date: string;
  warranty_start_date?: string | null;
  warranty_end_date?: string | null;
  installation_address: string;
  installation_notes?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'UNDER_MAINTENANCE' | 'DECOMMISSIONED';
  installed_by_tech_id?: string | null;
  created_at: string;
  products?: {
    name: string;
    type: string;
    price: number;
  };
  customer_profiles?: {
    customer_id: string;
    address: string;
    profiles?: {
      name: string;
      email: string;
      phone?: string | null;
    };
  };
  amc_contracts?: AmcContract[];
  service_schedules?: ServiceSchedule[];
}

export interface AmcContract {
  id: string;
  contract_number: string;
  customer_id: string;
  installed_asset_id: string;
  start_date: string;
  end_date: string;
  contract_amount: number;
  included_visits: number;
  completed_visits: number;
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'PENDING_RENEWAL' | 'RENEWED';
  renewal_status: string;
  renewal_notes?: string | null;
  created_at: string;
  installed_assets?: {
    model_name: string;
    serial_number?: string | null;
    installation_address?: string | null;
  };
  customer_profiles?: {
    customer_id: string;
    address: string;
    profiles?: {
      name: string;
      email: string;
      phone?: string | null;
    };
  };
}

export interface ServiceSchedule {
  id: string;
  installed_asset_id: string;
  amc_contract_id?: string | null;
  customer_id: string;
  assigned_tech_id?: string | null;
  due_date: string;
  status: string;
  service_type: string;
  notes?: string | null;
  installed_assets?: {
    model_name: string;
    serial_number?: string | null;
  };
  customer_profiles?: {
    customer_id: string;
    address: string;
    profiles?: {
      name: string;
      phone?: string | null;
    };
  };
  technician_profiles?: {
    technician_id: string;
    profiles?: {
      name: string;
      phone?: string | null;
    };
  };
}

export const assetsService = {
  async getAll(): Promise<InstalledAsset[]> {
    const { data, error } = await supabase
      .from('installed_assets')
      .select(`
        *,
        products(name, type, price),
        customer_profiles(customer_id, address, profiles(name, email, phone)),
        amc_contracts(*),
        service_schedules(*)
      `)
      .order('installation_date', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as InstalledAsset[];
  },

  async getById(id: string): Promise<InstalledAsset | null> {
    const { data, error } = await supabase
      .from('installed_assets')
      .select(`
        *,
        products(name, type, price),
        customer_profiles(customer_id, address, profiles(name, email, phone)),
        amc_contracts(*),
        service_schedules(*)
      `)
      .eq('id', id)
      .single();

    if (error) throw error;
    return data as unknown as InstalledAsset;
  },

  async getByCustomerId(customerId: string): Promise<InstalledAsset[]> {
    const { data, error } = await supabase
      .from('installed_assets')
      .select(`
        *,
        products(name, type, price),
        amc_contracts(*),
        service_schedules(*)
      `)
      .eq('customer_id', customerId)
      .order('installation_date', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as InstalledAsset[];
  },

  async create(payload: Partial<InstalledAsset>): Promise<InstalledAsset> {
    const { data, error } = await supabase
      .from('installed_assets')
      .insert({
        customer_id: payload.customer_id,
        product_id: payload.product_id || null,
        model_name: payload.model_name,
        serial_number: payload.serial_number || null,
        installation_date: payload.installation_date || new Date().toISOString(),
        warranty_start_date: payload.warranty_start_date || payload.installation_date || new Date().toISOString(),
        warranty_end_date: payload.warranty_end_date || null,
        installation_address: payload.installation_address,
        installation_notes: payload.installation_notes || null,
        status: payload.status || 'ACTIVE',
        installed_by_tech_id: payload.installed_by_tech_id || null,
      })
      .select()
      .single();

    if (error) throw error;
    return data as unknown as InstalledAsset;
  },

  async update(id: string, payload: Partial<InstalledAsset>) {
    const { data, error } = await supabase
      .from('installed_assets')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async createAmcContract(payload: {
    customer_id: string;
    installed_asset_id: string;
    start_date: string;
    end_date: string;
    contract_amount: number;
    included_visits?: number;
  }) {
    const contractNumber = `AMC-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
    const { data, error } = await supabase
      .from('amc_contracts')
      .insert({
        contract_number: contractNumber,
        customer_id: payload.customer_id,
        installed_asset_id: payload.installed_asset_id,
        start_date: payload.start_date,
        end_date: payload.end_date,
        contract_amount: payload.contract_amount,
        included_visits: payload.included_visits || 4,
        completed_visits: 0,
        status: 'ACTIVE',
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getAllAmcContracts(): Promise<AmcContract[]> {
    const { data, error } = await supabase
      .from('amc_contracts')
      .select(`
        *,
        installed_assets(model_name, serial_number, installation_address),
        customer_profiles(customer_id, address, profiles(name, email, phone))
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as AmcContract[];
  },

  async updateAmcContract(id: string, payload: Partial<AmcContract>) {
    const { data, error } = await supabase
      .from('amc_contracts')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async renewAmcContract(id: string, newEndDate: string, contractAmount: number) {
    // 1. Fetch current contract details
    const { data: oldContract, error: fetchErr } = await supabase
      .from('amc_contracts')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !oldContract) throw fetchErr || new Error('Original contract not found');

    // 2. Mark existing contract as RENEWED to preserve audit history
    await supabase
      .from('amc_contracts')
      .update({
        renewal_status: 'RENEWED',
        status: 'RENEWED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    // 3. Create new renewed contract linked through previous_contract_id
    const renewalNum = `${oldContract.contract_number}-R${Date.now().toString().slice(-4)}`;
    const { data: newContract, error: insertErr } = await supabase
      .from('amc_contracts')
      .insert({
        contract_number: renewalNum,
        customer_id: oldContract.customer_id,
        installed_asset_id: oldContract.installed_asset_id,
        start_date: oldContract.end_date,
        end_date: newEndDate,
        contract_amount: contractAmount,
        included_visits: oldContract.included_visits || 4,
        completed_visits: 0,
        status: 'ACTIVE',
        renewal_status: 'NONE',
        previous_contract_id: oldContract.id,
      })
      .select()
      .single();

    if (insertErr) throw insertErr;
    return newContract;
  },

  async cancelAmcContract(id: string, reason: string) {
    const { data, error } = await supabase
      .from('amc_contracts')
      .update({
        status: 'CANCELLED',
        renewal_notes: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getAllServiceSchedules(): Promise<ServiceSchedule[]> {
    const { data, error } = await supabase
      .from('service_schedules')
      .select(`
        *,
        installed_assets(model_name, serial_number),
        customer_profiles(customer_id, address, profiles(name, phone)),
        technician_profiles(technician_id, profiles(name, phone))
      `)
      .order('due_date', { ascending: true });

    if (error) throw error;
    return (data || []) as unknown as ServiceSchedule[];
  },

  async createServiceSchedule(payload: {
    installed_asset_id: string;
    customer_id: string;
    due_date: string;
    assigned_tech_id?: string;
    amc_contract_id?: string;
    service_type?: string;
    notes?: string;
  }) {
    const { data, error } = await supabase
      .from('service_schedules')
      .insert({
        installed_asset_id: payload.installed_asset_id,
        customer_id: payload.customer_id,
        due_date: payload.due_date,
        assigned_tech_id: payload.assigned_tech_id || null,
        amc_contract_id: payload.amc_contract_id || null,
        service_type: payload.service_type || 'PERIODIC_MAINTENANCE',
        notes: payload.notes || null,
        status: 'SCHEDULED',
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async assignScheduleTechnician(scheduleId: string, technicianId: string) {
    const { data, error } = await supabase
      .from('service_schedules')
      .update({
        assigned_tech_id: technicianId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', scheduleId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async completeSchedule(scheduleId: string, notes?: string) {
    const { data: schedule, error: fetchErr } = await supabase
      .from('service_schedules')
      .select('*')
      .eq('id', scheduleId)
      .single();

    if (fetchErr || !schedule) throw fetchErr || new Error('Schedule not found');

    const { data, error } = await supabase
      .from('service_schedules')
      .update({
        status: 'COMPLETED',
        notes: notes || schedule.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', scheduleId)
      .select()
      .single();

    if (error) throw error;

    // If linked to AMC contract, increment completed_visits
    if (schedule.amc_contract_id) {
      const { data: amc } = await supabase
        .from('amc_contracts')
        .select('completed_visits, included_visits')
        .eq('id', schedule.amc_contract_id)
        .single();

      if (amc) {
        await supabase
          .from('amc_contracts')
          .update({
            completed_visits: (amc.completed_visits || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', schedule.amc_contract_id);
      }
    }

    return data;
  },

  async updateServiceSchedule(id: string, payload: Partial<ServiceSchedule>) {
    const { data, error } = await supabase
      .from('service_schedules')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },
};


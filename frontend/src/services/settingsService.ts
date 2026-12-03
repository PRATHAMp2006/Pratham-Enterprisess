import { supabase } from '../lib/supabase';

export interface CompanySettings {
  id: string;
  company_name: string;
  tagline?: string | null;
  gstin: string;
  email: string;
  phone: string;
  address: string;
  pincode: string;
  default_gst_rate: number;
}

export const settingsService = {
  async getSettings(): Promise<CompanySettings | null> {
    const { data, error } = await supabase
      .from('company_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data as CompanySettings | null;
  },

  async updateSettings(id: string, payload: Partial<CompanySettings>): Promise<CompanySettings> {
    const { data, error } = await supabase
      .from('company_settings')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as CompanySettings;
  },
};


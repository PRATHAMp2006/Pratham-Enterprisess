import { supabase } from '../lib/supabase';

export interface AttendanceRecord {
  id: string;
  technician_id: string;
  date: string;
  check_in?: string | null;
  check_out?: string | null;
  location?: string | null;
  notes?: string | null;
  technician_profiles?: {
    technician_id: string;
    profiles?: {
      name: string;
    };
  };
}

// Business timezone: Asia/Kolkata
export const getKolkataDateString = (date: Date = new Date()): string => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
};

export const calculateWorkingHours = (checkIn?: string | null, checkOut?: string | null): string => {
  if (!checkIn) return '-';
  const start = new Date(checkIn).getTime();
  const end = checkOut ? new Date(checkOut).getTime() : Date.now();
  const diffMs = Math.max(0, end - start);
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${minutes}m`;
};

export const technicianService = {
  async getTodayAttendance(technicianId: string): Promise<AttendanceRecord | null> {
    const today = getKolkataDateString();
    const { data, error } = await supabase
      .from('attendances')
      .select('*')
      .eq('technician_id', technicianId)
      .eq('date', today)
      .maybeSingle();

    if (error) throw error;
    return data as AttendanceRecord | null;
  },

  async getAttendanceHistory(technicianId?: string): Promise<AttendanceRecord[]> {
    let query = supabase
      .from('attendances')
      .select(`
        *,
        technician_profiles(technician_id, profiles(name))
      `)
      .order('date', { ascending: false });

    if (technicianId) {
      query = query.eq('technician_id', technicianId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as unknown as AttendanceRecord[];
  },

  async checkIn(_technicianId?: string, location?: string): Promise<AttendanceRecord> {
    // Security: Invokes atomic database procedure enforcing Asia/Kolkata date,
    // duplicate prevention, and availability updates
    const { data, error } = await supabase.rpc('record_technician_check_in', {
      p_location: location || 'Mysore Service Region',
    });

    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Check-in failed');
    }

    return (data?.data || data) as AttendanceRecord;
  },

  async checkOut(_technicianId?: string, notes?: string): Promise<AttendanceRecord> {
    // Security: Invokes atomic database procedure enforcing check-in prerequisite
    // and immutable timestamps
    const { data, error } = await supabase.rpc('record_technician_check_out', {
      p_notes: notes || null,
    });

    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Check-out failed');
    }

    return (data?.data || data) as AttendanceRecord;
  },

  async updateAvailability(technicianId: string, status: 'AVAILABLE' | 'ON_JOB' | 'ON_LEAVE' | 'OFF_DUTY', reason?: string) {
    const { error: logErr } = await supabase
      .from('technician_availability_logs')
      .insert({
        technician_id: technicianId,
        status,
        reason: reason || null,
      });

    if (logErr) console.warn('Could not log availability transition:', logErr.message);

    const { error } = await supabase
      .from('technician_profiles')
      .update({ availability_status: status })
      .eq('technician_id', technicianId);

    if (error) throw error;
  },
};

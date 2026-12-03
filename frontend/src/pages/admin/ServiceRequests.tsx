import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { serviceRequestsService, ServiceRequest } from '../../services/serviceRequestsService';
import { useAuthStore } from '../../store/authStore';
import { Search, Wrench, Clock, CheckCircle, AlertCircle, Loader2, X } from 'lucide-react';

interface TechOption {
  technician_id: string;
  availability_status: string;
  profiles: {
    name: string;
    phone?: string | null;
  };
}

export default function ServiceRequests() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM';

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [technicians, setTechnicians] = useState<TechOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');

  // Assign Technician Modal State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedTechnicianId, setSelectedTechnicianId] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignError, setAssignError] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [reqData, techRes] = await Promise.all([
        serviceRequestsService.getAll(),
        supabase
          .from('technician_profiles')
          .select(`
            technician_id,
            availability_status,
            profiles(name, phone)
          `),
      ]);
      setRequests(reqData);
      setTechnicians((techRes.data || []) as unknown as TechOption[]);
    } catch (error) {
      console.error('Failed to fetch service requests:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAssignClick = (requestId: string) => {
    setSelectedRequestId(requestId);
    setSelectedTechnicianId('');
    setScheduledDate('');
    setAssignNotes('');
    setAssignError('');
    setIsAssignModalOpen(true);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequestId || !selectedTechnicianId) return;

    setIsSubmitting(true);
    setAssignError('');

    try {
      await serviceRequestsService.assignTechnician(
        selectedRequestId,
        selectedTechnicianId,
        scheduledDate || undefined,
        assignNotes || undefined
      );

      await fetchData();
      setIsAssignModalOpen(false);
    } catch (error: any) {
      setAssignError(error.message || 'Failed to assign technician.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredRequests = requests.filter((req) => {
    const matchesStatus = statusFilter === 'ALL' || req.status === statusFilter;
    const term = searchTerm.toLowerCase();
    const desc = req.description?.toLowerCase() || '';
    const custName = req.customer_profiles?.profiles?.name?.toLowerCase() || '';
    const custId = req.customer_id?.toLowerCase() || '';
    return matchesStatus && (desc.includes(term) || custName.includes(term) || custId.includes(term));
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800"><CheckCircle className="w-3 h-3 mr-1" /> Completed</span>;
      case 'IN_PROGRESS':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800"><Wrench className="w-3 h-3 mr-1" /> In Progress</span>;
      default:
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800"><Clock className="w-3 h-3 mr-1" /> Pending</span>;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Service Requests</h1>
          <p className="text-muted-foreground mt-1">Review incoming service calls, assign technicians, and track progress.</p>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by issue description or client..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto overflow-x-auto">
          {(['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                statusFilter === st
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Requests Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No service requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Issue Description</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Assigned Tech</th>
                  <th className="px-6 py-3">Verification OTP</th>
                  {isAdmin && <th className="px-6 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">
                        {req.customer_profiles?.profiles?.name || req.customer_id}
                      </div>
                      <div className="text-xs text-muted-foreground">{req.customer_profiles?.address || 'Mysore'}</div>
                      {req.customer_profiles?.profiles?.phone && (
                        <div className="text-[11px] text-muted-foreground font-mono">{req.customer_profiles.profiles.phone}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 max-w-sm">
                      <p className="font-medium text-foreground text-xs line-clamp-2">{req.description}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Received: {new Date(req.created_at).toLocaleDateString()}
                      </p>
                    </td>
                    <td className="px-6 py-4">{getStatusBadge(req.status)}</td>
                    <td className="px-6 py-4 text-xs">
                      {req.technician_profiles ? (
                        <div>
                          <div className="font-medium text-foreground">
                            {req.technician_profiles.profiles?.name || req.assigned_tech_id}
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono">{req.assigned_tech_id}</div>
                        </div>
                      ) : (
                        <span className="text-amber-600 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {req.otp_display ? (
                        <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                          {req.otp_display}
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">--</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 text-right">
                        {req.status === 'PENDING' && (
                          <button
                            onClick={() => handleAssignClick(req.id)}
                            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
                          >
                            Assign Tech
                          </button>
                        )}
                        {req.status === 'IN_PROGRESS' && (
                          <button
                            onClick={() => handleAssignClick(req.id)}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border border-input hover:bg-muted"
                          >
                            Reassign
                          </button>
                        )}
                        {req.status === 'COMPLETED' && (
                          <span className="text-xs text-green-600 font-medium">Closed</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign Modal */}
      {isAssignModalOpen && selectedRequestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Assign Field Technician</h2>
              <button onClick={() => setIsAssignModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {assignError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{assignError}</span>
              </div>
            )}

            <form onSubmit={handleAssignSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Select Available Technician <span className="text-destructive">*</span>
                </label>
                <select
                  required
                  value={selectedTechnicianId}
                  onChange={(e) => setSelectedTechnicianId(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                >
                  <option value="">-- Choose technician --</option>
                  {technicians.map((t) => (
                    <option key={t.technician_id} value={t.technician_id}>
                      {t.profiles?.name || t.technician_id} ({t.availability_status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Scheduled Appointment Date</label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Instructions for Technician</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Check water pressure before opening RO unit, customer requested morning call..."
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

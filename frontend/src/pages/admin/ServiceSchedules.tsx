import React, { useState, useEffect } from 'react';
import { assetsService, ServiceSchedule, InstalledAsset } from '../../services/assetsService';
import { 
  Search, 
  Plus, 
  Loader2, 
  X, 
  AlertCircle,
  CheckCircle2
} from 'lucide-react';

export default function ServiceSchedules() {
  const [schedules, setSchedules] = useState<ServiceSchedule[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [serviceType, setServiceType] = useState('PERIODIC_MAINTENANCE');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [scheduleList, assetList] = await Promise.all([
        assetsService.getAllServiceSchedules(),
        assetsService.getAll(),
      ]);
      setSchedules(scheduleList);
      setAssets(assetList);
    } catch (err: any) {
      console.error('Failed to load service schedules:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAssetSelect = (assetId: string) => {
    setSelectedAssetId(assetId);
    const asset = assets.find((a) => a.id === assetId);
    if (asset) {
      setCustomerId(asset.customer_id);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssetId || !customerId) {
      setFormError('Please select equipment.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      await assetsService.createServiceSchedule({
        installed_asset_id: selectedAssetId,
        customer_id: customerId,
        due_date: new Date(dueDate).toISOString(),
        service_type: serviceType,
        notes: notes || undefined,
      });
      await loadData();
      setIsCreateOpen(false);
      setSelectedAssetId('');
      setNotes('');
    } catch (err: any) {
      setFormError(err.message || 'Failed to schedule service');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkComplete = async (scheduleId: string) => {
    try {
      await assetsService.completeSchedule(scheduleId, 'Completed via dispatch console');
      await loadData();
    } catch (err: any) {
      console.error('Failed to complete schedule:', err);
      alert(err.message || 'Failed to complete visit schedule');
    }
  };

  const filteredSchedules = schedules.filter((s) => {
    const matchSearch =
      s.customer_id.toLowerCase().includes(search.toLowerCase()) ||
      s.installed_assets?.model_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.service_type.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Service Scheduling & Preventive Visits</h1>
          <p className="text-muted-foreground mt-1">
            Track planned periodic maintenance visits, AMC schedules, and water filter replacements.
          </p>
        </div>
        <button
          onClick={() => {
            setFormError('');
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center px-4 py-2 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:bg-primary/90 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="h-4 w-4 mr-2" /> Schedule Visit
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by customer ID, equipment model, or service type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-card border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="ALL">All Statuses</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="COMPLETED">Completed</option>
          <option value="OVERDUE">Overdue</option>
        </select>
      </div>

      {/* Schedules Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground text-sm">
            No service visits scheduled matching criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Due Date</th>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Equipment</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Notes</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredSchedules.map((item) => {
                  const isOverdue =
                    item.status === 'SCHEDULED' && new Date(item.due_date) < new Date();
                  return (
                    <tr key={item.id} className="hover:bg-muted/20">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-foreground">
                          {new Date(item.due_date).toLocaleDateString()}
                        </div>
                        {isOverdue && (
                          <span className="text-[10px] text-destructive font-bold uppercase">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-foreground">
                          {item.customer_profiles?.profiles?.name || item.customer_id}
                        </div>
                        <div className="text-xs text-muted-foreground">{item.customer_id}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-foreground">
                          {item.installed_assets?.model_name || 'RO Purifier'}
                        </div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {item.installed_assets?.serial_number || 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-foreground">
                          {item.service_type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">
                        {item.notes || '--'}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                            item.status === 'COMPLETED'
                              ? 'bg-green-100 text-green-800'
                              : isOverdue
                              ? 'bg-red-100 text-red-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {item.status === 'SCHEDULED' && (
                          <button
                            onClick={() => handleMarkComplete(item.id)}
                            className="inline-flex items-center text-xs font-semibold text-primary hover:underline"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Done
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Schedule Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center p-5 border-b border-border">
              <h2 className="font-bold text-foreground">Schedule Preventive Service Visit</h2>
              <button onClick={() => setIsCreateOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-destructive/10 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Select Installed Equipment</label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => handleAssetSelect(e.target.value)}
                  className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">-- Choose Equipment --</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.model_name} ({asset.serial_number || 'No S/N'}) - {asset.customer_profiles?.profiles?.name || asset.customer_id}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Service Type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                  >
                    <option value="PERIODIC_MAINTENANCE">Periodic Maintenance</option>
                    <option value="FILTER_REPLACEMENT">Filter Replacement</option>
                    <option value="RESIN_REGENERATION">Resin Regeneration</option>
                    <option value="MEMBRANE_FLUSH">Membrane Flush</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Instructions / Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                  rows={3}
                  placeholder="e.g. Inspect sediment pre-filter, TDS test, check water softener hardness"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 border border-border text-xs font-semibold rounded-xl hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? 'Scheduling...' : 'Confirm Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

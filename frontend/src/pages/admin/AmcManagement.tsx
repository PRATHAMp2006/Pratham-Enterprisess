import React, { useState, useEffect } from 'react';
import { assetsService, AmcContract, InstalledAsset } from '../../services/assetsService';
import { 
  Search, 
  Plus, 
  Loader2, 
  X, 
  AlertCircle 
} from 'lucide-react';

export default function AmcManagement() {
  const [contracts, setContracts] = useState<AmcContract[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRenewOpen, setIsRenewOpen] = useState(false);
  const [selectedContract, setSelectedContract] = useState<AmcContract | null>(null);

  // Form State
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [contractAmount, setContractAmount] = useState('3500');
  const [includedVisits, setIncludedVisits] = useState('4');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [renewEndDate, setRenewEndDate] = useState(
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [renewAmount, setRenewAmount] = useState('3500');
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [contractList, assetList] = await Promise.all([
        assetsService.getAllAmcContracts(),
        assetsService.getAll(),
      ]);
      setContracts(contractList);
      setAssets(assetList);
    } catch (err: any) {
      console.error('Failed to load AMC contracts:', err);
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
      setFormError('Please select an installed equipment record.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      await assetsService.createAmcContract({
        customer_id: customerId,
        installed_asset_id: selectedAssetId,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        contract_amount: Number(contractAmount) || 3500,
        included_visits: Number(includedVisits) || 4,
      });
      await loadData();
      setIsCreateOpen(false);
      setSelectedAssetId('');
    } catch (err: any) {
      setFormError(err.message || 'Failed to create contract');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;

    setIsSubmitting(true);
    setFormError('');
    try {
      await assetsService.renewAmcContract(
        selectedContract.id,
        new Date(renewEndDate).toISOString(),
        Number(renewAmount) || 3500
      );
      await loadData();
      setIsRenewOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to renew contract');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;

    setIsSubmitting(true);
    try {
      await assetsService.cancelAmcContract(selectedContract.id, cancelReason || 'Customer requested termination');
      await loadData();
      setIsCancelOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to cancel contract');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredContracts = contracts.filter((c) => {
    const matchSearch =
      c.contract_number.toLowerCase().includes(search.toLowerCase()) ||
      c.customer_id.toLowerCase().includes(search.toLowerCase()) ||
      c.installed_assets?.model_name?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Annual Maintenance Contracts (AMC)</h1>
          <p className="text-muted-foreground mt-1">
            Manage customer service agreements, warranty extensions, and periodic maintenance packages.
          </p>
        </div>
        <button
          onClick={() => {
            setFormError('');
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center px-4 py-2 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:bg-primary/90 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="h-4 w-4 mr-2" /> New AMC Contract
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by contract #, customer ID, or equipment..."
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
          <option value="ACTIVE">Active</option>
          <option value="EXPIRED">Expired</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="RENEWED">Renewed</option>
        </select>
      </div>

      {/* Contracts Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredContracts.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground text-sm">
            No AMC contracts matching criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Contract #</th>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Equipment</th>
                  <th className="px-6 py-3">Validity</th>
                  <th className="px-6 py-3">Visits Done / Total</th>
                  <th className="px-6 py-3">Value</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredContracts.map((contract) => (
                  <tr key={contract.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4 font-mono font-bold text-foreground">
                      {contract.contract_number}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">
                        {contract.customer_profiles?.profiles?.name || contract.customer_id}
                      </div>
                      <div className="text-xs text-muted-foreground">{contract.customer_id}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-foreground font-medium">
                        {contract.installed_assets?.model_name || 'RO Purifier'}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {contract.installed_assets?.serial_number || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">
                      <div>Start: {new Date(contract.start_date).toLocaleDateString()}</div>
                      <div>End: {new Date(contract.end_date).toLocaleDateString()}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-foreground">{contract.completed_visits}</span> /{' '}
                      <span className="text-muted-foreground">{contract.included_visits}</span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-foreground">
                      ₹{Number(contract.contract_amount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                          contract.status === 'ACTIVE'
                            ? 'bg-green-100 text-green-800'
                            : contract.status === 'CANCELLED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {contract.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {contract.status === 'ACTIVE' && (
                        <>
                          <button
                            onClick={() => {
                              setSelectedContract(contract);
                              setRenewAmount(String(contract.contract_amount));
                              setIsRenewOpen(true);
                            }}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            Renew
                          </button>
                          <button
                            onClick={() => {
                              setSelectedContract(contract);
                              setIsCancelOpen(true);
                            }}
                            className="text-xs font-semibold text-destructive hover:underline"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center p-5 border-b border-border">
              <h2 className="font-bold text-foreground">Create New AMC Contract</h2>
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
                  <option value="">-- Choose Installed Asset --</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.model_name} ({asset.serial_number || 'No S/N'}) - {asset.customer_profiles?.profiles?.name || asset.customer_id}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Contract Amount (₹)</label>
                  <input
                    type="number"
                    value={contractAmount}
                    onChange={(e) => setContractAmount(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Included Visits</label>
                  <input
                    type="number"
                    value={includedVisits}
                    onChange={(e) => setIncludedVisits(e.target.value)}
                    className="w-full p-2.5 text-sm bg-background border border-border rounded-xl focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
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
                  {isSubmitting ? 'Creating...' : 'Create Contract'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renew Modal */}
      {isRenewOpen && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden">
            <div className="flex justify-between items-center p-5 border-b border-border">
              <h2 className="font-bold text-foreground">Renew AMC: {selectedContract.contract_number}</h2>
              <button onClick={() => setIsRenewOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRenew} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">New Expiry Date</label>
                <input
                  type="date"
                  value={renewEndDate}
                  onChange={(e) => setRenewEndDate(e.target.value)}
                  className="w-full p-2.5 text-sm bg-background border border-border rounded-xl"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Renewal Amount (₹)</label>
                <input
                  type="number"
                  value={renewAmount}
                  onChange={(e) => setRenewAmount(e.target.value)}
                  className="w-full p-2.5 text-sm bg-background border border-border rounded-xl"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRenewOpen(false)}
                  className="px-4 py-2 border border-border text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl"
                >
                  {isSubmitting ? 'Renewing...' : 'Confirm Renewal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {isCancelOpen && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden">
            <div className="flex justify-between items-center p-5 border-b border-border">
              <h2 className="font-bold text-foreground">Cancel Contract: {selectedContract.contract_number}</h2>
              <button onClick={() => setIsCancelOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCancel} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Reason for Cancellation</label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full p-2.5 text-sm bg-background border border-border rounded-xl"
                  rows={3}
                  placeholder="e.g. Relocated to another city / Customer request"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCancelOpen(false)}
                  className="px-4 py-2 border border-border text-xs font-semibold rounded-xl"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-destructive text-destructive-foreground text-xs font-semibold rounded-xl"
                >
                  {isSubmitting ? 'Cancelling...' : 'Terminate Contract'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

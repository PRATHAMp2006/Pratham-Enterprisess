import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { assetsService, InstalledAsset } from '../../services/assetsService';
import {
  ArrowLeft,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react';

export default function AssetDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [asset, setAsset] = useState<InstalledAsset | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // AMC Modal State
  const [isAmcModalOpen, setIsAmcModalOpen] = useState(false);
  const [contractAmount, setContractAmount] = useState('3500');
  const [includedVisits, setIncludedVisits] = useState('4');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [amcError, setAmcError] = useState('');

  const fetchAsset = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const data = await assetsService.getById(id);
      setAsset(data);
    } catch (error) {
      console.error('Failed to fetch asset details:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAsset();
  }, [id]);

  const handleCreateAmc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset) return;

    setIsSubmitting(true);
    setAmcError('');
    try {
      const startDate = new Date();
      const endDate = new Date();
      endDate.setFullYear(endDate.getFullYear() + 1);

      await assetsService.createAmcContract({
        customer_id: asset.customer_id,
        installed_asset_id: asset.id,
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        contract_amount: Number(contractAmount) || 3500,
        included_visits: Number(includedVisits) || 4,
      });

      await fetchAsset();
      setIsAmcModalOpen(false);
    } catch (err: any) {
      setAmcError(err.message || 'Failed to create AMC contract');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="text-center py-16 space-y-3">
        <p className="text-muted-foreground text-sm">Installed asset record could not be found.</p>
        <button
          onClick={() => navigate('/admin/installed-assets')}
          className="inline-flex items-center text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Back to Assets Registry
        </button>
      </div>
    );
  }

  const isWarrantyActive =
    asset.warranty_end_date && new Date(asset.warranty_end_date) > new Date();

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/admin/installed-assets')}
          className="p-2 rounded-xl border border-input hover:bg-muted text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{asset.model_name}</h1>
          <p className="text-xs text-muted-foreground font-mono">
            Serial: {asset.serial_number || 'N/A'} • Asset ID: {asset.id.slice(0, 8)}
          </p>
        </div>
      </div>

      {/* Overview Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-foreground">Equipment & Installation Information</h2>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-muted-foreground block">Customer</span>
              <span className="font-semibold text-foreground text-sm">
                {asset.customer_profiles?.profiles?.name || asset.customer_id}
              </span>
              <span className="text-muted-foreground block mt-0.5">{asset.customer_profiles?.address}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Equipment Status</span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800 mt-1">
                {asset.status}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Installation Date</span>
              <span className="font-medium text-foreground">
                {new Date(asset.installation_date).toLocaleDateString()}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Warranty Status</span>
              <span className={`font-semibold ${isWarrantyActive ? 'text-green-600' : 'text-slate-500'}`}>
                {isWarrantyActive
                  ? `Active till ${new Date(asset.warranty_end_date!).toLocaleDateString()}`
                  : 'Expired'}
              </span>
            </div>
          </div>

          {asset.installation_notes && (
            <div className="p-3 bg-muted/40 rounded-xl border border-border text-xs">
              <span className="font-semibold text-foreground block mb-0.5">Technician Installation Notes:</span>
              <p className="text-muted-foreground">{asset.installation_notes}</p>
            </div>
          )}
        </div>

        {/* AMC Summary Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-base font-bold text-foreground">AMC Contract</h2>
              <button
                onClick={() => {
                  setAmcError('');
                  setIsAmcModalOpen(true);
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                + Add / Renew AMC
              </button>
            </div>

            {asset.amc_contracts && asset.amc_contracts.length > 0 ? (
              <div className="space-y-3">
                {asset.amc_contracts.map((amc) => (
                  <div key={amc.id} className="p-3 rounded-xl border border-border bg-background space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-foreground">
                      <span>{amc.contract_number}</span>
                      <span className="text-green-600">₹{amc.contract_amount}</span>
                    </div>
                    <div className="text-muted-foreground">
                      Visits: {amc.completed_visits} / {amc.included_visits} Completed
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Valid: {new Date(amc.start_date).toLocaleDateString()} - {new Date(amc.end_date).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-4">No AMC contracts active for this machine.</p>
            )}
          </div>
        </div>
      </div>

      {/* AMC Modal */}
      {isAmcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Create AMC Contract</h2>
              <button onClick={() => setIsAmcModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {amcError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{amcError}</span>
              </div>
            )}

            <form onSubmit={handleCreateAmc} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Contract Amount (₹ INR)</label>
                <input
                  type="number"
                  required
                  value={contractAmount}
                  onChange={(e) => setContractAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Included Maintenance Visits</label>
                <input
                  type="number"
                  min="1"
                  max="12"
                  required
                  value={includedVisits}
                  onChange={(e) => setIncludedVisits(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAmcModalOpen(false)}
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
                  Create Contract
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

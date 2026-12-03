import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { assetsService, InstalledAsset } from '../../services/assetsService';
import { useAuthStore } from '../../store/authStore';
import {
  HardDrive,
  Search,
  Plus,
  Eye,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react';

interface CustOption {
  customer_id: string;
  address: string;
  profiles: {
    name: string;
    phone?: string | null;
  };
}

interface ProductOption {
  id: string;
  name: string;
  price: number;
}

export default function InstalledAssets() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM';

  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [customers, setCustomers] = useState<CustOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    customerId: '',
    productId: '',
    modelName: '',
    serialNumber: '',
    installationAddress: '',
    installationNotes: '',
    installationDate: new Date().toISOString().split('T')[0],
    warrantyMonths: '12',
  });
  const [formError, setFormError] = useState('');

  const fetchAssets = async () => {
    setIsLoading(true);
    try {
      const [assetList, custRes, prodRes] = await Promise.all([
        assetsService.getAll(),
        supabase.from('customer_profiles').select('customer_id, address, profiles(name, phone)'),
        supabase.from('products').select('id, name, price').eq('is_active', true),
      ]);
      setAssets(assetList);
      setCustomers((custRes.data || []) as unknown as CustOption[]);
      setProducts((prodRes.data || []) as ProductOption[]);
    } catch (error) {
      console.error('Failed to fetch installed assets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, []);

  const handleProductSelect = (prodId: string) => {
    const selected = products.find((p) => p.id === prodId);
    setFormData((prev) => ({
      ...prev,
      productId: prodId,
      modelName: selected ? selected.name : prev.modelName,
    }));
  };

  const handleCustomerSelect = (custId: string) => {
    const selected = customers.find((c) => c.customer_id === custId);
    setFormData((prev) => ({
      ...prev,
      customerId: custId,
      installationAddress: selected ? selected.address : prev.installationAddress,
    }));
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customerId || !formData.modelName || !formData.installationAddress) {
      setFormError('Customer, Model Name, and Installation Address are required.');
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      const installDate = new Date(formData.installationDate);
      const months = Number(formData.warrantyMonths) || 12;
      const warrantyEnd = new Date(installDate);
      warrantyEnd.setMonth(warrantyEnd.getMonth() + months);

      await assetsService.create({
        customer_id: formData.customerId,
        product_id: formData.productId || null,
        model_name: formData.modelName.trim(),
        serial_number: formData.serialNumber.trim() || null,
        installation_date: installDate.toISOString(),
        warranty_start_date: installDate.toISOString(),
        warranty_end_date: warrantyEnd.toISOString(),
        installation_address: formData.installationAddress.trim(),
        installation_notes: formData.installationNotes.trim() || null,
        status: 'ACTIVE',
      });

      await fetchAssets();
      setIsModalOpen(false);
      setFormData({
        customerId: '',
        productId: '',
        modelName: '',
        serialNumber: '',
        installationAddress: '',
        installationNotes: '',
        installationDate: new Date().toISOString().split('T')[0],
        warrantyMonths: '12',
      });
    } catch (error: any) {
      setFormError(error.message || 'Failed to register asset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredAssets = assets.filter((a) => {
    const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;
    const term = searchTerm.toLowerCase();
    const model = a.model_name?.toLowerCase() || '';
    const serial = a.serial_number?.toLowerCase() || '';
    const cust = a.customer_profiles?.profiles?.name?.toLowerCase() || '';
    const cid = a.customer_id?.toLowerCase() || '';
    return matchesStatus && (model.includes(term) || serial.includes(term) || cust.includes(term) || cid.includes(term));
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Installed Equipment & AMC Registry</h1>
          <p className="text-muted-foreground mt-1">
            Track customer water purifiers, serial numbers, warranty coverage, and AMC contracts.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center rounded-xl text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-10 py-2 px-4 shadow-sm"
          >
            <Plus className="mr-2 h-4 w-4" /> Register New Asset
          </button>
        )}
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by serial #, model, client..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'ACTIVE', 'UNDER_MAINTENANCE', 'INACTIVE'].map((st) => (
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

      {/* Asset Grid */}
      {isLoading ? (
        <div className="flex justify-center items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center">
          <HardDrive className="mx-auto h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No installed assets found</h3>
          <p className="text-sm text-muted-foreground mt-1">Register water purifier units to manage lifecycle and AMC.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAssets.map((asset) => {
            const isWarrantyActive =
              asset.warranty_end_date && new Date(asset.warranty_end_date) > new Date();
            const amc = asset.amc_contracts?.[0];

            return (
              <div
                key={asset.id}
                className="rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {asset.serial_number || 'No Serial'}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                        asset.status === 'ACTIVE'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {asset.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-foreground text-sm line-clamp-1">{asset.model_name}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Client: {asset.customer_profiles?.profiles?.name || asset.customer_id}
                  </p>

                  <div className="mt-4 pt-3 border-t border-border grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                        Warranty
                      </span>
                      <span className={isWarrantyActive ? 'text-green-600 font-semibold' : 'text-slate-500'}>
                        {isWarrantyActive ? 'Active' : 'Expired'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                        AMC Plan
                      </span>
                      <span className={amc ? 'text-primary font-semibold' : 'text-slate-500'}>
                        {amc ? amc.contract_number : 'None'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border flex justify-end">
                  <button
                    onClick={() => navigate(`/admin/installed-assets/${asset.id}`)}
                    className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5 mr-1" /> View Asset File
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Register Asset Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Register Installed Asset</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateAsset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Customer <span className="text-destructive">*</span>
                </label>
                <select
                  required
                  value={formData.customerId}
                  onChange={(e) => handleCustomerSelect(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c.customer_id} value={c.customer_id}>
                      {c.profiles?.name || c.customer_id} ({c.address})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Product Template (Optional)</label>
                <select
                  value={formData.productId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                >
                  <option value="">-- Select from Product Catalog or type below --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (₹{p.price})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Equipment Model Name <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pratham RO + UV + TDS Water Purifier 10L"
                  value={formData.modelName}
                  onChange={(e) => setFormData({ ...formData, modelName: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Unique Serial Number</label>
                  <input
                    type="text"
                    placeholder="e.g. PE-RO-2026-004"
                    value={formData.serialNumber}
                    onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Warranty (Months)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.warrantyMonths}
                    onChange={(e) => setFormData({ ...formData, warrantyMonths: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Installation Address</label>
                <input
                  type="text"
                  required
                  value={formData.installationAddress}
                  onChange={(e) => setFormData({ ...formData, installationAddress: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Installation & Water Quality Notes</label>
                <textarea
                  rows={2}
                  placeholder="Inlet raw TDS, membrane pressure, wall mount position..."
                  value={formData.installationNotes}
                  onChange={(e) => setFormData({ ...formData, installationNotes: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
                  Register Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

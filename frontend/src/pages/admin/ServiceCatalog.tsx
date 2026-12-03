import React, { useState, useEffect } from 'react';
import { catalogService, ServiceCatalogItem } from '../../services/catalogService';
import { useAuthStore } from '../../store/authStore';
import { Wrench, Search, Plus, Trash2, Edit, Loader2, IndianRupee, Clock, X, AlertCircle } from 'lucide-react';

export default function ServiceCatalog() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM';
  const canDelete = user?.role === 'ADMIN';

  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    category: 'Water Purifier',
    description: '',
    base_price: '',
    estimated_hours: '1.0',
    is_active: true,
  });
  const [formError, setFormError] = useState('');

  const fetchCatalog = async () => {
    setIsLoading(true);
    try {
      const data = await catalogService.getServiceCatalog();
      setServices(data);
    } catch (error: any) {
      console.error('Failed to fetch service catalog:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this service offering?')) return;

    setIsDeleting(id);
    try {
      await catalogService.deleteServiceItem(id);
      setServices(services.filter((s) => s.id !== id));
    } catch (error: any) {
      console.error('Failed to delete service:', error);
      alert(error.message || 'Failed to delete service.');
    } finally {
      setIsDeleting(null);
    }
  };

  const handleEditClick = (s: ServiceCatalogItem) => {
    setEditingId(s.id);
    setFormData({
      title: s.title,
      category: s.category,
      description: s.description || '',
      base_price: s.base_price.toString(),
      estimated_hours: s.estimated_hours ? s.estimated_hours.toString() : '1.0',
      is_active: s.is_active,
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError('');

    try {
      const payload = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        description: formData.description.trim() || null,
        base_price: Number(formData.base_price),
        estimated_hours: Number(formData.estimated_hours) || 1.0,
        is_active: formData.is_active,
      };

      if (editingId) {
        await catalogService.updateServiceItem(editingId, payload);
      } else {
        await catalogService.createServiceItem(payload);
      }

      await fetchCatalog();
      setIsModalOpen(false);
      setEditingId(null);
      setFormData({
        title: '',
        category: 'Water Purifier',
        description: '',
        base_price: '',
        estimated_hours: '1.0',
        is_active: true,
      });
    } catch (error: any) {
      setFormError(error.message || 'Failed to save service.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredServices = services.filter(
    (s) =>
      s.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Service Catalog</h1>
          <p className="text-muted-foreground mt-1">Manage standard maintenance packages, repairs, and labor rates.</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setEditingId(null);
              setFormData({
                title: '',
                category: 'Water Purifier',
                description: '',
                base_price: '',
                estimated_hours: '1.0',
                is_active: true,
              });
              setFormError('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center rounded-xl text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-10 py-2 px-4 shadow-sm"
          >
            <Plus className="mr-2 h-4 w-4" /> Add Service Offering
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search services, categories..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* Services Grid */}
      {isLoading ? (
        <div className="flex justify-center items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center">
          <Wrench className="mx-auto h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No services found</h3>
          <p className="text-sm text-muted-foreground mt-1">Create service packages to list in the catalog.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredServices.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow transition-shadow flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded">
                    {s.category}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                      s.is_active ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {s.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <h3 className="font-bold text-foreground text-sm mt-1">{s.title}</h3>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1 min-h-[32px]">
                  {s.description || 'Standard service procedure'}
                </p>

                <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Labor Charge</span>
                    <span className="text-base font-extrabold text-foreground flex items-center">
                      <IndianRupee className="h-3.5 w-3.5 mr-0.5" />
                      {Number(s.base_price).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">Est. Time</span>
                    <span className="font-bold text-foreground flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      {s.estimated_hours} hrs
                    </span>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="mt-4 pt-3 border-t border-border flex justify-end gap-2">
                  <button
                    onClick={() => handleEditClick(s)}
                    className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted"
                    title="Edit Service"
                  >
                    <Edit className="h-4 w-4" />
                  </button>
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(s.id)}
                      disabled={isDeleting === s.id}
                      className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg hover:bg-muted disabled:opacity-50"
                      title="Delete Service"
                    >
                      {isDeleting === s.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">
                {editingId ? 'Edit Service Offering' : 'Add Service Offering'}
              </h2>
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

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Service Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Comprehensive RO Periodic Maintenance"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                >
                  <option value="Water Purifier">Water Purifier</option>
                  <option value="Water Softener">Water Softener</option>
                  <option value="Installation">Installation</option>
                  <option value="Repair Visit">Repair Visit</option>
                  <option value="Filter Change">Filter Change</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Details of checklist, scope of work, warranty..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Base Price (₹ INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formData.base_price}
                    onChange={(e) => setFormData({ ...formData, base_price: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Estimated Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={formData.estimated_hours}
                    onChange={(e) => setFormData({ ...formData, estimated_hours: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isActiveService"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="rounded border-input text-primary focus:ring-primary"
                />
                <label htmlFor="isActiveService" className="text-xs text-foreground font-medium">
                  Active in service catalog
                </label>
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
                  {editingId ? 'Update Service' : 'Add to Catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

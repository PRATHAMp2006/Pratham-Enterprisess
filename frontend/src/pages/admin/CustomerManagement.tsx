import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';
import { Search, Trash2, Loader2, X, Edit2, AlertCircle } from 'lucide-react';

interface CustomerRecord {
  id: string;
  customer_id: string;
  address: string;
  city: string;
  pincode?: string | null;
  created_at: string;
  profiles: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
  };
}

export default function CustomerManagement() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM';
  const canDelete = user?.role === 'ADMIN';

  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  // Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCust, setEditingCust] = useState<CustomerRecord | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    city: 'Mysore',
    pincode: '570001',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchCustomers = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('customer_profiles')
        .select(`
          id,
          customer_id,
          address,
          city,
          pincode,
          created_at,
          profiles!inner(id, name, email, phone)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setCustomers((data || []) as unknown as CustomerRecord[]);
    } catch (error: any) {
      console.error('Failed to fetch customers:', error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleEditClick = (c: CustomerRecord) => {
    setEditingCust(c);
    setFormData({
      name: c.profiles?.name || '',
      phone: c.profiles?.phone || '',
      address: c.address || '',
      city: c.city || 'Mysore',
      pincode: c.pincode || '570001',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCust) return;

    setIsSubmitting(true);
    setFormError('');

    try {
      // 1. Update customer_profiles
      const { error: custErr } = await supabase
        .from('customer_profiles')
        .update({
          address: formData.address.trim(),
          city: formData.city.trim(),
          pincode: formData.pincode.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingCust.id);

      if (custErr) throw custErr;

      // 2. Update profiles
      const { error: profErr } = await supabase
        .from('profiles')
        .update({
          name: formData.name.trim(),
          phone: formData.phone.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingCust.profiles.id);

      if (profErr) throw profErr;

      await fetchCustomers();
      setIsModalOpen(false);
      setEditingCust(null);
    } catch (err: any) {
      setFormError(err.message || 'Failed to update customer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this customer record?')) return;
    setIsDeleting(id);
    try {
      const { error } = await supabase.from('customer_profiles').delete().eq('id', id);
      if (error) throw error;
      setCustomers(customers.filter((c) => c.id !== id));
    } catch (err: any) {
      alert(err.message || 'Failed to delete customer');
    } finally {
      setIsDeleting(null);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const term = searchTerm.toLowerCase();
    const name = c.profiles?.name?.toLowerCase() || '';
    const email = c.profiles?.email?.toLowerCase() || '';
    const cid = c.customer_id?.toLowerCase() || '';
    const addr = c.address?.toLowerCase() || '';
    return name.includes(term) || email.includes(term) || cid.includes(term) || addr.includes(term);
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Customer Accounts</h1>
          <p className="text-muted-foreground mt-1">
            Registered client accounts, installation addresses, and service histories.
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by name, ID, or address..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No customers found matching the search query.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Customer ID</th>
                  <th className="px-6 py-3">Client Name</th>
                  <th className="px-6 py-3">Contact</th>
                  <th className="px-6 py-3">Address</th>
                  <th className="px-6 py-3">Joined</th>
                  {isAdmin && <th className="px-6 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4 font-mono font-bold text-xs text-primary">{c.customer_id}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">{c.profiles?.name}</div>
                      <div className="text-xs text-muted-foreground">{c.profiles?.email}</div>
                    </td>
                    <td className="px-6 py-4 text-xs font-mono text-muted-foreground">
                      {c.profiles?.phone || 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">
                      {c.address}, {c.city}
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">
                      {new Date(c.created_at).toLocaleDateString()}
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleEditClick(c)}
                          className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted"
                          title="Edit Details"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {canDelete && (
                          <button
                            onClick={() => handleDelete(c.id)}
                            disabled={isDeleting === c.id}
                            className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg hover:bg-muted disabled:opacity-50"
                            title="Delete"
                          >
                            {isDeleting === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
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

      {/* Edit Customer Modal */}
      {isModalOpen && editingCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Edit Customer Details</h2>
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

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Installation Address</label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Pincode</label>
                  <input
                    type="text"
                    value={formData.pincode}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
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
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

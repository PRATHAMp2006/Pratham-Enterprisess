import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { billingService, Invoice } from '../../services/billingService';
import { useAuthStore } from '../../store/authStore';
import { downloadAndArchiveInvoicePdf } from '../../utils/pdfGenerator';
import { Search, FileText, Download, Loader2, Plus, CheckCircle, Clock, X, AlertCircle } from 'lucide-react';

interface CustOption {
  customer_id: string;
  address: string;
  profiles: {
    name: string;
    phone?: string | null;
  };
}

export default function Invoices() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM';

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<CustOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    customerId: '',
    description: 'Comprehensive RO Servicing & Filter Checkup',
    unitPrice: '650',
    quantity: '1',
    discount: '0',
  });
  const [formError, setFormError] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [invData, custRes] = await Promise.all([
        billingService.getAll(),
        supabase.from('customer_profiles').select('customer_id, address, profiles(name, phone)'),
      ]);
      setInvoices(invData);
      setCustomers((custRes.data || []) as unknown as CustOption[]);
    } catch (error) {
      console.error('Failed to fetch billing data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customerId) return;

    setIsSubmitting(true);
    setFormError('');

    try {
      await billingService.create({
        customerId: formData.customerId,
        items: [
          {
            description: formData.description.trim(),
            quantity: Number(formData.quantity) || 1,
            unitPrice: Number(formData.unitPrice) || 0,
            itemType: 'SERVICE',
          },
        ],
        discount: Number(formData.discount) || 0,
      });

      await fetchData();
      setIsModalOpen(false);
      setFormData({
        customerId: '',
        description: 'Comprehensive RO Servicing & Filter Checkup',
        unitPrice: '650',
        quantity: '1',
        discount: '0',
      });
    } catch (error: any) {
      setFormError(error.message || 'Failed to create invoice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkPaid = async (id: string) => {
    try {
      await billingService.markAsPaid(id, 'UPI');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to update payment status');
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    const term = searchTerm.toLowerCase();
    const num = inv.invoice_number?.toLowerCase() || '';
    const cust = inv.customer_profiles?.profiles?.name?.toLowerCase() || '';
    const cid = inv.customer_id?.toLowerCase() || '';
    return num.includes(term) || cust.includes(term) || cid.includes(term);
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Invoices & Billing</h1>
          <p className="text-muted-foreground mt-1">Generate GST invoices, record payments, and export tax receipts.</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center rounded-xl text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-10 py-2 px-4 shadow-sm"
          >
            <Plus className="mr-2 h-4 w-4" /> Generate Invoice
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by invoice number or client..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* Invoices Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No invoices recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Invoice #</th>
                  <th className="px-6 py-3">Client</th>
                  <th className="px-6 py-3">Subtotal</th>
                  <th className="px-6 py-3">GST (18%)</th>
                  <th className="px-6 py-3">Total Amount</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4 font-mono font-bold text-xs text-primary">{inv.invoice_number}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">
                        {inv.customer_profiles?.profiles?.name || inv.customer_id}
                      </div>
                      <div className="text-xs text-muted-foreground">{new Date(inv.created_at).toLocaleDateString()}</div>
                    </td>
                    <td className="px-6 py-4 text-xs font-mono">₹{Number(inv.subtotal).toFixed(2)}</td>
                    <td className="px-6 py-4 text-xs font-mono text-muted-foreground">₹{Number(inv.gst_amount).toFixed(2)}</td>
                    <td className="px-6 py-4 font-extrabold text-foreground">
                      ₹{Number(inv.total_amount).toFixed(2)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          inv.status === 'PAID'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inv.status === 'PAID' ? <CheckCircle className="h-3 w-3 mr-1" /> : <Clock className="h-3 w-3 mr-1" />}
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
                        className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted"
                        title="View / Print Tax Invoice"
                      >
                        <FileText className="h-4 w-4" />
                      </button>
                      {isAdmin && inv.status === 'UNPAID' && (
                        <button
                          onClick={() => handleMarkPaid(inv.id)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700"
                        >
                          Mark Paid
                        </button>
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
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Generate Tax Invoice</h2>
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

            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Customer <span className="text-destructive">*</span>
                </label>
                <select
                  required
                  value={formData.customerId}
                  onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                >
                  <option value="">-- Select customer --</option>
                  {customers.map((c) => (
                    <option key={c.customer_id} value={c.customer_id}>
                      {c.profiles?.name || c.customer_id} ({c.address})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Service / Item Description</label>
                <input
                  type="text"
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Rate (₹ INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={formData.unitPrice}
                    onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Discount Amount (₹ INR)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.discount}
                  onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              <p className="text-[11px] text-muted-foreground bg-muted/40 p-2.5 rounded-lg">
                Standard GST of 18% (9% CGST + 9% SGST) will be applied automatically per Indian tax rules.
              </p>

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
                  Generate & Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Detail / Print Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 print:shadow-none print:border-none">
            <div className="flex justify-between items-start border-b border-border pb-4 print:hidden">
              <div>
                <h2 className="text-xl font-bold text-foreground">Tax Invoice Receipt</h2>
                <p className="text-xs text-muted-foreground">{selectedInvoice.invoice_number}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => downloadAndArchiveInvoicePdf(selectedInvoice)}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> Download PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-xl border border-border text-foreground hover:bg-muted"
                >
                  Print
                </button>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs text-foreground">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-extrabold text-base text-primary">Pratham Enterprises Mysore</h3>
                  <p className="text-muted-foreground">Water Purifier & Softener Solutions</p>
                  <p className="text-muted-foreground">Saraswathipuram, Mysore - 570009</p>
                  <p className="font-mono text-muted-foreground">GSTIN: 29ABCDE1234F1Z5</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm">{selectedInvoice.invoice_number}</p>
                  <p className="text-muted-foreground">Date: {new Date(selectedInvoice.created_at).toLocaleDateString()}</p>
                  <span
                    className={`inline-block mt-1 px-2.5 py-0.5 rounded font-bold uppercase ${
                      selectedInvoice.status === 'PAID' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {selectedInvoice.status}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-muted/40 rounded-xl border border-border">
                <p className="font-bold text-foreground">Bill To:</p>
                <p className="font-semibold text-foreground">
                  {selectedInvoice.customer_profiles?.profiles?.name || selectedInvoice.customer_id}
                </p>
                <p className="text-muted-foreground">{selectedInvoice.customer_profiles?.address || 'Mysore City'}</p>
              </div>

              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-muted-foreground font-semibold">
                    <tr>
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedInvoice.invoice_items && selectedInvoice.invoice_items.length > 0 ? (
                      selectedInvoice.invoice_items.map((it) => (
                        <tr key={it.id}>
                          <td className="px-3 py-2 font-medium">{it.description}</td>
                          <td className="px-3 py-2 text-center">{it.quantity}</td>
                          <td className="px-3 py-2 text-right">₹{Number(it.unit_price).toFixed(2)}</td>
                          <td className="px-3 py-2 text-right font-medium">₹{Number(it.amount).toFixed(2)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="px-3 py-2 font-medium">Water Purifier Sales / Service Charges</td>
                        <td className="px-3 py-2 text-center">1</td>
                        <td className="px-3 py-2 text-right">₹{Number(selectedInvoice.subtotal).toFixed(2)}</td>
                        <td className="px-3 py-2 text-right font-medium">₹{Number(selectedInvoice.subtotal).toFixed(2)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 text-xs text-muted-foreground border-t border-border pt-3">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>₹{Number(selectedInvoice.subtotal).toFixed(2)}</span>
                </div>
                {Number(selectedInvoice.discount) > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount:</span>
                    <span>- ₹{Number(selectedInvoice.discount).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>CGST (9%):</span>
                  <span>₹{(Number(selectedInvoice.gst_amount) / 2).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>SGST (9%):</span>
                  <span>₹{(Number(selectedInvoice.gst_amount) / 2).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-foreground text-sm pt-2 border-t border-border">
                  <span>Grand Total (INR):</span>
                  <span>₹{Number(selectedInvoice.total_amount).toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

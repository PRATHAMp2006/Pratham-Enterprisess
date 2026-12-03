import { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { billingService, Invoice } from '../../services/billingService';
import { downloadAndArchiveInvoicePdf } from '../../utils/pdfGenerator';
import { 
  FileText, 
  Download, 
  CheckCircle, 
  Clock, 
  Loader2, 
  Receipt,
  X 
} from 'lucide-react';

export default function CustomerBilling() {
  const { user } = useAuthStore();
  const customerId = user?.customer_profiles?.[0]?.customer_id || 'CUST-1001';

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  useEffect(() => {
    const fetchInvoices = async () => {
      setIsLoading(true);
      try {
        const data = await billingService.getByCustomerId(customerId);
        setInvoices(data);
      } catch (err) {
        console.error('Failed to load customer invoices:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInvoices();
  }, [customerId]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.15)]">Billing & Invoice History</h1>
        <p className="text-cyan-200/70 text-xs sm:text-sm mt-1">
          Review tax invoices, download PDF receipts, and view payment status.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-12 text-center shadow-[0_8px_32px_rgba(0,0,0,0.35)]">
          <div className="w-14 h-14 rounded-2xl bg-amber-950/60 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.3)] mx-auto mb-4">
            <Receipt className="h-7 w-7 text-amber-400 filter drop-shadow-[0_0_6px_rgba(245,158,11,0.6)]" />
          </div>
          <h3 className="mt-2 text-lg font-bold text-white">No invoices generated yet</h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-sm mx-auto">
            You don't have any billing records on file. Invoices generated for maintenance or AMC will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {invoices.map((inv) => (
            <div
              key={inv.id}
              className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] hover:border-cyan-400/40 hover:shadow-[0_0_20px_rgba(6,182,212,0.15)] transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="font-mono font-bold text-sm text-white">{inv.invoice_number}</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      inv.status === 'PAID'
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                        : 'bg-amber-950/80 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                    }`}
                  >
                    {inv.status === 'PAID' ? (
                      <CheckCircle className="h-3 w-3 mr-1" />
                    ) : (
                      <Clock className="h-3 w-3 mr-1" />
                    )}
                    {inv.status}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-cyan-200/70 border-y border-cyan-500/15 py-3 my-3">
                  <div className="flex justify-between">
                    <span>Date:</span>
                    <span className="font-medium text-white">{new Date(inv.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span className="text-slate-200">₹{Number(inv.subtotal).toFixed(2)}</span>
                  </div>
                  {Number(inv.discount) > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Discount:</span>
                      <span>- ₹{Number(inv.discount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>GST ({inv.gst_rate}%):</span>
                    <span className="text-slate-200">₹{Number(inv.gst_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-cyan-500/15 font-bold text-white text-sm">
                    <span>Total Amount:</span>
                    <span className="text-cyan-300">₹{Number(inv.total_amount).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  onClick={() => setSelectedInvoice(inv)}
                  className="w-full inline-flex items-center justify-center py-2 px-3 text-xs font-medium rounded-xl border border-cyan-500/30 text-cyan-200 hover:border-cyan-400 hover:bg-cyan-500/10 transition-all cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 mr-1.5 text-cyan-400" /> View Tax Invoice
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invoice Modal / Printable Receipt */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none animate-in fade-in zoom-in-95">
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
                  onClick={handlePrint}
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

            {/* Printable Document Body */}
            <div className="space-y-6 text-sm text-foreground pt-2">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-extrabold text-lg text-primary">Pratham Enterprises</h3>
                  <p className="text-xs text-muted-foreground">Water Purifier & Softener Solutions</p>
                  <p className="text-xs text-muted-foreground">Saraswathipuram, Mysore - 570009</p>
                  <p className="text-xs text-muted-foreground font-mono">GSTIN: 29ABCDE1234F1Z5</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm">{selectedInvoice.invoice_number}</p>
                  <p className="text-xs text-muted-foreground">
                    Date: {new Date(selectedInvoice.created_at).toLocaleDateString()}
                  </p>
                  <span
                    className={`inline-block mt-1 px-2.5 py-0.5 rounded text-xs font-bold uppercase ${
                      selectedInvoice.status === 'PAID'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {selectedInvoice.status}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-muted/40 rounded-xl border border-border text-xs">
                <p className="font-bold text-foreground mb-1">Billed To:</p>
                <p className="font-semibold text-foreground">
                  {selectedInvoice.customer_profiles?.profiles?.name || selectedInvoice.customer_id}
                </p>
                <p className="text-muted-foreground">
                  {selectedInvoice.customer_profiles?.address || 'Mysore City, Karnataka'}
                </p>
                {selectedInvoice.customer_profiles?.profiles?.phone && (
                  <p className="text-muted-foreground">Phone: {selectedInvoice.customer_profiles.profiles.phone}</p>
                )}
              </div>

              {/* Items Table */}
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-muted-foreground font-semibold">
                    <tr>
                      <th className="px-3 py-2 text-left">Item / Description</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedInvoice.invoice_items && selectedInvoice.invoice_items.length > 0 ? (
                      selectedInvoice.invoice_items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-medium">{item.description}</td>
                          <td className="px-3 py-2 text-center">{item.quantity}</td>
                          <td className="px-3 py-2 text-right">₹{Number(item.unit_price).toFixed(2)}</td>
                          <td className="px-3 py-2 text-right font-medium">₹{Number(item.amount).toFixed(2)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="px-3 py-2 font-medium">Water Purifier Annual Maintenance / Service Charges</td>
                        <td className="px-3 py-2 text-center">1</td>
                        <td className="px-3 py-2 text-right">₹{Number(selectedInvoice.subtotal).toFixed(2)}</td>
                        <td className="px-3 py-2 text-right font-medium">₹{Number(selectedInvoice.subtotal).toFixed(2)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="space-y-1.5 text-xs text-muted-foreground border-t border-border pt-3">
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

              <div className="text-[11px] text-muted-foreground text-center border-t border-border pt-4">
                Thank you for your business! This is a computer-generated tax invoice from Pratham Enterprises Mysore.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

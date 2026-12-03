import { supabase } from '../lib/supabase';

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_id: string;
  subtotal: number;
  discount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  status: 'UNPAID' | 'PAID' | 'CANCELLED';
  pdf_url?: string | null;
  amc_contract_id?: string | null;
  service_request_id?: string | null;
  created_at: string;
  customer_profiles?: {
    customer_id: string;
    address: string;
    city: string;
    profiles?: {
      name: string;
      email: string;
      phone?: string | null;
    };
  };
  invoice_items?: InvoiceItem[];
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  item_type: string;
}

export const billingService = {
  async getAll(): Promise<Invoice[]> {
    const { data, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone)),
        invoice_items(*)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as Invoice[];
  },

  async getByCustomerId(customerId: string): Promise<Invoice[]> {
    const { data, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customer_profiles(customer_id, address, city, profiles(name, email, phone)),
        invoice_items(*)
      `)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as Invoice[];
  },

  async create(payload: {
    customerId: string;
    items: { description: string; quantity: number; unitPrice: number; itemType?: string }[];
    discount?: number;
    amcContractId?: string;
    serviceRequestId?: string;
  }): Promise<Invoice> {
    // Security: Routed through privileged server-side Edge Function for trusted GST calculation,
    // validation, sequential numbering, and server-side PDF archiving
    const { data, error } = await supabase.functions.invoke('generate-invoice', {
      body: payload,
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data.invoice as Invoice;
  },

  async markAsPaid(invoiceId: string, paymentMode: string = 'UPI', transactionRef?: string) {
    // Security: Invokes atomic database RPC to verify invoice status and record payment
    const { data, error } = await supabase.rpc('record_invoice_payment', {
      p_invoice_id: invoiceId,
      p_payment_mode: paymentMode,
      p_transaction_ref: transactionRef || null,
      p_notes: 'Payment recorded via billing dashboard',
    });

    if (error) throw error;
    if (data && data.success === false) {
      throw new Error(data.error || 'Payment recording failed');
    }

    return data;
  },

  async getInvoicePdfUrl(invoice: Invoice): Promise<string | null> {
    if (!invoice.pdf_url) return null;
    try {
      const { data, error } = await supabase.storage
        .from('invoice-pdfs')
        .createSignedUrl(invoice.pdf_url, 3600);

      if (error) throw error;
      return data?.signedUrl || null;
    } catch (err) {
      console.warn('Could not generate signed invoice PDF url:', err);
      return null;
    }
  },
};

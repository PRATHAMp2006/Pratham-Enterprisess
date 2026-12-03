import { supabase } from '../lib/supabase';
import { Invoice } from '../services/billingService';
import { CompanySettings } from '../services/settingsService';

/**
 * Escapes characters for PDF stream strings
 */
function escapePdfText(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates valid binary PDF-1.4 bytes for an official Tax Invoice
 */
export function buildTaxInvoicePdfBytes(invoice: Invoice, settings?: CompanySettings | null): Uint8Array {
  const companyName = settings?.company_name || 'Pratham Enterprises Mysore';
  const gstin = settings?.gstin || '29ABCDE1234F1Z5';
  const companyAddr = settings?.address || '#142, 8th Main, Saraswathipuram, Mysore';
  const companyPhone = settings?.phone || '+91 98765 43210';
  const companyEmail = settings?.email || 'service@prathamenterprises.in';

  const custName = invoice.customer_profiles?.profiles?.name || invoice.customer_id;
  const custAddr = invoice.customer_profiles?.address || 'Mysore Region';
  const custPhone = invoice.customer_profiles?.profiles?.phone || '--';

  const subtotal = Number(invoice.subtotal).toFixed(2);
  const discount = Number(invoice.discount).toFixed(2);
  const taxable = Math.max(0, Number(invoice.subtotal) - Number(invoice.discount));
  const cgst = (taxable * 0.09).toFixed(2);
  const sgst = (taxable * 0.09).toFixed(2);
  const total = Number(invoice.total_amount).toFixed(2);

  // Build PDF Content stream
  const lines: string[] = [];

  // Title & Company Header
  lines.push('BT');
  lines.push('/F1 18 Tf');
  lines.push('50 780 Td');
  lines.push(`(${escapePdfText(companyName)}) Tj`);
  lines.push('ET');

  lines.push('BT');
  lines.push('/F2 9 Tf');
  lines.push('50 765 Td');
  lines.push(`(GSTIN: ${escapePdfText(gstin)} | Phone: ${escapePdfText(companyPhone)} | Email: ${escapePdfText(companyEmail)}) Tj`);
  lines.push('0 -12 Td');
  lines.push(`(Address: ${escapePdfText(companyAddr)}) Tj`);
  lines.push('ET');

  // Horizontal Rule
  lines.push('0.5 w');
  lines.push('0 0 0 RG');
  lines.push('50 740 m 545 740 l S');

  // Invoice Details Heading
  lines.push('BT');
  lines.push('/F1 14 Tf');
  lines.push('50 720 Td');
  lines.push('(TAX INVOICE) Tj');
  lines.push('ET');

  // Metadata Left & Right
  lines.push('BT');
  lines.push('/F2 10 Tf');
  lines.push('50 700 Td');
  lines.push(`(Invoice Number: ${escapePdfText(invoice.invoice_number)}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Date: ${escapePdfText(new Date(invoice.created_at).toLocaleDateString())}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Status: ${escapePdfText(invoice.status)}) Tj`);
  lines.push('ET');

  lines.push('BT');
  lines.push('/F2 10 Tf');
  lines.push('320 700 Td');
  lines.push(`(Billed To: ${escapePdfText(custName)}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Customer ID: ${escapePdfText(invoice.customer_id)}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Address: ${escapePdfText(custAddr)}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Phone: ${escapePdfText(custPhone)}) Tj`);
  lines.push('ET');

  // Table Header Background
  lines.push('0.92 0.94 0.96 rg');
  lines.push('50 620 495 20 re f');

  // Table Header Text
  lines.push('BT');
  lines.push('/F1 9 Tf');
  lines.push('55 626 Td');
  lines.push('(Item / Service Description) Tj');
  lines.push('260 0 Td');
  lines.push('(Qty) Tj');
  lines.push('60 0 Td');
  lines.push('(Rate (INR)) Tj');
  lines.push('100 0 Td');
  lines.push('(Amount (INR)) Tj');
  lines.push('ET');

  // Table Rows
  let y = 600;
  const items = invoice.invoice_items || [];
  if (items.length === 0) {
    lines.push('BT');
    lines.push('/F2 9 Tf');
    lines.push(`55 ${y} Td`);
    lines.push('(Standard Water Purifier Service / AMC Package) Tj');
    lines.push('265 0 Td');
    lines.push('(1) Tj');
    lines.push('60 0 Td');
    lines.push(`(${subtotal}) Tj`);
    lines.push('100 0 Td');
    lines.push(`(${subtotal}) Tj`);
    lines.push('ET');
    y -= 20;
  } else {
    for (const it of items) {
      lines.push('BT');
      lines.push('/F2 9 Tf');
      lines.push(`55 ${y} Td`);
      lines.push(`(${escapePdfText(it.description.slice(0, 45))}) Tj`);
      lines.push('265 0 Td');
      lines.push(`(${it.quantity}) Tj`);
      lines.push('60 0 Td');
      lines.push(`(${Number(it.unit_price).toFixed(2)}) Tj`);
      lines.push('100 0 Td');
      lines.push(`(${Number(it.amount).toFixed(2)}) Tj`);
      lines.push('ET');
      y -= 18;
    }
  }

  // Summary Separator
  lines.push(`50 ${y} m 545 ${y} l S`);
  y -= 20;

  // Tax and Total Summary
  lines.push('BT');
  lines.push('/F2 9 Tf');
  lines.push(`350 ${y} Td`);
  lines.push(`(Subtotal: INR ${subtotal}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(Discount: -INR ${discount}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(CGST (9%): INR ${cgst}) Tj`);
  lines.push('0 -14 Td');
  lines.push(`(SGST (9%): INR ${sgst}) Tj`);
  lines.push('ET');

  y -= 60;
  lines.push('0.5 w');
  lines.push(`345 ${y} m 545 ${y} l S`);
  y -= 16;

  lines.push('BT');
  lines.push('/F1 11 Tf');
  lines.push(`350 ${y} Td`);
  lines.push(`(Grand Total: INR ${total}) Tj`);
  lines.push('ET');

  // Footer & Authorized Signatory
  lines.push('BT');
  lines.push('/F2 8 Tf');
  lines.push('50 100 Td');
  lines.push('(Thank you for your business! This is a system-generated Tax Invoice.) Tj');
  lines.push('0 -12 Td');
  lines.push('(Goods/services once accepted cannot be refunded. Applicable for Karnataka State Jurisdiction.) Tj');
  lines.push('380 0 Td');
  lines.push('(For Pratham Enterprises) Tj');
  lines.push('0 -25 Td');
  lines.push('(Authorized Signatory) Tj');
  lines.push('ET');

  const contentStream = lines.join('\n');
  const streamLength = contentStream.length;

  // Objects construction
  const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
  const obj3 = '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n';
  const obj4 = `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`;
  const obj5 = '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n';
  const obj6 = '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';

  const header = '%PDF-1.4\n';
  const offset1 = header.length;
  const offset2 = offset1 + obj1.length;
  const offset3 = offset2 + obj2.length;
  const offset4 = offset3 + obj3.length;
  const offset5 = offset4 + obj4.length;
  const offset6 = offset5 + obj5.length;
  const xrefOffset = offset6 + obj6.length;

  const xref = `xref\n0 7\n0000000000 65535 f \n${String(offset1).padStart(10, '0')} 00000 n \n${String(offset2).padStart(10, '0')} 00000 n \n${String(offset3).padStart(10, '0')} 00000 n \n${String(offset4).padStart(10, '0')} 00000 n \n${String(offset5).padStart(10, '0')} 00000 n \n${String(offset6).padStart(10, '0')} 00000 n \n`;
  const trailer = `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const fullPdfStr = header + obj1 + obj2 + obj3 + obj4 + obj5 + obj6 + xref + trailer;
  return new TextEncoder().encode(fullPdfStr);
}

/**
 * Downloads invoice PDF to browser and archives it in Supabase Storage bucket 'invoice-pdfs'
 */
export async function downloadAndArchiveInvoicePdf(
  invoice: Invoice,
  settings?: CompanySettings | null
): Promise<string | null> {
  const pdfBytes = buildTaxInvoicePdfBytes(invoice, settings);
  const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
  const filename = `${invoice.invoice_number}.pdf`;

  // 1. Trigger direct browser download
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);

  // 2. Archive to Supabase Storage: invoice-pdfs/{customerId}/{invoiceNumber}.pdf
  try {
    const storagePath = `${invoice.customer_id}/${filename}`;
    const { error: uploadErr } = await supabase.storage
      .from('invoice-pdfs')
      .upload(storagePath, blob, {
        contentType: 'application/pdf',
        upsert: true,
      });

    if (!uploadErr) {
      // Update invoice record with storage path
      await supabase
        .from('invoices')
        .update({ pdf_url: storagePath })
        .eq('id', invoice.id);

      // Create signed URL (valid for 2 hours)
      const { data: signedData } = await supabase.storage
        .from('invoice-pdfs')
        .createSignedUrl(storagePath, 7200);

      return signedData?.signedUrl || null;
    }
  } catch (err) {
    console.warn('Could not archive PDF to Storage bucket:', err);
  }

  return null;
}

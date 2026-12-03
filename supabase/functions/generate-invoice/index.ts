// supabase/functions/generate-invoice/index.ts
// Secure GST invoice calculation, database persistence, and server-side PDF archiving

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function escapePdfText(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

// Generate valid binary PDF-1.4 bytes for an official Tax Invoice
function generateTaxInvoicePdfBytes(invoice: any, settings: any, customer: any, items: any[]): Uint8Array {
  const companyName = settings?.company_name || "Pratham Enterprises";
  const gstin = settings?.gstin || "29ABCDE1234F1Z5";
  const companyAddr = settings?.address || "Mysore City, Karnataka";
  const companyPhone = settings?.phone || "+91 98765 43210";
  const companyEmail = settings?.email || "service@prathamenterprises.in";

  const custName = customer?.profiles?.name || customer?.customer_id;
  const custAddr = customer?.address || "Mysore Region";
  const custPhone = customer?.profiles?.phone || "--";

  const subtotal = Number(invoice.subtotal).toFixed(2);
  const discount = Number(invoice.discount).toFixed(2);
  const taxable = Math.max(0, Number(invoice.subtotal) - Number(invoice.discount));
  const cgst = (taxable * (invoice.gst_rate / 200)).toFixed(2);
  const sgst = (taxable * (invoice.gst_rate / 200)).toFixed(2);
  const total = Number(invoice.total_amount).toFixed(2);

  const lines: string[] = [];

  // Title & Header
  lines.push("BT");
  lines.push("/F1 18 Tf");
  lines.push("50 780 Td");
  lines.push(`(${escapePdfText(companyName)}) Tj`);
  lines.push("ET");

  lines.push("BT");
  lines.push("/F2 9 Tf");
  lines.push("50 765 Td");
  lines.push(`(GSTIN: ${escapePdfText(gstin)} | Phone: ${escapePdfText(companyPhone)} | Email: ${escapePdfText(companyEmail)}) Tj`);
  lines.push("0 -12 Td");
  lines.push(`(Address: ${escapePdfText(companyAddr)}) Tj`);
  lines.push("ET");

  // Rule
  lines.push("0.5 w");
  lines.push("0 0 0 RG");
  lines.push("50 740 m 545 740 l S");

  // Tax Invoice Tag
  lines.push("BT");
  lines.push("/F1 14 Tf");
  lines.push("50 720 Td");
  lines.push("(TAX INVOICE) Tj");
  lines.push("ET");

  // Invoice Details Left & Right
  lines.push("BT");
  lines.push("/F2 10 Tf");
  lines.push("50 700 Td");
  lines.push(`(Invoice Number: ${escapePdfText(invoice.invoice_number)}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Date: ${escapePdfText(new Date(invoice.created_at || Date.now()).toLocaleDateString("en-IN"))}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Status: ${escapePdfText(invoice.status)}) Tj`);
  lines.push("ET");

  lines.push("BT");
  lines.push("/F2 10 Tf");
  lines.push("320 700 Td");
  lines.push(`(Billed To: ${escapePdfText(custName)}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Customer ID: ${escapePdfText(invoice.customer_id)}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Address: ${escapePdfText(custAddr)}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Phone: ${escapePdfText(custPhone)}) Tj`);
  lines.push("ET");

  // Table Header Background
  lines.push("0.92 0.94 0.96 rg");
  lines.push("50 620 495 20 re f");

  // Table Header Text
  lines.push("BT");
  lines.push("/F1 9 Tf");
  lines.push("55 626 Td");
  lines.push("(Item / Service Description) Tj");
  lines.push("260 0 Td");
  lines.push("(Qty) Tj");
  lines.push("60 0 Td");
  lines.push("(Rate (INR)) Tj");
  lines.push("100 0 Td");
  lines.push("(Amount (INR)) Tj");
  lines.push("ET");

  // Table Rows
  let y = 600;
  for (const it of items) {
    lines.push("BT");
    lines.push("/F2 9 Tf");
    lines.push(`55 ${y} Td`);
    lines.push(`(${escapePdfText(it.description.slice(0, 45))}) Tj`);
    lines.push("265 0 Td");
    lines.push(`(${it.quantity}) Tj`);
    lines.push("60 0 Td");
    lines.push(`(${Number(it.unit_price).toFixed(2)}) Tj`);
    lines.push("100 0 Td");
    lines.push(`(${Number(it.amount).toFixed(2)}) Tj`);
    lines.push("ET");
    y -= 18;
  }

  // Summary Separator
  lines.push(`50 ${y} m 545 ${y} l S`);
  y -= 20;

  // Tax Breakdown
  lines.push("BT");
  lines.push("/F2 9 Tf");
  lines.push(`350 ${y} Td`);
  lines.push(`(Subtotal: INR ${subtotal}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(Discount: -INR ${discount}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(CGST (${(invoice.gst_rate / 2).toFixed(1)}%): INR ${cgst}) Tj`);
  lines.push("0 -14 Td");
  lines.push(`(SGST (${(invoice.gst_rate / 2).toFixed(1)}%): INR ${sgst}) Tj`);
  lines.push("ET");

  y -= 60;
  lines.push("0.5 w");
  lines.push(`345 ${y} m 545 ${y} l S`);
  y -= 16;

  lines.push("BT");
  lines.push("/F1 11 Tf");
  lines.push(`350 ${y} Td`);
  lines.push(`(Grand Total: INR ${total}) Tj`);
  lines.push("ET");

  // Footer
  lines.push("BT");
  lines.push("/F2 8 Tf");
  lines.push("50 100 Td");
  lines.push("(Thank you for choosing Pratham Enterprises. System generated tax invoice.) Tj");
  lines.push("0 -12 Td");
  lines.push("(Subject to Karnataka State Jurisdiction.) Tj");
  lines.push("380 0 Td");
  lines.push("(For Pratham Enterprises) Tj");
  lines.push("0 -25 Td");
  lines.push("(Authorized Signatory) Tj");
  lines.push("ET");

  const contentStream = lines.join("\n");
  const streamLength = contentStream.length;

  const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
  const obj3 = "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n";
  const obj4 = `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`;
  const obj5 = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";
  const obj6 = "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";

  const header = "%PDF-1.4\n";
  const offset1 = header.length;
  const offset2 = offset1 + obj1.length;
  const offset3 = offset2 + obj2.length;
  const offset4 = offset3 + obj3.length;
  const offset5 = offset4 + obj4.length;
  const offset6 = offset5 + obj5.length;
  const xrefOffset = offset6 + obj6.length;

  const xref = `xref\n0 7\n0000000000 65535 f \n${String(offset1).padStart(10, "0")} 00000 n \n${String(offset2).padStart(10, "0")} 00000 n \n${String(offset3).padStart(10, "0")} 00000 n \n${String(offset4).padStart(10, "0")} 00000 n \n${String(offset5).padStart(10, "0")} 00000 n \n${String(offset6).padStart(10, "0")} 00000 n \n`;
  const trailer = `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(header + obj1 + obj2 + obj3 + obj4 + obj5 + obj6 + xref + trailer);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const userClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Role check: Only ADMIN, CRM, MANAGER can generate invoices
    const { data: profile } = await supabaseAdmin.from("profiles").select("role, is_active").eq("id", user.id).single();
    if (!profile || !profile.is_active || !["ADMIN", "CRM", "MANAGER"].includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden: Only staff can generate invoices" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { customerId, items, discount = 0, amcContractId, serviceRequestId } = body;

    if (!customerId || !Array.isArray(items) || items.length === 0) {
      return new Response(JSON.stringify({ error: "customerId and at least one item are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Validate Customer Exists
    const { data: customer, error: custErr } = await supabaseAdmin
      .from("customer_profiles")
      .select("customer_id, user_id, address, profiles(name, email, phone)")
      .eq("customer_id", customerId)
      .single();

    if (custErr || !customer) {
      return new Response(JSON.stringify({ error: `Customer '${customerId}' does not exist` }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Retrieve dynamic GST rate and company settings from company_settings table
    const { data: settings } = await supabaseAdmin
      .from("company_settings")
      .select("company_name, gstin, address, phone, email, default_gst_rate")
      .limit(1)
      .single();

    const gstRate = settings?.default_gst_rate ? Number(settings.default_gst_rate) : 18.0;

    // 3. Validate and Calculate Items
    let subtotal = 0;
    const processedItems = [];

    for (const item of items) {
      const desc = item.description?.trim();
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);

      if (!desc) {
        return new Response(JSON.stringify({ error: "Each invoice item must have a valid description" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!Number.isFinite(qty) || isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) {
        return new Response(JSON.stringify({ error: `Invalid item quantity: '${item.quantity}'. Must be a positive integer.` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!Number.isFinite(unitPrice) || isNaN(unitPrice) || unitPrice < 0) {
        return new Response(JSON.stringify({ error: `Invalid unit price: '${item.unitPrice}'. Must be non-negative.` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const itemAmount = Number((qty * unitPrice).toFixed(2));
      subtotal += itemAmount;

      processedItems.push({
        description: desc,
        quantity: qty,
        unit_price: unitPrice,
        amount: itemAmount,
        item_type: item.itemType || "SERVICE",
      });
    }

    subtotal = Number(subtotal.toFixed(2));

    // Validate Discount
    const numDiscount = Number(discount);
    if (!Number.isFinite(numDiscount) || isNaN(numDiscount) || numDiscount < 0) {
      return new Response(JSON.stringify({ error: "Discount must be a non-negative finite number" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (numDiscount > subtotal) {
      return new Response(JSON.stringify({ error: "Discount cannot exceed subtotal amount" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const taxableAmount = Number((subtotal - numDiscount).toFixed(2));
    const gstAmount = Number(((taxableAmount * gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxableAmount + gstAmount).toFixed(2));

    const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    // 4. Create Invoice (Strictly UNPAID on creation)
    const { data: invoice, error: invErr } = await supabaseAdmin
      .from("invoices")
      .insert({
        invoice_number: invoiceNumber,
        customer_id: customerId,
        subtotal,
        discount: numDiscount,
        gst_rate: gstRate,
        gst_amount: gstAmount,
        total_amount: totalAmount,
        status: "UNPAID",
        amc_contract_id: amcContractId || null,
        service_request_id: serviceRequestId || null,
      })
      .select()
      .single();

    if (invErr || !invoice) {
      return new Response(JSON.stringify({ error: invErr?.message || "Failed to create invoice" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 5. Insert Invoice Items (Atomic check)
    const itemsToInsert = processedItems.map((item) => ({
      ...item,
      invoice_id: invoice.id,
    }));

    const { error: itemsErr } = await supabaseAdmin.from("invoice_items").insert(itemsToInsert);
    if (itemsErr) {
      // Clean up orphaned invoice
      await supabaseAdmin.from("invoices").delete().eq("id", invoice.id);
      return new Response(JSON.stringify({ error: `Failed to insert invoice items: ${itemsErr.message}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 6. Generate PDF bytes server-side and archive to private Supabase Storage
    let pdfUrl: string | null = null;
    let signedDownloadUrl: string | null = null;

    try {
      const pdfBytes = generateTaxInvoicePdfBytes(
        { ...invoice, invoice_number: invoiceNumber, subtotal, discount: numDiscount, total_amount: totalAmount, gst_rate: gstRate, created_at: invoice.created_at },
        settings,
        customer,
        itemsToInsert
      );

      const storagePath = `${customerId}/${invoiceNumber}.pdf`;
      const { error: uploadErr } = await supabaseAdmin.storage
        .from("invoice-pdfs")
        .upload(storagePath, pdfBytes, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (!uploadErr) {
        pdfUrl = storagePath;
        await supabaseAdmin
          .from("invoices")
          .update({ pdf_url: storagePath })
          .eq("id", invoice.id);

        const { data: signedData } = await supabaseAdmin.storage
          .from("invoice-pdfs")
          .createSignedUrl(storagePath, 3600);

        signedDownloadUrl = signedData?.signedUrl || null;
      } else {
        console.warn("Storage upload note:", uploadErr.message);
      }
    } catch (pdfErr: any) {
      console.warn("PDF generation note:", pdfErr.message);
    }

    // 7. Notify Customer
    if (customer.user_id) {
      const { error: notifErr } = await supabaseAdmin.from("notifications").insert({
        user_id: customer.user_id,
        title: "New Tax Invoice Issued",
        message: `Tax Invoice ${invoiceNumber} for ₹${totalAmount.toFixed(2)} has been issued.`,
        type: "INVOICE",
        link: "/customer/billing",
      });
      if (notifErr) console.warn("Customer invoice notification note:", notifErr.message);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Invoice created successfully",
        invoice: {
          ...invoice,
          pdf_url: pdfUrl,
          signed_download_url: signedDownloadUrl,
          items: itemsToInsert,
        },
      }),
      { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

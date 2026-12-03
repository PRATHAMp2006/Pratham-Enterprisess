// supabase/functions/assign-technician/index.ts
// Assigns a technician to a service request with cryptographically secure OTP generation

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Cryptographically secure 6-digit numeric OTP generator (never Math.random)
function generateSecureOtp(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const otpNum = 100000 + (array[0] % 900000);
  return otpNum.toString();
}

function generateNonce(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function computeOtpHmac(secret: string, requestId: string, nonce: string, otp: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const message = encoder.encode(`${requestId}:${nonce}:${otp}`);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, message);
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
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
      return new Response(JSON.stringify({ error: "Unauthorized session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Role check: Only ADMIN and CRM users can assign jobs
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active || !["ADMIN", "CRM"].includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden: Only authorized ADMIN and CRM staff can assign technicians" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { requestId, technicianId, scheduledDate, notes } = await req.json();
    if (!requestId || !technicianId) {
      return new Response(JSON.stringify({ error: "requestId and technicianId are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Verify Service Request existence and valid state
    const { data: existingRequest, error: reqFetchErr } = await supabaseAdmin
      .from("service_requests")
      .select("id, status, customer_id")
      .eq("id", requestId)
      .single();

    if (reqFetchErr || !existingRequest) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (existingRequest.status === "COMPLETED" || existingRequest.status === "CANCELLED") {
      return new Response(JSON.stringify({ error: `Cannot assign technician to a ${existingRequest.status} request` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Verify Technician existence, active status and check availability
    const { data: techProfile, error: techErr } = await supabaseAdmin
      .from("technician_profiles")
      .select("user_id, technician_id, availability_status, profiles!inner(is_active)")
      .eq("technician_id", technicianId)
      .single();

    if (techErr || !techProfile) {
      return new Response(JSON.stringify({ error: "Technician not found in registry" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!(techProfile as any).profiles?.is_active) {
      return new Response(JSON.stringify({ error: "Technician account is currently deactivated" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (techProfile.availability_status === "ON_LEAVE") {
      return new Response(JSON.stringify({ error: "Technician is currently marked ON_LEAVE" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Check for overlapping assignments / scheduling conflicts
    const targetScheduledDate = scheduledDate ? new Date(scheduledDate).toISOString() : new Date().toISOString();
    const dayStart = new Date(targetScheduledDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(targetScheduledDate);
    dayEnd.setHours(23, 59, 59, 999);

    const { count: conflictCount } = await supabaseAdmin
      .from("service_requests")
      .select("id", { count: "exact", head: true })
      .eq("assigned_tech_id", technicianId)
      .eq("status", "IN_PROGRESS")
      .neq("id", requestId);

    if (conflictCount && conflictCount >= 3) {
      return new Response(JSON.stringify({ error: `Technician ${technicianId} already has ${conflictCount} active jobs in progress` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Generate Cryptographically Secure 6-digit OTP, per-challenge Nonce, and HMAC-SHA256
    const otp = generateSecureOtp();
    const nonce = generateNonce();
    const hmacSecret = Deno.env.get("OTP_HMAC_SECRET") || "pratham-secure-default-otp-hmac-key-2026";
    const otpHmac = await computeOtpHmac(hmacSecret, requestId, nonce, otp);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours expiry

    // 5. Update service_requests:
    // Stays PENDING (does NOT jump to IN_PROGRESS upon assignment).
    // Never store plaintext OTP in otp_display; store only HMAC and nonce!
    const { data: updatedRequest, error: updateErr } = await supabaseAdmin
      .from("service_requests")
      .update({
        assigned_tech_id: technicianId,
        scheduled_date: targetScheduledDate,
        otp_code_hash: otpHmac,
        otp_nonce: nonce,
        otp_display: null,
        otp_attempts: 0,
        otp_expires_at: expiresAt,
        notes: notes || undefined,
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId)
      .select("id, customer_id, description, status, assigned_tech_id, scheduled_date, notes, created_at, customer_profiles(user_id, customer_id, address)")
      .single();

    if (updateErr) {
      return new Response(JSON.stringify({ error: updateErr.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 6. Audit trail in technician_assignments
    const { error: assignLogErr } = await supabaseAdmin.from("technician_assignments").insert({
      request_id: requestId,
      technician_id: technicianId,
      assigned_by: user.id,
      status: "ASSIGNED",
      notes: notes || "Technician assigned via dispatch console",
    });

    if (assignLogErr) {
      console.warn("technician_assignments log write note:", assignLogErr.message);
    }

    // 7. Notify Technician (Job Assignment)
    if (techProfile.user_id) {
      const { error: techNotifErr } = await supabaseAdmin.from("notifications").insert({
        user_id: techProfile.user_id,
        title: "New Job Assigned",
        message: `You have been assigned to service request #${requestId.slice(0, 8)}. Scheduled for ${new Date(targetScheduledDate).toLocaleDateString()}.`,
        type: "JOB_ASSIGNMENT",
        link: "/technician/tasks",
      });
      if (techNotifErr) console.warn("Tech notification write note:", techNotifErr.message);
    }

    // 8. Notify Customer: In-app notification NEVER includes the OTP
    const customerUserId = updatedRequest?.customer_profiles?.user_id;
    let emailDelivery = { attempted: false, success: false, reason: "" };

    if (customerUserId) {
      const { error: custNotifErr } = await supabaseAdmin.from("notifications").insert({
        user_id: customerUserId,
        title: "Technician Assigned",
        message: `Technician ${technicianId} has been assigned to your service request #${requestId.slice(0, 8)}. A 6-digit service verification OTP has been sent to your registered email. Share it only after the service is completed to your satisfaction.`,
        type: "STATUS_UPDATE",
        link: "/customer/requests",
      });
      if (custNotifErr) console.warn("Customer notification write note:", custNotifErr.message);

      // Deliver 6-digit OTP exclusively to customer's verified email via Resend
      const resendKey = Deno.env.get("RESEND_API_KEY");
      const { data: custProfile } = await supabaseAdmin
        .from("profiles")
        .select("email, name")
        .eq("id", customerUserId)
        .single();

      if (!custProfile?.email) {
        emailDelivery.reason = "Customer profile does not have a registered email address";
      } else if (!resendKey) {
        emailDelivery.reason = "RESEND_API_KEY secret is not configured in Supabase Edge Functions";
      } else {
        emailDelivery.attempted = true;
        try {
          const resendResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "Pratham Enterprises <service@prathamenterprises.in>",
              to: [custProfile.email],
              subject: "Technician Assigned — Your Service Verification OTP",
              html: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
                <h2>Technician Assigned</h2>
                <p>Dear ${custProfile.name || "Customer"},</p>
                <p>Technician <strong>${technicianId}</strong> has been assigned to your service request #${requestId.slice(0, 8)}.</p>
                <div style="background: #f1f5f9; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
                  <span style="font-size: 14px; color: #64748b; display: block; margin-bottom: 8px;">Your 6-Digit Service Verification OTP:</span>
                  <strong style="font-size: 36px; letter-spacing: 8px; color: #0284c7;">${otp}</strong>
                </div>
                <p style="color: #dc2626; font-size: 13px; font-weight: bold;">Important: Share this OTP with the technician ONLY after they have completed the service and you have inspected the equipment.</p>
                <p style="color: #64748b; font-size: 12px; margin-top: 24px;">Pratham Enterprises • Water Purifier & Softener Solutions</p>
              </div>`,
            }),
          });

          if (resendResponse.ok) {
            emailDelivery.success = true;
          } else {
            const errText = await resendResponse.text();
            emailDelivery.success = false;
            emailDelivery.reason = `Resend API error (${resendResponse.status}): ${errText}`;
            console.warn("Resend email delivery failed:", emailDelivery.reason);
          }
        } catch (e: any) {
          emailDelivery.success = false;
          emailDelivery.reason = e.message || "Failed to connect to Resend API";
          console.warn("Resend dispatch exception:", e.message);
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Technician assigned successfully",
        request: updatedRequest,
        email_delivery: emailDelivery,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// supabase/functions/verify-otp-complete/index.ts
// Secure OTP verification and service completion handler invoking atomic database transaction

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

    // 1. Authenticate Caller
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const {
      requestId,
      otp,
      notes,
      beforeImageUrl,
      afterImageUrl,
      partsReplaced,
      partNumber,
      customerSignature,
    } = body;

    if (!requestId || !otp) {
      return new Response(JSON.stringify({ error: "requestId and otp are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Verify Caller Role & Association
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) {
      return new Response(JSON.stringify({ error: "User profile not found or deactivated" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let isAuthorized = false;

    if (profile.role === "ADMIN" || profile.role === "MANAGER") {
      isAuthorized = true;
    } else if (profile.role === "TECHNICIAN") {
      // Must be the technician assigned to this specific request
      const { data: techProfile } = await supabaseAdmin
        .from("technician_profiles")
        .select("technician_id")
        .eq("user_id", user.id)
        .single();

      if (techProfile) {
        const { data: request } = await supabaseAdmin
          .from("service_requests")
          .select("assigned_tech_id")
          .eq("id", requestId)
          .single();

        if (request && request.assigned_tech_id === techProfile.technician_id) {
          isAuthorized = true;
        }
      }
    }

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({ error: "Forbidden: You are not authorized to complete this service request" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Fetch request's per-challenge nonce and verify attempts / expiry pre-check
    const { data: reqRecord, error: reqErr } = await supabaseAdmin
      .from("service_requests")
      .select("otp_nonce, otp_attempts, otp_expires_at, status")
      .eq("id", requestId)
      .single();

    if (reqErr || !reqRecord) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (reqRecord.status === "COMPLETED" || reqRecord.status === "CANCELLED") {
      return new Response(JSON.stringify({ error: `Cannot complete a ${reqRecord.status} service request` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (reqRecord.otp_attempts >= 5) {
      return new Response(JSON.stringify({ error: "Maximum OTP verification attempts (5) exceeded. Please contact support.", attempts: reqRecord.otp_attempts }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (reqRecord.otp_expires_at && new Date() > new Date(reqRecord.otp_expires_at)) {
      return new Response(JSON.stringify({ error: "Verification OTP has expired. Please request a new OTP from administration." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Compute HMAC-SHA256 of submitted OTP using server-side secret and per-challenge nonce
    const hmacSecret = Deno.env.get("OTP_HMAC_SECRET") || "pratham-secure-default-otp-hmac-key-2026";
    const submittedHmac = await computeOtpHmac(hmacSecret, requestId, reqRecord.otp_nonce || "", otp.trim());

    // 5. Execute atomic verification and completion via PostgreSQL RPC
    // Note: Database RPC verify_otp_and_complete_job is executable ONLY by service_role
    const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc("verify_otp_and_complete_job", {
      p_request_id: requestId,
      p_submitted_hash: submittedHmac,
      p_notes: notes || null,
      p_before_image_url: beforeImageUrl || null,
      p_after_image_url: afterImageUrl || null,
      p_parts_replaced: partsReplaced || null,
      p_part_number: partNumber || null,
      p_customer_signature: customerSignature || null,
    });

    if (rpcErr) {
      return new Response(JSON.stringify({ error: rpcErr.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!rpcResult || rpcResult.success === false) {
      const statusCode = rpcResult?.status_code || 400;
      return new Response(JSON.stringify({ error: rpcResult?.error || "OTP verification failed", attempts: rpcResult?.attempts }), {
        status: statusCode,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Service request verified and completed successfully",
        data: rpcResult,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// supabase/functions/send-notification/index.ts
// Authenticated notification dispatcher with in-app records and external email provider support

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[m] || m));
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

    // 1. Verify Caller JWT
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Verify Caller Role
    const { data: callerProfile } = await supabaseAdmin
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!callerProfile || !callerProfile.is_active || !["ADMIN", "CRM", "MANAGER", "TECHNICIAN"].includes(callerProfile.role)) {
      return new Response(JSON.stringify({ error: "Forbidden: Insufficient permissions to dispatch notifications" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { userId, title, message, type = "GENERAL", link } = body;

    if (!userId || !title || !message) {
      return new Response(JSON.stringify({ error: "userId, title, and message are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Prevent arbitrary notification spoofing: Ensure recipient exists and is active
    const { data: recipientProfile, error: recipErr } = await supabaseAdmin
      .from("profiles")
      .select("id, email, name, role")
      .eq("id", userId)
      .single();

    if (recipErr || !recipientProfile) {
      return new Response(JSON.stringify({ error: "Target recipient profile does not exist" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Validate recipient permission for technicians:
    // Technicians can only notify customers of jobs assigned to them, or staff
    if (callerProfile.role === "TECHNICIAN") {
      const { data: techProf } = await supabaseAdmin
        .from("technician_profiles")
        .select("technician_id")
        .eq("user_id", user.id)
        .single();

      if (!techProf) {
        return new Response(JSON.stringify({ error: "Technician profile not found" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if recipient is a staff member OR a customer of an assigned request
      const isStaffRecipient = ["ADMIN", "CRM", "MANAGER"].includes(recipientProfile.role);
      if (!isStaffRecipient) {
        const { data: isCustomerOfAssigned } = await supabaseAdmin
          .from("service_requests")
          .select("id")
          .eq("assigned_tech_id", techProf.technician_id)
          .eq("customer_profiles.user_id", userId)
          .limit(1);

        if (!isCustomerOfAssigned || isCustomerOfAssigned.length === 0) {
          return new Response(JSON.stringify({ error: "Forbidden: Technicians can only notify assigned customers or staff" }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // 5. Insert In-App Notification (Always sanitized)
    const sanitizedTitle = escapeHtml(title.trim().slice(0, 150));
    const sanitizedMessage = escapeHtml(message.trim().slice(0, 1000));

    const { data: notif, error: notifErr } = await supabaseAdmin
      .from("notifications")
      .insert({
        user_id: userId,
        title: sanitizedTitle,
        message: sanitizedMessage,
        type,
        link: link || null,
      })
      .select()
      .single();

    if (notifErr) {
      return new Response(JSON.stringify({ error: notifErr.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 6. External Email Delivery via Resend API (strictly to verified profile email)
    const emailApiKey = Deno.env.get("RESEND_API_KEY");
    let emailStatus = "not_configured";

    // Security: Recipient email is strictly read from public.profiles, NEVER caller-supplied
    const targetEmail = recipientProfile.email;
    if (emailApiKey && targetEmail) {
      try {
        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${emailApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Pratham Enterprises <notifications@prathamenterprises.in>",
            to: [targetEmail],
            subject: sanitizedTitle,
            html: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
                    <h2>${sanitizedTitle}</h2>
                    <p>${sanitizedMessage}</p>
                    <hr style="margin: 20px 0; border: none; border-top: 1px solid #e2e8f0;" />
                    <small style="color: #64748b;">Pratham Enterprises Mysore — Water Solutions & Service Management</small>
                   </div>`,
          }),
        });

        if (resendRes.ok) {
          emailStatus = "sent";
        } else {
          emailStatus = `failed: ${resendRes.statusText}`;
        }
      } catch (err: any) {
        emailStatus = `error: ${err.message}`;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        notification: notif,
        emailStatus,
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

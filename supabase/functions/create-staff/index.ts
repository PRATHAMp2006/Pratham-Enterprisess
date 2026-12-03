// supabase/functions/create-staff/index.ts
// Privileged Admin & Operations staff creation function

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const userClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Role verification directly from public.profiles
    const { data: callerProfile, error: profileErr } = await supabaseAdmin
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (profileErr || !callerProfile || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: "Caller profile could not be verified or is deactivated" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { email, password, name, phone, role, department, designation, employeeCode, skills } = body;

    if (!email || !password || !name || !role) {
      return new Response(JSON.stringify({ error: "Email, password, name, and role are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return new Response(JSON.stringify({ error: "Invalid email address format" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Password validation (min 8 chars)
    if (typeof password !== "string" || password.length < 8) {
      return new Response(JSON.stringify({ error: "Password must be at least 8 characters long" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Role restrictions:
    // Only ADMIN can create ADMIN, MANAGER, CRM, TECHNICIAN accounts
    // MANAGER can only create TECHNICIAN accounts, NEVER ADMIN, MANAGER, or CRM accounts
    if (callerProfile.role === "MANAGER") {
      if (role !== "TECHNICIAN") {
        return new Response(JSON.stringify({ error: "Forbidden: Managers are strictly restricted to provisioning Technician accounts only" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else if (callerProfile.role !== "ADMIN") {
      return new Response(JSON.stringify({ error: "Unauthorized: Insufficient permissions to provision staff" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const validRoles = ["CRM", "MANAGER", "TECHNICIAN", "ADMIN"];
    if (!validRoles.includes(role)) {
      return new Response(JSON.stringify({ error: "Invalid staff role specified" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Create user in Supabase Auth via Admin Client
    const { data: newAuthUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: { name: name.trim(), phone: phone?.trim(), role },
    });

    if (createError || !newAuthUser?.user) {
      return new Response(JSON.stringify({ error: createError?.message || "Failed to create authentication user" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = newAuthUser.user.id;

    // 2. Insert/Update Profile record with verified role
    const { error: profileUpsertErr } = await supabaseAdmin
      .from("profiles")
      .upsert({
        id: userId,
        email: email.trim(),
        name: name.trim(),
        phone: phone?.trim() || null,
        role: role,
        is_active: true,
        updated_at: new Date().toISOString(),
      });

    if (profileUpsertErr) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return new Response(JSON.stringify({ error: `Failed to create profile: ${profileUpsertErr.message}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Insert into staff_details
    const generatedCode = employeeCode || `EMP-${role.substring(0, 3)}-${Date.now().toString().slice(-4)}`;
    const { error: staffErr } = await supabaseAdmin.from("staff_details").insert({
      user_id: userId,
      employee_code: generatedCode,
      department: department || (role === "TECHNICIAN" ? "Field Operations" : "Management"),
      designation: designation || (role === "TECHNICIAN" ? "Service Technician" : role),
    });

    if (staffErr) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return new Response(JSON.stringify({ error: `Failed to create staff details: ${staffErr.message}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. If TECHNICIAN, create technician_profiles entry
    if (role === "TECHNICIAN") {
      const techId = `TECH-${Date.now().toString().slice(-4)}`;
      const { error: techProfileErr } = await supabaseAdmin.from("technician_profiles").insert({
        user_id: userId,
        technician_id: techId,
        availability_status: "AVAILABLE",
        skills: skills || ["RO Repair", "Installation", "Water Softener"],
      });

      if (techProfileErr) {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        return new Response(JSON.stringify({ error: `Failed to create technician profile: ${techProfileErr.message}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Staff account (${role}) provisioned successfully`,
        userId,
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

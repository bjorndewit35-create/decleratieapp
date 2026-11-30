// Supabase Edge Function: financial controller nodigt een medewerker uit per e-mail.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // Controleer dat de aanroeper financial controller is (met diens eigen rechten)
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: isFc, error: roleError } = await caller.rpc("has_role", { r: "financial_controller" });
  if (roleError || !isFc) return json({ error: "Alleen de financial controller mag uitnodigen" }, 403);

  const { email, full_name, employee_number, roles, redirect_to } = await req.json();
  if (!email || !full_name) return json({ error: "Naam en e-mailadres zijn verplicht" }, 400);

  const admin = createClient(url, serviceKey);
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name },
    redirectTo: redirect_to,
  });
  if (error) return json({ error: error.message }, 400);

  const { error: updateError } = await admin
    .from("profiles")
    .update({
      full_name,
      employee_number: employee_number || null,
      roles: roles?.length ? roles : ["medewerker"],
    })
    .eq("id", data.user.id);
  if (updateError) return json({ error: updateError.message }, 400);

  return json({ id: data.user.id });
});

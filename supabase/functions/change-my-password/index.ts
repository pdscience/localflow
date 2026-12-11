import { createClient } from "jsr:@supabase/supabase-js@2";
import { createServiceClient } from "../_shared/manager.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Cliente anon (chave publica do runtime) usado apenas para conferir a senha
// atual com signInWithPassword: nenhuma sessao do chamador e tocada por ele.
function createAnonClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    throw new Error("Configuração do servidor incompleta.");
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405);
  }

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = (await req.json()) as { currentPassword?: unknown; newPassword?: unknown };
  } catch {
    return json({ error: "Corpo inválido." }, 400);
  }

  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword) return json({ error: "Senha atual é obrigatória." }, 400);
  if (newPassword.length < 8) {
    return json({ error: "A senha precisa ter pelo menos 8 caracteres." }, 400);
  }

  // JWT do chamador (o deploy mantém verify_jwt ligado, como invite-client-user).
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Não autorizado." }, 401);

  let supabase: ReturnType<typeof createServiceClient>;
  try {
    supabase = createServiceClient();
  } catch {
    return json({ error: "Erro interno." }, 500);
  }

  const { data: caller, error: callerError } = await supabase.auth.getUser(token);
  if (callerError || !caller.user || !caller.user.email) {
    return json({ error: "Não autorizado." }, 401);
  }
  const userId = caller.user.id;
  const email = caller.user.email;

  // Confere a senha atual tentando entrar com ela num cliente anon.
  let anon: ReturnType<typeof createAnonClient>;
  try {
    anon = createAnonClient();
  } catch {
    return json({ error: "Erro interno." }, 500);
  }
  const { data: verified, error: verifyError } = await anon.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyError || !verified.user || verified.user.id !== userId) {
    return json({ error: "Senha atual incorreta." }, 401);
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
    password: newPassword,
  });
  if (updateError) {
    return json({ error: "Erro interno ao trocar a senha." }, 500);
  }

  // Zera a flag de troca forçada no servidor: o cliente nao tem UPDATE em
  // client_access, entao so a service_role limpa a coluna autoritativa.
  const { error: accessError } = await supabase
    .from("client_access")
    .update({ must_change_password: false })
    .eq("user_id", userId);
  if (accessError) {
    return json({ error: "Erro interno ao concluir a troca de senha." }, 500);
  }

  return json({ ok: true }, 200);
});

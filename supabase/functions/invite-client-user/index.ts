import { createServiceClient, ManagerAuthError, requireManagerForClient } from "../_shared/manager.ts";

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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Senha temporária aleatória (20+ caracteres) via crypto.getRandomValues.
// Nunca registrada em log; devolvida uma única vez na resposta 201.
function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let password = "";
  for (const byte of bytes) password += alphabet[byte % alphabet.length];
  return password;
}

function isAlreadyRegistered(error: { message?: string; code?: string; status?: number }): boolean {
  const haystack = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return error.status === 409 || haystack.includes("already") || haystack.includes("registered") || haystack.includes("exists");
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405);
  }

  let body: { clientId?: unknown; email?: unknown };
  try {
    body = (await req.json()) as { clientId?: unknown; email?: unknown };
  } catch {
    return json({ error: "Corpo inválido." }, 400);
  }

  const clientId = typeof body.clientId === "string" ? body.clientId : "";
  if (!clientId) return json({ error: "clientId é obrigatório." }, 400);

  try {
    await requireManagerForClient(req, clientId);
  } catch (error) {
    if (error instanceof ManagerAuthError) return json({ error: error.message }, error.status);
    return json({ error: "Erro interno." }, 500);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) return json({ error: "E-mail inválido." }, 400);

  const supabase = createServiceClient();
  const tempPassword = generateTempPassword();

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { portal_must_change_password: true },
  });
  if (createError || !created.user) {
    if (createError && isAlreadyRegistered(createError)) {
      return json({ error: "E-mail já cadastrado." }, 409);
    }
    return json({ error: "Erro interno ao criar o usuário." }, 500);
  }

  const userId = created.user.id;
  const { error: accessError } = await supabase.from("client_access").insert({
    user_id: userId,
    client_id: clientId.trim(),
    active: true,
    must_change_password: true,
  });
  if (accessError) {
    // Sem rollback o login órfão ficaria sem vínculo; tenta apagar o usuário criado.
    await supabase.auth.admin.deleteUser(userId).catch(() => undefined);
    const duplicate = accessError.code === "23505";
    return json(
      { error: duplicate ? "Este usuário já tem um acesso vinculado." : "Erro interno ao vincular o acesso." },
      duplicate ? 409 : 500,
    );
  }

  return json({ userId, tempPassword, clientId: clientId.trim() }, 201);
});

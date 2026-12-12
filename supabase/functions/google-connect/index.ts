import { createServiceClient, getManagerUser, ManagerAuthError } from "../_shared/manager.ts";
import {
  corsHeaders,
  GOOGLE_OAUTH_AUTH_URL,
  GOOGLE_OAUTH_SCOPES,
  googleCallbackUrl,
  requireEnv,
  signState,
  validateReturnTo,
} from "../_shared/google.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATE_TTL_MS = 10 * 60 * 1000; // exp(10min)

const json = (req: Request, body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  let body: { clientId?: unknown; returnTo?: unknown; return_to?: unknown; respondWithJson?: unknown };
  try {
    const raw = await req.text();
    body = raw ? (JSON.parse(raw) as typeof body) : {};
  } catch {
    return json(req, { error: "Corpo inválido." }, 400);
  }

  let userId: string;
  try {
    ({ userId } = await getManagerUser(req));
  } catch (error) {
    if (error instanceof ManagerAuthError) return json(req, { error: error.message }, error.status);
    return json(req, { error: "Erro interno." }, 500);
  }

  const supabase = createServiceClient();

  // clientId OPCIONAL; quando informado, exige posse. Mesmo 403 para
  // inexistente e não-pertencente (não revelar existência).
  let clientId = "";
  if (body.clientId !== undefined && body.clientId !== null && body.clientId !== "") {
    if (typeof body.clientId !== "string") return json(req, { error: "clientId inválido." }, 400);
    const trimmed = body.clientId.trim();
    if (!trimmed || !UUID_RE.test(trimmed)) return json(req, { error: "Acesso negado a este cliente." }, 403);
    clientId = trimmed;

    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("id")
      .eq("id", clientId)
      .eq("user_id", userId)
      .maybeSingle();
    if (clientError) return json(req, { error: "Erro interno ao validar o cliente." }, 500);
    if (!client) return json(req, { error: "Acesso negado a este cliente." }, 403);
  }

  const returnToRaw =
    typeof body.returnTo === "string" ? body.returnTo : typeof body.return_to === "string" ? body.return_to : null;
  const returnTo = validateReturnTo(returnToRaw);

  let clientIdSecret: string;
  let callbackUrl: string;
  try {
    clientIdSecret = requireEnv("GOOGLE_CLIENT_ID");
    requireEnv("GOOGLE_CLIENT_SECRET"); // conferido aqui; nunca impresso
    callbackUrl = googleCallbackUrl();
  } catch {
    return json(req, { error: "Integração Google não configurada no servidor." }, 500);
  }

  // Cria/atualiza google_connections(pending) — 1 conexão por gestor.
  const { data: existing, error: existingError } = await supabase
    .from("google_connections")
    .select("id, google_email, scopes, created_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (existingError) return json(req, { error: "Erro interno ao preparar a conexão." }, 500);

  const nowIso = new Date().toISOString();
  const scopes = [...GOOGLE_OAUTH_SCOPES];
  const { error: upsertError } = await supabase.from("google_connections").upsert(
    {
      user_id: userId,
      google_email: existing?.google_email ?? "",
      status: "pending",
      scopes,
      updated_at: nowIso,
    },
    { onConflict: "user_id" },
  );
  if (upsertError) return json(req, { error: "Erro interno ao preparar a conexão." }, 500);

  let state: string;
  try {
    state = await signState({
      clientId, // piloto/contexto quando informado; a conexão é da agência
      returnTo,
      exp: Date.now() + STATE_TTL_MS,
      userId, // assinado; verificado no callback
    });
  } catch {
    return json(req, { error: "Erro interno ao assinar o state." }, 500);
  }

  const consentUrl = new URL(GOOGLE_OAUTH_AUTH_URL);
  consentUrl.searchParams.set("client_id", clientIdSecret);
  consentUrl.searchParams.set("redirect_uri", callbackUrl);
  consentUrl.searchParams.set("response_type", "code");
  consentUrl.searchParams.set("scope", scopes.join(" "));
  consentUrl.searchParams.set("state", state);
  consentUrl.searchParams.set("access_type", "offline"); // refresh token; to confirm with owner
  consentUrl.searchParams.set("prompt", "consent"); // to confirm with owner
  // consentimento incremental (opcional): include_granted_scopes=true — to confirm with owner

  // Contrato padrão: 302 + Location. Browsers cross-origin + redirect:"manual"
  // recebem opaqueredirect (Location invisível); respondWithJson=true (opt-in
  // do cliente LocalFlow) devolve a MESMA URL em JSON, sem alterar o padrão.
  if (body.respondWithJson === true) {
    return json(req, { location: consentUrl.toString() }, 200);
  }
  return new Response(null, { status: 302, headers: { ...corsHeaders(req), Location: consentUrl.toString() } });
});

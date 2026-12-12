import { createServiceClient } from "../_shared/manager.ts";
import {
  appendGoogleStatus,
  corsHeaders,
  exchangeCodeForTokens,
  fetchJson,
  GOOGLE_OAUTH_USERINFO_URL,
  GOOGLE_OAUTH_SCOPES,
  sanitizeErrorMessage,
  validateReturnTo,
  verifyState,
  type GoogleStatePayload,
} from "../_shared/google.ts";

function redirect(location: string, req: Request): Response {
  return new Response(null, { status: 302, headers: { ...corsHeaders(req), Location: location } });
}

function errorRedirect(req: Request, returnTo = "/"): Response {
  return redirect(appendGoogleStatus(validateReturnTo(returnTo), "error"), req);
}

/** Console sanitizado: NUNCA imprime token, code, secret ou payload sensível. */
function safeLog(error: unknown): void {
  // Mensagem curta e sanitizada; nada de imprimir segredos/tokens/code.
  console.error(sanitizeErrorMessage(error).slice(0, 200));
}

async function tryFetchGoogleEmail(accessToken: string): Promise<string | null> {
  // "(+google_email se userinfo permitir)": qualquer falha aqui NÃO derruba a conexão.
  try {
    const info = await fetchJson<Record<string, unknown>>(GOOGLE_OAUTH_USERINFO_URL, {}, accessToken);
    const email = info.email;
    return typeof email === "string" && email.trim() ? email.trim() : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });

  const url = new URL(req.url);
  let payload: GoogleStatePayload | null = null;
  let returnTo = "/";

  try {
    if (req.method !== "GET" && req.method !== "POST") return errorRedirect(req);

    const stateParam = url.searchParams.get("state") ?? "";
    payload = await verifyState(stateParam); // lança se adulterado/expirado
    returnTo = validateReturnTo(payload.returnTo); // só allowlist; senão '/'

    if (url.searchParams.get("error")) throw new Error("google_consent_denied");
    const code = url.searchParams.get("code") ?? "";
    if (!code) throw new Error("missing_code");

    const userId = payload.userId;
    if (!userId) throw new Error("missing_manager");

    const supabase = createServiceClient();

    const { data: existingConn, error: connError } = await supabase
      .from("google_connections")
      .select("id, google_email, scopes")
      .eq("user_id", userId)
      .maybeSingle();
    if (connError) throw new Error("connection_lookup_failed");

    let connectionId = existingConn?.id ?? null;
    if (!connectionId) {
      const { data: created, error: createError } = await supabase
        .from("google_connections")
        .insert({
          user_id: userId,
          google_email: "",
          status: "pending",
          scopes: [...GOOGLE_OAUTH_SCOPES],
        })
        .select("id")
        .maybeSingle();
      if (createError || !created?.id) throw new Error("connection_create_failed");
      connectionId = created.id;
    }

    const tokens = await exchangeCodeForTokens(code); // segredos ficam no servidor

    // refresh_token: usa o novo; se o Google não reenviar, preserva o existente.
    let refreshToken = tokens.refreshToken;
    if (!refreshToken) {
      const { data: existingToken, error: tokenLookupError } = await supabase
        .from("google_tokens")
        .select("refresh_token")
        .eq("connection_id", connectionId)
        .maybeSingle();
      if (tokenLookupError) throw new Error("token_lookup_failed");
      refreshToken = existingToken?.refresh_token ?? null;
    }
    if (!refreshToken) throw new Error("missing_refresh_token");

    const { error: tokenError } = await supabase.from("google_tokens").upsert(
      {
        connection_id: connectionId,
        refresh_token: refreshToken,
        access_token: tokens.accessToken,
        expires_at: tokens.expiresAt,
      },
      { onConflict: "connection_id" },
    );
    if (tokenError) throw new Error("token_store_failed"); // nunca logar o token

    const googleEmail = (await tryFetchGoogleEmail(tokens.accessToken)) ?? existingConn?.google_email ?? "";

    const { error: updateError } = await supabase
      .from("google_connections")
      .update({
        status: "connected",
        google_email: googleEmail,
        scopes: existingConn?.scopes?.length ? existingConn.scopes : [...GOOGLE_OAUTH_SCOPES],
        updated_at: new Date().toISOString(),
      })
      .eq("id", connectionId);
    if (updateError) throw new Error("connection_update_failed");

    return redirect(appendGoogleStatus(returnTo, "connected"), req);
  } catch (error) {
    // Sem vazar token/code/secret; só uma mensagem curta sanitizada.
    safeLog(error);
    // Marca a conexão como error (não apaga tokens existentes; sync mantém últimos dados).
    try {
      if (payload?.userId) {
        const supabase = createServiceClient();
        await supabase
          .from("google_connections")
          .update({ status: "error", updated_at: new Date().toISOString() })
          .eq("user_id", payload.userId);
      }
    } catch {
      /* falha ao marcar status não muda a resposta */
    }
    return errorRedirect(req, returnTo);
  }
});

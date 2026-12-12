import { supabase } from "@/utils/supabase";
import type { GoogleConnectionRow, SyncLogRow } from "@/types/database";

// ---------------------------------------------------------------------------
// API da integração Google Business Profile (Fase 2, somente leitura).
// Segredos/tokens NUNCA tocam o front: aqui só saem chamadas a Edge
// Functions e leitura das tabelas permitidas pela RLS (nunca google_tokens).
// ---------------------------------------------------------------------------

export interface GoogleSyncRequest {
  /** Um cliente; omitido = todos os clientes conectados do gestor. */
  clientId?: string;
  /** Prévia: nenhuma escrita; devolve o plano de reconciliação. */
  dryRun?: boolean;
  /** Confirmação explícita do gestor: aplica a reconciliação da primeira sync. */
  applyReconciliation?: boolean;
}

export interface SyncError {
  clientId: string;
  error: string;
}

export interface ReconciliationSummary {
  needed: boolean;
  applied: boolean;
  /** Avaliações manuais casadas com linhas do Google (autor + data + nota + texto normalizados). */
  matches: unknown[];
  /** Linhas manuais sem par no Google (arquivadas em pre_google_backup ao aplicar). */
  unmatchedManual: unknown[];
  /** Linhas do Google sem par manual (inseridas ao aplicar). */
  unmatchedGoogle: unknown[];
  metricReplaceableManual?: unknown[];
  metricIncomingLabels?: string[];
}

export interface SyncPlan {
  clientId: string;
  reconciliation?: ReconciliationSummary;
  profilePatch?: Record<string, unknown>;
  reviewsToUpsert?: unknown[];
  metricsToUpsert?: unknown[];
  projectedUpsertedReviews?: number;
  projectedUpsertedMetrics?: number;
}

export interface SyncResult {
  clients: number;
  upsertedReviews: number;
  upsertedMetrics: number;
  errors: SyncError[];
  dryRun?: boolean;
  plans?: SyncPlan[];
}

const GOOGLE_SYNC_FUNCTION = "google-sync";
const GOOGLE_CONNECT_FUNCTION = "google-connect";

const failure = (message: string, fallback: string): Error => new Error(message || fallback);

/** Extrai {error} do corpo da Edge Function; cai para mensagem genérica em pt-BR. */
async function invokeErrorMessage(error: unknown, fallback: string): Promise<string> {
  const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (typeof context?.json === "function") {
    try {
      const payload = (await context.json()) as { error?: unknown } | null;
      if (payload && typeof payload.error === "string" && payload.error) return payload.error;
    } catch {
      // Corpo sem JSON legível: usa a mensagem genérica.
    }
  }
  return fallback;
}

/** Conexão Google da agência (nunca lê google_tokens). */
export async function getGoogleConnection(): Promise<GoogleConnectionRow | null> {
  const result = await supabase.from("google_connections").select("*").maybeSingle();
  if (result.error) throw failure(result.error.message, "Não foi possível carregar a conexão Google.");
  return result.data ?? null;
}

/** Último registro de sync_logs (source='google'); filtra por cliente quando informado. */
export async function getLastSync(clientId?: string): Promise<SyncLogRow | null> {
  let query = supabase
    .from("sync_logs")
    .select("*")
    .eq("source", "google")
    .order("started_at", { ascending: false })
    .limit(1);
  if (clientId) query = query.eq("client_id", clientId);

  const result = await query.maybeSingle();
  if (result.error) throw failure(result.error.message, "Não foi possível carregar a última sincronização.");
  return result.data ?? null;
}

/**
 * Inicia o OAuth da conta Google da agência. O access token da sessão vai
 * SOMENTE no header Authorization (nunca na URL); a resposta 302 da Edge
 * Function é seguida manualmente para a URL de consentimento do Google.
 */
export async function startGoogleConnect(returnTo: string): Promise<void> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw failure(sessionError.message, "Sessão expirada. Entre novamente.");
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sessão expirada. Entre novamente.");

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
  if (!supabaseUrl) throw new Error("Configuração do Supabase ausente (VITE_SUPABASE_URL).");
  const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? "";

  const url = supabaseUrl.replace(/\/+$/, "") + "/functions/v1/" + GOOGLE_CONNECT_FUNCTION;
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + accessToken,
    apikey: publishableKey,
  };

  const postGoogleConnect = (extraBody: Record<string, unknown> = {}): Promise<Response> =>
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ returnTo, ...extraBody }),
      redirect: "manual",
    });

  const readLocationHeader = (response: Response): string | null =>
    response.headers.get("Location") ?? response.headers.get("location");

  const readJsonLocation = async (response: Response): Promise<string | null> => {
    const withJson = response as Response & { json?: () => Promise<unknown> };
    if (typeof withJson.json !== "function") return null;
    try {
      const payload = (await withJson.json()) as { location?: unknown } | null;
      return payload && typeof payload.location === "string" && payload.location ? payload.location : null;
    } catch {
      return null;
    }
  };

  const isRedirect = (response: Response): boolean =>
    response.status === 301 ||
    response.status === 302 ||
    response.status === 303 ||
    response.status === 307 ||
    response.status === 308;

  const navigateTo = (location: string): void => window.location.assign(location);

  let response = await postGoogleConnect();
  let location = readLocationHeader(response);

  if (!location && response.ok) location = await readJsonLocation(response);

  if (!location) {
    const responseType = (response as Response & { type?: string }).type;
    const canRetry =
      responseType === "opaqueredirect" ||
      isRedirect(response) ||
      response.ok ||
      response.status === 301 ||
      response.status === 302;

    if (canRetry) {
      // Browser + cross-origin + redirect:"manual" => opaqueredirect: Location
      // não é exposto. Repete pedindo a MESMA URL em JSON (respondWithJson;
      // contrato 302 Location por padrão inalterado). Token só no Authorization.
      response = await postGoogleConnect({ respondWithJson: true });
      location = readLocationHeader(response) ?? (response.ok ? await readJsonLocation(response) : null);
    }
  }

  if (location) {
    navigateTo(location);
    return;
  }

  if (response.ok) throw new Error("Resposta inesperada da integração Google.");
  if (isRedirect(response)) throw new Error("Resposta de redirect sem destino (Location).");

  let serverMessage = "";
  const withJson = response as Response & { json?: () => Promise<unknown> };
  if (typeof withJson.json === "function") {
    try {
      const payload = (await withJson.json()) as { error?: unknown } | null;
      if (payload && typeof payload.error === "string") serverMessage = payload.error;
    } catch {
      // Corpo sem JSON legível.
    }
  }
  throw new Error(serverMessage || "Não foi possível iniciar a conexão com o Google.");
}


/**
 * Latest source='google' sync_logs for a client: returns true when latest
 * status='error', false when another status, null when no log/cannot read.
 * Sanitized: never reads/returns raw error text; filters by client_id + source.
 */
export async function getLastSyncError(clientId: string): Promise<boolean | null> {
  const result = await supabase
    .from("sync_logs")
    .select("status")
    .eq("client_id", clientId)
    .eq("source", "google")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (result.error) return null;
  if (!result.data) return null;
  return result.data.status === "error";
}

/** Sincronização manual ou prévia/aplicação de reconciliação. */
export async function requestGoogleSync(options: GoogleSyncRequest = {}): Promise<SyncResult> {
  const body: Record<string, unknown> = {};
  if (options.clientId) body.clientId = options.clientId;
  if (options.dryRun === true) body.dryRun = true;
  if (options.applyReconciliation === true && options.dryRun !== true) body.applyReconciliation = true;

  const { data, error } = await supabase.functions.invoke(GOOGLE_SYNC_FUNCTION, { body });
  if (error) {
    throw new Error(await invokeErrorMessage(error, "Não foi possível sincronizar com o Google."));
  }
  return (data ?? {}) as SyncResult;
}

/** Revoga/apaga tokens e marca a conexão como pending (Edge Function). */
export async function disconnectGoogle(): Promise<void> {
  const { error } = await supabase.functions.invoke(GOOGLE_SYNC_FUNCTION, { body: { disconnect: true } });
  if (error) {
    throw new Error(await invokeErrorMessage(error, "Não foi possível desconectar o Google."));
  }
}

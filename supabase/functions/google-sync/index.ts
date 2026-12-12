import { createServiceClient, getManagerUser, ManagerAuthError } from "../_shared/manager.ts";
import {
  type GoogleStoredTokens,
} from "../_shared/google.ts";
import {
  constantTimeEqual,
  corsHeaders,
  ensureAccessToken,
  fetchLocationProfile,
  fetchPerformanceMetrics,
  fetchReviews,
  GoogleAuthError,
  requireEnv,
  sanitizeErrorMessage,
} from "../_shared/google.ts";
import {
  type GooglePerformanceInput,
  type GoogleProfileInput,
  type GoogleReviewInput,
  planReconciliation,
  toMetricUpserts,
  toProfilePatch,
} from "../_shared/googleSync.ts";

// ---------------------------------------------------------------------------
// Tipos locais (schema 0004; ver src/types/database.ts)
// ---------------------------------------------------------------------------

interface SyncClient {
  id: string;
  user_id: string;
  name?: string;
  google_location_id: string | null;
  google_reconciled_at: string | null;
  [key: string]: unknown;
}

interface ReviewRowLocal {
  id: string;
  client_id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
  replied: boolean;
  google_review_id: string | null;
  [key: string]: unknown;
}

interface MetricRowLocal {
  id: string;
  client_id: string;
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
  period: string;
}

interface SyncResult {
  clients: number;
  upsertedReviews: number;
  upsertedMetrics: number;
  errors: { clientId: string; error: string }[];
  dryRun?: boolean;
  plans?: ClientPlan[];
}

interface ReconciliationPlanSummary {
  needed: boolean;
  applied: boolean;
  matches: { manualId: string; google: GoogleReviewInput }[];
  unmatchedManual: ReviewRowLocal[];
  unmatchedGoogle: GoogleReviewInput[];
  metricReplaceableManual: MetricRowLocal[];
  metricIncomingLabels: string[];
}

interface ClientPlan {
  clientId: string;
  reconciliation?: ReconciliationPlanSummary;
  profilePatch: Partial<GoogleProfileInput>;
  reviewsToUpsert: GoogleReviewInput[];
  metricsToUpsert: Omit<MetricRowLocal, "id">[];
  projectedUpsertedReviews: number;
  projectedUpsertedMetrics: number;
}

interface ClientRunResult {
  clientId: string;
  upsertedReviews?: number;
  upsertedMetrics?: number;
  plan?: ClientPlan;
  error?: string;
}

const SOURCE = "google";
const SITE_VISITS_LABEL = "Visitas ao site"; // manual preservada (spec §6.7)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(req: Request, body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

function safeError(error: unknown): string {
  return sanitizeErrorMessage(error).slice(0, 500);
}

// ---------------------------------------------------------------------------
// Sync logs
// ---------------------------------------------------------------------------

async function insertSyncLog(
  supabase: ReturnType<typeof createServiceClient>,
  entry: {
    clientId: string;
    status: "success" | "error";
    startedAt: string;
    records?: number;
    error?: string | null;
    detalhe?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.from("sync_logs").insert({
    client_id: entry.clientId,
    source: SOURCE,
    status: entry.status,
    started_at: entry.startedAt,
    finished_at: new Date().toISOString(),
    records: entry.records ?? 0,
    error: entry.error ? safeError(entry.error).slice(0, 500) : null,
    detalhe: entry.detalhe ?? {},
  });
  if (error) throw new Error("sync_logs insert failed.");
}

// ---------------------------------------------------------------------------
// Google output mapping (somente campos entregues; nada é inventado).
// Formato exato da API: to confirm with owner (spike §2). Mapeamento tolerante.
// ---------------------------------------------------------------------------

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function asBoolean(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}

function mapStarRating(v: unknown): number | undefined {
  const n = asNumber(v);
  if (n !== undefined) return n;
  // Algumas APIs usam enum; só converte rótulos inequívocos.
  if (v === "ONE") return 1;
  if (v === "TWO") return 2;
  if (v === "THREE") return 3;
  if (v === "FOUR") return 4;
  if (v === "FIVE") return 5;
  return undefined;
}

function dateOnly(v: unknown): string | undefined {
  const s = asString(v);
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return undefined;
}

function mapReviews(raw: unknown[]): GoogleReviewInput[] {
  const out: GoogleReviewInput[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    const reviewer = (typeof r.reviewer === "object" && r.reviewer !== null ? r.reviewer : {}) as Record<string, unknown>;
    const id = asString(r.id) ?? asString(r.reviewId) ?? asString(r.review_id) ?? asString(r.name);
    const author = asString(r.author) ?? asString(reviewer.displayName) ?? asString(r.authorName);
    const rating = mapStarRating(r.rating) ?? mapStarRating(r.starRating) ?? mapStarRating(r.stars);
    const text = asString(r.text) ?? asString(r.comment) ?? asString(r.reviewText) ?? "";
    const date = dateOnly(r.date) ?? dateOnly(r.createTime) ?? dateOnly(r.createdAt) ?? dateOnly(r.updateTime);
    if (!id || !author || rating === undefined || !date) continue; // não inventar
    const replyPresent =
      typeof r.reviewReply === "object" && r.reviewReply !== null
        ? true
        : typeof r.reply === "object" && r.reply !== null
          ? true
          : undefined;
    const replied = asBoolean(r.replied) ?? asBoolean(r.hasReply) ?? replyPresent ?? false;
    out.push({ id, author, rating, text, date, replied });
  }
  return out;
}

function mapProfile(raw: Record<string, unknown>): GoogleProfileInput {
  const p: GoogleProfileInput = {};
  const name = asString(raw.name) ?? asString(raw.title);
  if (name !== undefined) p.name = name;
  const category = asString(raw.category) ?? asString(raw.primaryCategory);
  if (category !== undefined) p.category = category;
  const address = asString(raw.address) ?? asString(raw.formattedAddress);
  if (address !== undefined) p.address = address;
  const phone = asString(raw.phone) ?? asString(raw.primaryPhone) ?? asString(raw.phoneNumber);
  if (phone !== undefined) p.phone = phone;
  const hours = asString(raw.hours) ?? asString(raw.regularHours) ?? asString(raw.formattedHours);
  if (hours !== undefined) p.hours = hours;
  const photos = asNumber(raw.photos) ?? asNumber(raw.photoCount) ?? asNumber(raw.mediaCount);
  if (photos !== undefined) p.photos = photos;
  const posts = asNumber(raw.posts) ?? asNumber(raw.postCount);
  if (posts !== undefined) p.posts = posts;
  const verified = asBoolean(raw.verified) ?? asBoolean(raw.verificationStatus);
  if (verified !== undefined) p.verified = verified;
  const profileUrl = asString(raw.profile_url) ?? asString(raw.profileUrl) ?? asString(raw.url);
  if (profileUrl !== undefined) p.profile_url = profileUrl;
  return p;
}

function mapMetrics(raw: unknown[]): GooglePerformanceInput[] {
  const out: GooglePerformanceInput[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const m = item as Record<string, unknown>;
    const label = asString(m.label) ?? asString(m.name);
    const valueRaw = m.value;
    const value = asString(valueRaw) ?? (asNumber(valueRaw) !== undefined ? String(asNumber(valueRaw)) : undefined);
    const delta = asString(m.delta) ?? asString(m.change) ?? "";
    const trendRaw = asString(m.trend);
    const trend = trendRaw === "up" || trendRaw === "down" || trendRaw === "flat" ? trendRaw : "flat";
    if (!label || value === undefined) continue;
    out.push({ label, value, delta, trend });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Per-client pipeline
// ---------------------------------------------------------------------------

interface RunOptions {
  dryRun: boolean;
  applyReconciliation: boolean;
  scheduled: boolean;
}

async function runClient(
  supabase: ReturnType<typeof createServiceClient>,
  client: SyncClient,
  opts: RunOptions,
): Promise<ClientRunResult> {
  const clientId = client.id;
  const startedAt = new Date().toISOString();
  let upsertedReviews = 0;
  let upsertedMetrics = 0;

  try {
    // 1) token válido (renovação automática; persistido só quando não dryRun)
    const { data: connRows, error: connError } = await supabase
      .from("google_connections")
      .select("id, status")
      .eq("user_id", client.user_id)
      .eq("status", "connected")
      .maybeSingle();
    if (connError) throw new Error("google_connection lookup failed.");
    if (!connRows?.id) throw new Error("google_connection_not_connected");

    const connectionId = connRows.id;
    const { data: tokenRow, error: tokenError } = await supabase
      .from("google_tokens")
      .select("connection_id, refresh_token, access_token, expires_at")
      .eq("connection_id", connectionId)
      .maybeSingle();
    if (tokenError) throw new Error("google_tokens lookup failed.");
    if (!tokenRow) throw new GoogleAuthError("expired");

    const storedTokens: GoogleStoredTokens = {
      connection_id: String(tokenRow.connection_id),
      refresh_token: String(tokenRow.refresh_token ?? ""),
      access_token: String(tokenRow.access_token ?? ""),
      expires_at: String(tokenRow.expires_at ?? ""),
    };

    const accessToken = await ensureAccessToken(
      storedTokens,
      opts.dryRun
        ? undefined
        : async (updated) => {
            const { error } = await supabase
              .from("google_tokens")
              .update({
                access_token: updated.access_token,
                expires_at: updated.expires_at,
                refresh_token: updated.refresh_token,
              })
              .eq("connection_id", updated.connection_id);
            if (error) throw new Error("google_tokens renewal persist failed.");
          },
    );

    // 2) location
    const locationName = typeof client.google_location_id === "string" ? client.google_location_id.trim() : "";
    if (!locationName) throw new Error("cliente sem location vinculado (clients.google_location_id).");

    // 3) perfil
    const rawProfile = await fetchLocationProfile(accessToken, locationName);
    const profileInput = mapProfile(rawProfile);
    const profilePatch = toProfilePatch(profileInput);

    // 4) reviews
    const rawReviews = await fetchReviews(accessToken, locationName);
    const googleReviews = mapReviews(rawReviews);

    // 5) métricas (só o que a API entregar)
    const period = new Date().toISOString().slice(0, 7); // YYYY-MM
    const rawMetrics = await fetchPerformanceMetrics(accessToken, locationName, period);
    const performanceValues = mapMetrics(rawMetrics);
    const metricUpserts = toMetricUpserts(clientId, period, performanceValues);

    // -----------------------------------------------------------------------
    // Reconciliação da primeira sync (spec §6.7; clients.google_reconciled_at nulo)
    // -----------------------------------------------------------------------
    const needsReconciliation = !client.google_reconciled_at;
    const applyReconciliation = opts.applyReconciliation && needsReconciliation && !opts.dryRun;

    let reconciliationSummary: ReconciliationPlanSummary | undefined;
    let reconciliationPlan: ReturnType<typeof planReconciliation> | null = null;
    let metricReplaceableManual: MetricRowLocal[] = [];
    let metricIncomingLabels: string[] = [];

    if (needsReconciliation) {
      const { data: manualRows, error: manualError } = await supabase
        .from("reviews")
        .select("*")
        .eq("client_id", clientId)
        .is("google_review_id", null);
      if (manualError) throw new Error("reviews lookup failed.");

      const manual = (manualRows ?? []).map((r) => ({
        ...(r as Record<string, unknown>),
        rating: Number((r as Record<string, unknown>).rating ?? 0),
      })) as unknown as ReviewRowLocal[];
      // planReconciliation espera ReviewRow; campos usados são id/author/rating/text/date.
      reconciliationPlan = planReconciliation(
        manual as never,
        googleReviews,
      );

      // Métricas por rótulo: linhas manuais com label mapeado pelo Google são
      // arquivadas/substituídas; 'Visitas ao site' manual é preservada.
      metricIncomingLabels = [...new Set(metricUpserts.map((m) => m.label))].filter(
        (label) => label !== SITE_VISITS_LABEL,
      );
      if (metricIncomingLabels.length > 0) {
        const { data: metricRows, error: metricLookupError } = await supabase
          .from("performance_metrics")
          .select("*")
          .eq("client_id", clientId)
          .eq("period", period)
          .in("label", metricIncomingLabels)
          .neq("label", SITE_VISITS_LABEL);
        if (metricLookupError) throw new Error("performance_metrics lookup failed.");
        metricReplaceableManual = (metricRows ?? []) as unknown as MetricRowLocal[];
      }

      reconciliationSummary = {
        needed: true,
        applied: false, // ajustado abaixo quando applyReconciliation
        matches: reconciliationPlan.matches as { manualId: string; google: GoogleReviewInput }[],
        unmatchedManual: reconciliationPlan.unmatchedManual as unknown as ReviewRowLocal[],
        unmatchedGoogle: reconciliationPlan.unmatchedGoogle,
        metricReplaceableManual,
        metricIncomingLabels,
      };
    }

    if (opts.dryRun) {
      // Nenhuma escrita; devolve o plano. (sync_logs também não é tocado.)
      return {
        clientId,
        upsertedReviews: googleReviews.length, // projetado
        upsertedMetrics: metricUpserts.length, // projetado
        plan: {
          clientId,
          reconciliation: reconciliationSummary,
          profilePatch: profilePatch as Partial<GoogleProfileInput>,
          reviewsToUpsert: googleReviews,
          metricsToUpsert: metricUpserts as Omit<MetricRowLocal, "id">[],
          projectedUpsertedReviews: googleReviews.length,
          projectedUpsertedMetrics: metricUpserts.length,
        },
      };
    }

    // -----------------------------------------------------------------------
    // Reconciliação apply (backup ANTES de remover/substituir; match recebe id)
    // -----------------------------------------------------------------------
    if (applyReconciliation && reconciliationPlan) {
      const plan = reconciliationPlan;

      // (1) matching rows recebem google_review_id
      for (const match of plan.matches) {
        const { error } = await supabase
          .from("reviews")
          .update({ google_review_id: match.google.id })
          .eq("id", match.manualId);
        if (error) throw new Error("reviews match update failed.");
      }

      // (2) unmatchedManual: backup em pre_google_backup ANTES de remover
      const unmatchedManual = plan.unmatchedManual as unknown as ReviewRowLocal[];
      if (unmatchedManual.length > 0) {
        const backupRows = unmatchedManual.map((row) => ({
          client_id: clientId,
          origem: "reviews",
          payload: row,
        }));
        const { error: backupError } = await supabase.from("pre_google_backup").insert(backupRows);
        if (backupError) throw new Error("pre_google_backup insert failed."); // nunca remover sem backup

        const ids = unmatchedManual.map((row) => row.id).filter(Boolean);
        if (ids.length > 0) {
          const { error: deleteError } = await supabase.from("reviews").delete().in("id", ids);
          if (deleteError) throw new Error("reviews unmatched delete failed.");
        }
      }

      // (3) métricas por rótulo: backup antes de substituir
      if (metricReplaceableManual.length > 0) {
        const backupRows = metricReplaceableManual.map((row) => ({
          client_id: clientId,
          origem: "performance_metrics",
          payload: row,
        }));
        const { error: metricBackupError } = await supabase.from("pre_google_backup").insert(backupRows);
        if (metricBackupError) throw new Error("pre_google_backup (metrics) insert failed.");
        // upsert por (client_id,label,period) substitui o valor manual após backup
      }

      // unmatchedGoogle é inserido no upsert abaixo (todas as reviews Google são upsertadas;
      // as casadas já têm google_review_id; as não-casadas entram novas).
    }

    // -----------------------------------------------------------------------
    // Upserts — reviews por (client_id,google_review_id); métricas por (client_id,label,period)
    // -----------------------------------------------------------------------
    for (const review of googleReviews) {
      const row = {
        client_id: clientId,
        author: review.author,
        rating: review.rating,
        text: review.text,
        date: review.date,
        replied: review.replied,
        google_review_id: review.id,
      };

      const { data: existing, error: existingError } = await supabase
        .from("reviews")
        .select("id")
        .eq("client_id", clientId)
        .eq("google_review_id", review.id)
        .maybeSingle();
      if (existingError) throw new Error("reviews lookup failed.");

      if (existing?.id) {
        const { error } = await supabase.from("reviews").update(row).eq("id", existing.id);
        if (error) throw new Error("reviews update failed.");
      } else {
        const { error } = await supabase.from("reviews").insert(row);
        if (error) throw new Error("reviews insert failed.");
      }
      upsertedReviews++;
    }

    if (metricUpserts.length > 0) {
      const { error: metricsError } = await supabase
        .from("performance_metrics")
        .upsert(metricUpserts as Omit<MetricRowLocal, "id">[] as never, { onConflict: "client_id,label,period" });
      if (metricsError) throw new Error("performance_metrics upsert failed.");
      upsertedMetrics += metricUpserts.length;
    }

    // google_profiles patch + last_synced_at
    const nowIso = new Date().toISOString();
    const { data: profileRow, error: profileLookupError } = await supabase
      .from("google_profiles")
      .select("client_id")
      .eq("client_id", clientId)
      .maybeSingle();
    if (profileLookupError) throw new Error("google_profiles lookup failed.");

    if (profileRow?.client_id) {
      const { error } = await supabase
        .from("google_profiles")
        .update({ ...profilePatch, last_synced_at: nowIso })
        .eq("client_id", clientId);
      if (error) throw new Error("google_profiles update failed.");
    } else {
      const { error } = await supabase.from("google_profiles").insert({
        client_id: clientId,
        name: "",
        category: "",
        address: "",
        phone: "",
        hours: "",
        photos: 0,
        posts: 0,
        completeness: 0, // não vem da API; nunca inventar
        verified: false,
        ...profilePatch,
        last_synced_at: nowIso,
      });
      if (error) throw new Error("google_profiles insert failed.");
    }

    // clients.google_reconciled_at
    if (applyReconciliation) {
      const { error } = await supabase.from("clients").update({ google_reconciled_at: nowIso }).eq("id", clientId);
      if (error) throw new Error("clients.google_reconciled_at update failed.");
      if (reconciliationSummary) reconciliationSummary.applied = true;
    }

    // sync_logs sempre (não-dry-run)
    await insertSyncLog(supabase, {
      clientId,
      status: "success",
      startedAt,
      records: upsertedReviews + upsertedMetrics,
      error: null,
      detalhe: {
        profile: true,
        upsertedReviews,
        upsertedMetrics,
        reconciliation: reconciliationSummary
          ? {
              needed: reconciliationSummary.needed,
              applied: reconciliationSummary.applied,
              matches: reconciliationSummary.matches.length,
              unmatchedManual: reconciliationSummary.unmatchedManual.length,
              unmatchedGoogle: reconciliationSummary.unmatchedGoogle.length,
            }
          : { needed: false },
      },
    });

    return { clientId, upsertedReviews, upsertedMetrics };
  } catch (error) {
    const message = safeError(error);
    // erro de um cliente não derruba os outros
    if (!opts.dryRun) {
      try {
        await insertSyncLog(supabase, {
          clientId,
          status: "error",
          startedAt,
          records: 0,
          error: message,
        });
      } catch {
        /* log failure não mascara o erro original; contado em errors */
      }
    }
    if (error instanceof GoogleAuthError && error.code === "expired" && !opts.dryRun) {
      try {
        const { error: expiredError } = await supabase
          .from("google_connections")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("user_id", client.user_id);
        if (expiredError) throw expiredError;
      } catch {
        /* erro original já registrado; falha de status não derruba outros clientes */
      }
    }
    return { clientId, error: message };
  }
}

// ---------------------------------------------------------------------------
// Disconnect (revoga/apaga tokens; marca status pending)
// ---------------------------------------------------------------------------

async function disconnectGoogle(supabase: ReturnType<typeof createServiceClient>, userId: string): Promise<void> {
  const { data: conn, error: connError } = await supabase
    .from("google_connections")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (connError) throw new Error("google_connection lookup failed.");
  if (!conn?.id) return; // nada a desconectar

  // Revogação no Google é best-effort; apagar tokens localmente é obrigatório.
  try {
    const { data: token } = await supabase
      .from("google_tokens")
      .select("refresh_token")
      .eq("connection_id", conn.id)
      .maybeSingle();
    const refreshToken = token?.refresh_token;
    if (typeof refreshToken === "string" && refreshToken) {
      // GOOGLE_OAUTH_REVOKE_URL: to confirm with owner. Nunca logar o token.
      const { GOOGLE_OAUTH_REVOKE_URL } = await import("../_shared/google.ts");
      await fetch(GOOGLE_OAUTH_REVOKE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: refreshToken }),
      });
    }
  } catch {
    /* revogação remota best-effort */
  }

  const { error: deleteError } = await supabase.from("google_tokens").delete().eq("connection_id", conn.id);
  if (deleteError) throw new Error("google_tokens delete failed.");
  const { error: updateError } = await supabase
    .from("google_connections")
    .update({ status: "pending", updated_at: new Date().toISOString() })
    .eq("id", conn.id);
  if (updateError) throw new Error("google_connections disconnect failed.");
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  let body: {
    clientId?: unknown;
    dryRun?: unknown;
    applyReconciliation?: unknown;
    disconnect?: unknown;
  };
  try {
    const raw = await req.text();
    body = raw ? (JSON.parse(raw) as typeof body) : {};
    if (typeof body !== "object" || body === null || Array.isArray(body)) return json(req, { error: "Corpo inválido." }, 400);
  } catch {
    return json(req, { error: "Corpo inválido." }, 400);
  }

  const supabase = createServiceClient();

  // (b) agendado = header x-cron-secret == GOOGLE_CRON_SECRET (comparação constante)
  const cronHeader = req.headers.get("x-cron-secret");
  const scheduled = cronHeader !== null;

  if (scheduled) {
    let cronSecret: string;
    try {
      cronSecret = requireEnv("GOOGLE_CRON_SECRET");
    } catch {
      return json(req, { error: "Erro interno." }, 500);
    }
    if (!cronSecret || !constantTimeEqual(cronHeader ?? "", cronSecret)) {
      return json(req, { error: "Não autorizado." }, 401);
    }

    // sem clientId = todos os clientes conectados do(s) gestor(es)
    let clients: SyncClient[] = [];
    const { data: connectedConnections, error: connectionsError } = await supabase
      .from("google_connections")
      .select("user_id")
      .eq("status", "connected");
    if (connectionsError) return json(req, { error: "Erro interno." }, 500);

    const connectedUserIds = [
      ...new Set(
        (connectedConnections ?? [])
          .map((c) => (typeof (c as { user_id?: unknown }).user_id === "string" ? (c as { user_id: string }).user_id : null))
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    if (connectedUserIds.length > 0) {
      const { data: rows, error: clientsError } = await supabase.from("clients").select("*").in("user_id", connectedUserIds);
      if (clientsError) return json(req, { error: "Erro interno." }, 500);
      clients = (rows ?? []) as unknown as SyncClient[];
    }

    const results = await Promise.all(
      clients.map((client) =>
        runClient(supabase, client, { dryRun: false, applyReconciliation: false, scheduled: true }).catch(
          (error): ClientRunResult => ({ clientId: client.id, error: safeError(error) }),
        ),
      ),
    );

    return json(req, summarize(results, false), 200);
  }

  // (a) manual = JWT de gestor
  let userId: string;
  try {
    ({ userId } = await getManagerUser(req));
  } catch (error) {
    if (error instanceof ManagerAuthError) return json(req, { error: error.message }, error.status);
    return json(req, { error: "Erro interno." }, 500);
  }

  if (body.disconnect === true) {
    try {
      await disconnectGoogle(supabase, userId);
    } catch {
      return json(req, { error: "Erro interno ao desconectar." }, 500);
    }
    return json(req, { ok: true, disconnected: true }, 200);
  }

  const dryRun = body.dryRun === true;
  const applyReconciliation = body.applyReconciliation === true;

  let clientId = "";
  if (body.clientId !== undefined && body.clientId !== null && body.clientId !== "") {
    if (typeof body.clientId !== "string") return json(req, { error: "clientId inválido." }, 400);
    const trimmed = body.clientId.trim();
    // Mesmo 403 para inexistente e não-pertencente (não revelar existência).
    if (!trimmed || !UUID_RE.test(trimmed)) return json(req, { error: "Acesso negado a este cliente." }, 403);
    clientId = trimmed;

    const { data: owned, error: ownedError } = await supabase
      .from("clients")
      .select("id")
      .eq("id", clientId)
      .eq("user_id", userId)
      .maybeSingle();
    if (ownedError) return json(req, { error: "Erro interno." }, 500);
    if (!owned) return json(req, { error: "Acesso negado a este cliente." }, 403);
  }

  let clientsQuery = supabase.from("clients").select("*").eq("user_id", userId);
  if (clientId) clientsQuery = clientsQuery.eq("id", clientId);

  const { data: clientRows, error: clientsError } = await clientsQuery;
  if (clientsError) return json(req, { error: "Erro interno." }, 500);
  const clients = (clientRows ?? []) as unknown as SyncClient[];

  const results = await Promise.all(
    clients.map((client) =>
      runClient(supabase, client, { dryRun, applyReconciliation, scheduled: false }).catch(
        (error): ClientRunResult => ({ clientId: client.id, error: safeError(error) }),
      ),
    ),
  );

  const summary = summarize(results, dryRun);
  if (dryRun) summary.plans = results.flatMap((r) => (r.plan ? [r.plan] : []));
  return json(req, summary, 200);
});

function summarize(results: ClientRunResult[], dryRun: boolean): SyncResult {
  const errors = results
    .filter((r): r is ClientRunResult & { error: string } => typeof r.error === "string" && r.error.length > 0)
    .map((r) => ({ clientId: r.clientId, error: r.error }));
  const upsertedReviews = results.reduce((sum, r) => sum + (r.upsertedReviews ?? 0), 0);
  const upsertedMetrics = results.reduce((sum, r) => sum + (r.upsertedMetrics ?? 0), 0);
  return {
    clients: results.length,
    upsertedReviews,
    upsertedMetrics,
    errors,
    ...(dryRun ? { dryRun: true } : {}),
  };
}

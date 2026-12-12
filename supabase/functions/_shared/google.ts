/**
 * Helpers compartilhados do Google (Fase 2, somente leitura).
 *
 * Contrato de state: HMAC-SHA256 com GOOGLE_STATE_SECRET; payload JSON
 * { clientId, returnTo, exp, userId? }; exp em epoch ms (aceita segundos na
 * verificação); expirado ou adulterado → rejeita. exp(10min) é definido pelo
 * chamador (google-connect); aqui só verificamos assinatura + expiração.
 *
 * GBP (Google Business Profile): NENHUM endpoint/caminho foi verificado na
 * documentação oficial (spike docs/superpowers/spikes/2026-12-11-google-read-spike.md:
 * 404 / rate limit). Todos os endpoint/path names são constantes claras para
 * retargeting; marcados "to confirm with owner". NÃO tratar como fato.
 */

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

function env(name: string): string | undefined {
  const d = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno;
  if (d?.env?.get) return d.env.get(name);
  const p = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return p?.env?.[name];
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) throw new Error(`Configuração do servidor incompleta: ${name}.`);
  return value;
}

// ---------------------------------------------------------------------------
// OAuth + Google Business Profile — endpoints (TO CONFIRM WITH OWNER)
// ---------------------------------------------------------------------------

/** URL de consentimento OAuth 2.0. to confirm with owner. */
export const GOOGLE_OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"; // to confirm with owner
/** Token exchange/renewal. to confirm with owner. */
export const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token"; // to confirm with owner
/** Revogação de token (desconexão). to confirm with owner. */
export const GOOGLE_OAUTH_REVOKE_URL = "https://oauth2.googleapis.com/revoke"; // to confirm with owner
/** Userinfo (só usado se permitido). to confirm with owner. */
export const GOOGLE_OAUTH_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"; // to confirm with owner

/**
 * Escopo(s) OAuth. Confirmado no spike §1: escopo mínimo para listagem de
 * locations é https://www.googleapis.com/auth/business.manage. Qualquer escopo
 * adicional para get-location/reviews/insights: to confirm with owner.
 */
export const GOOGLE_OAUTH_SCOPES: readonly string[] = [
  "https://www.googleapis.com/auth/business.manage", // confirmado (listagem); demais escopos to confirm with owner
];

/** Base URL da API. Confirmado no spike §1 para accounts.locations.list. */
export const GBP_API_BASE_URL = "https://mybusinessbusinessinformation.googleapis.com/v1";

/** Lista locations acessíveis. Confirmado no spike §1 (parent=accounts/-; readMask obrigatório). */
export const GBP_ACCOUNTS_LOCATIONS_LIST_PATH = "/accounts/-/locations"; // confirmado; readMask to confirm with owner

/** GET location/profile. to confirm with owner. */
export const GBP_LOCATION_GET_PATH_TEMPLATE = "TO_CONFIRM_WITH_OWNER__location_get"; // to confirm with owner
/** Lista reviews de um location. to confirm with owner. */
export const GBP_REVIEWS_LIST_PATH_TEMPLATE = "TO_CONFIRM_WITH_OWNER__reviews_list"; // to confirm with owner
/** Métricas/performance de um location. to confirm with owner. */
export const GBP_PERFORMANCE_METRICS_PATH_TEMPLATE = "TO_CONFIRM_WITH_OWNER__performance_metrics"; // to confirm with owner

export function googleCallbackUrl(): string {
  const explicit = env("GOOGLE_CALLBACK_URL");
  if (explicit) return explicit;

  const base = env("GOOGLE_REDIRECT_BASE");
  if (base) {
    const trimmed = base.replace(/\/+$/, "");
    if (trimmed.endsWith("/google-callback")) return trimmed;
    return `${trimmed}/google-callback`;
  }

  const supabaseUrl = env("SUPABASE_URL");
  if (supabaseUrl) return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/google-callback`;

  // Nunca inventar domínio: falhar explicitamente.
  throw new Error("Configuração do servidor incompleta: GOOGLE_REDIRECT_BASE ou SUPABASE_URL.");
}

// ---------------------------------------------------------------------------
// returnTo / CORS allowlist — origem de produção (FRONTEND_URL,
// GOOGLE_REDIRECT_BASE, GOOGLE_REDIRECT_BASE_URL...) + localhost
// ---------------------------------------------------------------------------

function configuredProductionOrigins(): string[] {
  const raw = [
    env("FRONTEND_URL"),
    env("GOOGLE_REDIRECT_BASE"),
    env("PRODUCTION_URL"),
    env("PUBLIC_SITE_URL"),
  ].filter((v): v is string => typeof v === "string" && v.trim() !== "");

  const origins: string[] = ["https://prismalocal.pages.dev"];
  for (const value of raw) {
    try {
      origins.push(new URL(value.trim()).origin);
    } catch {
      // valor não-URL: ignorar
    }
  }
  return [...new Set(origins)];
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]")
    );
  } catch {
    return false;
  }
}

export function isAllowedOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  let normalized: string;
  try {
    normalized = new URL(origin).origin;
  } catch {
    return false;
  }
  if (normalized === "null") return false;
  return configuredProductionOrigins().includes(normalized) || isLocalhostOrigin(normalized);
}

/** Retorna returnTo somente se a ORIGEM estiver na allowlist; senão '/'. */
export function validateReturnTo(returnTo: string | null | undefined): string {
  if (!returnTo || typeof returnTo !== "string") return "/";
  try {
    const u = new URL(returnTo.trim());
    if ((u.protocol === "http:" || u.protocol === "https:") && isAllowedOrigin(u.origin)) {
      return u.toString();
    }
  } catch {
    // relativo/estranho/inválido → fallback
  }
  return "/";
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && isAllowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

/** Anexa ?google=connected|error (mescla query existente; remove 'google' anterior). */
export function appendGoogleStatus(returnTo: string, status: "connected" | "error"): string {
  const target = validateReturnTo(returnTo);
  if (target === "/") return `/?google=${status}`;
  try {
    const u = new URL(target);
    u.searchParams.set("google", status);
    return u.toString();
  } catch {
    return `/?google=${status}`;
  }
}

// ---------------------------------------------------------------------------
// Constant-time compare
// ---------------------------------------------------------------------------

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const len = Math.max(aBytes.length, bBytes.length, 1);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    const av = i < aBytes.length ? aBytes[i]! : 0;
    const bv = i < bBytes.length ? bBytes[i]! : 0;
    diff |= av ^ bv;
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Signed state (HMAC-SHA256, crypto.subtle)
// ---------------------------------------------------------------------------

export interface GoogleStatePayload {
  clientId: string;
  returnTo: string;
  exp: number;
  /** userId do gestor (extra; nunca aceitar não-assinado). */
  userId?: string;
}

export class GoogleStateError extends Error {
  constructor(message = "state inválido ou expirado") {
    super(message);
    this.name = "GoogleStateError";
  }
}

function b64uEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64uDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}

function stateSecret(): string {
  const secret = env("GOOGLE_STATE_SECRET");
  if (!secret) throw new GoogleStateError("GOOGLE_STATE_SECRET não configurado.");
  return secret;
}

function expToMs(exp: number): number {
  // Aceita epoch segundos ou ms; o emissor usa ms.
  return exp < 10_000_000_000 ? exp * 1000 : exp;
}

export async function signState(payload: GoogleStatePayload): Promise<string> {
  if (!payload || typeof payload.clientId !== "string" || typeof payload.returnTo !== "string") {
    throw new GoogleStateError("payload inválido.");
  }
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    throw new GoogleStateError("exp inválido.");
  }
  const body = JSON.stringify({
    clientId: payload.clientId,
    returnTo: payload.returnTo,
    exp: payload.exp,
    ...(payload.userId ? { userId: payload.userId } : {}),
  });
  const encoded = b64uEncode(new TextEncoder().encode(body));
  const signature = await hmacSha256(stateSecret(), encoded);
  return `${encoded}.${b64uEncode(signature)}`;
}

export async function verifyState(state: string): Promise<GoogleStatePayload> {
  if (!state || typeof state !== "string") throw new GoogleStateError();
  const parts = state.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new GoogleStateError();
  const [encoded, signature] = parts as [string, string];

  let expectedSig: Uint8Array;
  try {
    expectedSig = await hmacSha256(stateSecret(), encoded);
  } catch (e) {
    if (e instanceof GoogleStateError) throw e;
    throw new GoogleStateError();
  }
  try {
    b64uDecode(signature); // rejeita base64url malformado
  } catch {
    throw new GoogleStateError();
  }

  const expectedB64 = b64uEncode(expectedSig);
  if (!constantTimeEqual(expectedB64, signature)) throw new GoogleStateError("assinatura inválida.");

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(b64uDecode(encoded)));
  } catch {
    throw new GoogleStateError();
  }
  if (typeof payload !== "object" || payload === null) throw new GoogleStateError();
  const p = payload as Record<string, unknown>;
  if (typeof p.clientId !== "string") throw new GoogleStateError();
  if (typeof p.returnTo !== "string") throw new GoogleStateError();
  if (typeof p.exp !== "number" || !Number.isFinite(p.exp)) throw new GoogleStateError();
  if (expToMs(p.exp) <= Date.now()) throw new GoogleStateError("state expirado.");
  if (p.userId !== undefined && typeof p.userId !== "string") throw new GoogleStateError();

  return {
    clientId: p.clientId,
    returnTo: p.returnTo,
    exp: p.exp,
    ...(typeof p.userId === "string" ? { userId: p.userId } : {}),
  };
}

// ---------------------------------------------------------------------------
// Google OAuth — troca + renovação (to confirm with owner: formato exato da API)
// ---------------------------------------------------------------------------

export class GoogleAuthError extends Error {
  code: string;
  status?: number;
  reason?: string;
  constructor(code = "expired", status?: number) {
    super(code);
    this.name = "GoogleAuthError";
    this.code = code;
    this.reason = code;
    this.status = status;
  }
}

export interface GoogleTokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string; // ISO
  scope?: string;
  tokenType?: string;
  idToken?: string;
}

function expiresAtFrom(expiresIn: unknown): string {
  const seconds = typeof expiresIn === "number" && Number.isFinite(expiresIn) ? expiresIn : 3600;
  return new Date(Date.now() + seconds * 1000).toISOString();
}

function sanitizeErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/(access_token|refresh_token|client_secret|password|token)(["'\s:=]+)\S+/gi, "$1$2[redacted]")
    .slice(0, 500);
}

export { sanitizeErrorMessage };

/** Troca o authorization code pelos tokens. redirect_uri = URL pública da google-callback. */
export async function exchangeCodeForTokens(code: string): Promise<GoogleTokenSet> {
  const clientId = requireEnv("GOOGLE_CLIENT_ID");
  const clientSecret = requireEnv("GOOGLE_CLIENT_SECRET");
  const redirectUri = googleCallbackUrl();

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  let res: Response;
  try {
    res = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch {
    throw new GoogleAuthError("expired");
  }

  if (res.status === 401 || res.status === 403) throw new GoogleAuthError("expired", res.status);
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status}).`);

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error("Google token exchange returned invalid JSON.");
  }

  const accessToken = typeof data.access_token === "string" ? data.access_token : "";
  if (!accessToken) throw new Error("Google token exchange returned no access_token.");
  return {
    accessToken,
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : null,
    expiresAt: expiresAtFrom(data.expires_in),
    scope: typeof data.scope === "string" ? data.scope : undefined,
    tokenType: typeof data.token_type === "string" ? data.token_type : undefined,
    idToken: typeof data.id_token === "string" ? data.id_token : undefined,
  };
}

/** Connection mínima para renovação (subconjunto de google_tokens). */
export interface GoogleStoredTokens {
  connection_id: string;
  refresh_token: string;
  access_token: string;
  expires_at: string;
}

/** Renova access token usando refresh_token. Devolve novos tokens (não persiste). */
export async function renewAccessToken(refreshToken: string): Promise<Omit<GoogleTokenSet, "refreshToken"> & { refreshToken: string | null }> {
  const clientId = requireEnv("GOOGLE_CLIENT_ID");
  const clientSecret = requireEnv("GOOGLE_CLIENT_SECRET");

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  let res: Response;
  try {
    res = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch (transportError) {
    throw new Error(sanitizeErrorMessage(transportError));
  }

  if (res.status === 401 || res.status === 403) throw new GoogleAuthError("expired", res.status);
  if (!res.ok) throw new Error(`Google token renewal failed (${res.status}).`);

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error("Google token renewal returned invalid JSON.");
  }
  const accessToken = typeof data.access_token === "string" ? data.access_token : "";
  if (!accessToken) throw new Error("Google token renewal returned no access_token.");
  return {
    accessToken,
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : null,
    expiresAt: expiresAtFrom(data.expires_in),
    scope: typeof data.scope === "string" ? data.scope : undefined,
    tokenType: typeof data.token_type === "string" ? data.token_type : undefined,
  };
}

const RENEW_SKEW_MS = 60_000;

/**
 * Devolve access token válido; se expirado (ou prestes a expirar, 60s),
 * renova via refresh_token, atualiza o objeto em memória e chama onRenewed
 * (persistência — o chamador grava em google_tokens via service_role).
 */
export async function ensureAccessToken(
  connection: GoogleStoredTokens,
  onRenewed?: (updated: GoogleStoredTokens) => Promise<void> | void,
): Promise<string> {
  const expiresMs = Date.parse(connection.expires_at);
  const stillValid =
    connection.access_token &&
    Number.isFinite(expiresMs) &&
    expiresMs - Date.now() > RENEW_SKEW_MS;
  if (stillValid) return connection.access_token;

  if (!connection.refresh_token) throw new GoogleAuthError("expired");

  const renewed = await renewAccessToken(connection.refresh_token);
  connection.access_token = renewed.accessToken;
  connection.expires_at = renewed.expiresAt;
  if (renewed.refreshToken) connection.refresh_token = renewed.refreshToken;
  if (onRenewed) await onRenewed(connection);
  return connection.access_token;
}

// ---------------------------------------------------------------------------
// fetchJson autenticado
// ---------------------------------------------------------------------------

export async function fetchJson<T = unknown>(
  url: string,
  init: RequestInit = {},
  accessToken?: string,
): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  if (accessToken && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${accessToken}`);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) throw new GoogleAuthError("expired", res.status);
  if (!res.ok) throw new Error(`Google API request failed (${res.status}).`);
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error("Google API returned invalid JSON.");
  }
}

// ---------------------------------------------------------------------------
// GBP adapters (somente leitura). Formatos exatos: to confirm with owner.
// Mapeamento tolerante: apenas campos presentes entram; nada é inventado.
// ---------------------------------------------------------------------------

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export interface GoogleReviewInputShape {
  id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
  replied: boolean;
}

export async function listAccessibleLocations(accessToken: string, readMask = "name"): Promise<unknown[]> {
  const url = new URL(`${GBP_API_BASE_URL}${GBP_ACCOUNTS_LOCATIONS_LIST_PATH}`);
  url.searchParams.set("readMask", readMask);
  const data = await fetchJson<{ locations?: unknown[] }>(url.toString(), {}, accessToken);
  return Array.isArray(data.locations) ? data.locations : [];
}

export async function fetchLocationProfile(accessToken: string, locationName: string): Promise<Record<string, unknown>> {
  // to confirm with owner: GBP_LOCATION_GET_PATH_TEMPLATE + readMask + campos expostos.
  const template = GBP_LOCATION_GET_PATH_TEMPLATE;
  if (template.startsWith("TO_CONFIRM_WITH_OWNER")) {
    throw new Error("GBP location get path to confirm with owner (spike §2); refusing to call an invented API.");
  }
  const path = template.replace("{locationName}", locationName);
  return fetchJson<Record<string, unknown>>(`${GBP_API_BASE_URL}${path}`, {}, accessToken);
}

export async function fetchReviews(accessToken: string, locationName: string): Promise<unknown[]> {
  // to confirm with owner: GBP_REVIEWS_LIST_PATH_TEMPLATE + paginação + campos.
  const template = GBP_REVIEWS_LIST_PATH_TEMPLATE;
  if (template.startsWith("TO_CONFIRM_WITH_OWNER")) {
    throw new Error("GBP reviews list path to confirm with owner (spike §2); refusing to call an invented API.");
  }
  const url = `${GBP_API_BASE_URL}${template.replace("{locationName}", locationName)}`;
  const data = await fetchJson<{ reviews?: unknown[]; results?: unknown[] }>(url, {}, accessToken);
  if (Array.isArray(data.reviews)) return data.reviews;
  if (Array.isArray(data.results)) return data.results;
  return [];
}

export async function fetchPerformanceMetrics(accessToken: string, locationName: string, period: string): Promise<unknown[]> {
  // to confirm with owner: GBP_PERFORMANCE_METRICS_PATH_TEMPLATE + período + métricas.
  const template = GBP_PERFORMANCE_METRICS_PATH_TEMPLATE;
  if (template.startsWith("TO_CONFIRM_WITH_OWNER")) {
    throw new Error("GBP performance metrics path to confirm with owner (spike §2); refusing to call an invented API.");
  }
  const url = `${GBP_API_BASE_URL}${template.replace("{locationName}", locationName).replace("{period}", period)}`;
  const data = await fetchJson<{ metrics?: unknown[]; values?: unknown[]; results?: unknown[] }>(url, {}, accessToken);
  if (Array.isArray(data.metrics)) return data.metrics;
  if (Array.isArray(data.values)) return data.values;
  if (Array.isArray(data.results)) return data.results;
  return [];
}

// re-exports utilitários usados pelos chamadores
export { asString, asNumber, sanitizeErrorMessage as safeErrorMessage };

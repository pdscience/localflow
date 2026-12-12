import { getLastSyncError } from "@/api/google";
import { supabase } from "@/utils/supabase";
import type {
  ClientRow,
  GoogleRow,
  InvoiceRow,
  RequestRow,
  ReviewRow,
  SiteRow,
} from "@/types/database";

export interface AgencyContact {
  agency: string;
  phone: string;
  email: string;
}

export interface PortalData {
  client: ClientRow;
  site: SiteRow | null;
  google: GoogleRow | null;
  planName: string;
  reviews: ReviewRow[];
  requests: RequestRow[];
  invoices: InvoiceRow[];
  agency: AgencyContact | null;
  /** Latest source='google' sync_logs status === 'error'; sanitized, no raw error. */
  recentGoogleSyncError?: boolean;
}

type Result<T> = { data: T | null; error: { message: string } | null };

const unwrap = <T>(result: Result<T>): T => {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Nenhum dado retornado pelo Supabase.");
  return result.data as T;
};

const ensure = (result: { error: { message: string } | null }) => {
  if (result.error) throw new Error(result.error.message);
};

export async function fetchPortalData(clientId: string): Promise<PortalData> {
  const [
    clientResult,
    siteResult,
    googleResult,
    reviewsResult,
    requestsResult,
    invoicesResult,
    agencyResult,
    recentGoogleSyncErrorResult,
  ] = await Promise.all([
    supabase.from("clients").select("*").eq("id", clientId).single(),
    supabase.from("client_sites").select("*").eq("client_id", clientId).maybeSingle(),
    supabase.from("google_profiles").select("*").eq("client_id", clientId).maybeSingle(),
    supabase
      .from("reviews")
      .select("*")
      .eq("client_id", clientId)
      .order("date", { ascending: false }),
    supabase
      .from("update_requests")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false }),
    supabase.from("invoices").select("*").eq("client_id", clientId).order("month"),
    supabase.rpc("get_my_agency_contact"),
    getLastSyncError(clientId),
  ]);

  const client = unwrap<ClientRow>(clientResult);
  for (const result of [
    siteResult,
    googleResult,
    reviewsResult,
    requestsResult,
    invoicesResult,
    agencyResult,
  ]) {
    ensure(result);
  }

  const planResult = await supabase
    .from("plans")
    .select("*")
    .eq("id", client.plan_id)
    .maybeSingle();
  ensure(planResult);

  return {
    client,
    site: siteResult.data ?? null,
    google: googleResult.data ?? null,
    planName: planResult.data?.name ?? "",
    reviews: reviewsResult.data ?? [],
    requests: requestsResult.data ?? [],
    invoices: invoicesResult.data ?? [],
    agency: agencyResult.data ?? null,
    recentGoogleSyncError: recentGoogleSyncErrorResult === true,
  };
}

export async function createPortalRequest(
  clientId: string,
  requestedBy: string | null,
  input: { title: string; description: string },
): Promise<RequestRow> {
  const payload = {
    client_id: clientId,
    status: "pending" as const,
    origin: "client" as const,
    requested_by: requestedBy,
    title: input.title,
    description: input.description,
  };
  return unwrap<RequestRow>(
    await supabase.from("update_requests").insert([payload]).select().single(),
  );
}

/**
 * Troca a senha do próprio usuário via Edge Function change-my-password:
 * o servidor valida a senha atual, troca via admin e zera
 * client_access.must_change_password (o cliente não tem UPDATE nessa coluna).
 * Erros lançados como Error com a mensagem {error} devolvida pelo servidor.
 */
export async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  const { error } = await supabase.functions.invoke("change-my-password", {
    body: { currentPassword, newPassword },
  });
  if (!error) return;

  let message = error.message || "Não foi possível trocar a senha.";
  const context = (error as { context?: { json?: () => Promise<unknown> } }).context;
  if (typeof context?.json === "function") {
    try {
      const payload = (await context.json()) as { error?: unknown } | null;
      if (payload && typeof payload.error === "string" && payload.error) message = payload.error;
    } catch {
      // Corpo sem JSON legível: mantém a mensagem genérica do invoke.
    }
  }
  throw new Error(message);
}

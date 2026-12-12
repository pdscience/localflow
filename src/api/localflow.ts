import { supabase } from "@/utils/supabase";
import type {
  ActionRow,
  ClientRow,
  GoogleRow,
  HistoryRow,
  InternalNoteRow,
  InvoiceRow,
  MetricRow,
  PlanRow,
  RequestRow,
  ReviewRow,
  SettingsRow,
  SiteRow,
} from "@/types/database";
import type { Client, Plan } from "@/types";

export interface BootstrapRows {
  plans: PlanRow[];
  clients: ClientRow[];
  internalNotes: InternalNoteRow[];
  sites: SiteRow[];
  google: GoogleRow[];
  reviews: ReviewRow[];
  requests: RequestRow[];
  history: HistoryRow[];
  invoices: InvoiceRow[];
  metrics: MetricRow[];
  actions: ActionRow[];
}

const money = (value: number) => "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

export function mapRowsToClients(rows: BootstrapRows): Client[] {
  return rows.clients.map((client) => {
    const site = rows.sites.find((s) => s.client_id === client.id);
    const google = rows.google.find((g) => g.client_id === client.id);
    const reviews = rows.reviews.filter((r) => r.client_id === client.id);
    const distribution = [5, 4, 3, 2, 1].map((star) => reviews.filter((r) => Math.round(r.rating) === star).length);
    const rating = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : 0;

    return {
      company: {
        id: client.id,
        name: client.name,
        segment: client.segment,
        city: client.city,
        owner: client.owner,
        phone: client.phone,
        email: client.email,
        plan: client.plan_id as Client["company"]["plan"],
        planPriceMonthly: rows.plans.find((p) => p.id === client.plan_id)?.price_monthly ?? 0,
        status: client.status,
        createdAt: client.created_at,
        googleReconciledAt: client.google_reconciled_at,
        notes: rows.internalNotes.find((n) => n.client_id === client.id)?.notes ?? undefined,
      },
      site: site
        ? {
            url: site.url,
            domain: site.domain,
            domainExpiry: site.domain_expiry,
            ssl: site.ssl,
            uptime: site.uptime,
            lastDeploy: site.last_deploy,
            pages: site.pages,
            seoScore: site.seo_score,
          }
        : { url: "", domain: "", domainExpiry: "", ssl: false, uptime: 0, lastDeploy: "", pages: 0, seoScore: 0 },
      google: google
        ? {
            name: google.name,
            category: google.category,
            address: google.address,
            phone: google.phone,
            hours: google.hours,
            photos: google.photos,
            posts: google.posts,
            completeness: google.completeness,
            verified: google.verified,
          }
        : { name: "", category: "", address: "", phone: "", hours: "", photos: 0, posts: 0, completeness: 0, verified: false },
      reviews: {
        rating,
        count: reviews.length,
        lastDate: (() => {
          const sorted = reviews.map((r) => r.date).sort();
          return sorted[sorted.length - 1] ?? "";
        })(),
        trend: "flat",
        distribution,
      },
      latestReviews: reviews
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3)
        .map((r) => ({ id: r.id, author: r.author, rating: r.rating, text: r.text, date: r.date, replied: r.replied })),
      updateRequests: rows.requests
        .filter((r) => r.client_id === client.id)
        .map((r) => ({ id: r.id, title: r.title, description: r.description, status: r.status, createdAt: r.created_at, priority: r.priority, origin: r.origin, requestedBy: r.requested_by })),
      history: rows.history
        .filter((h) => h.client_id === client.id)
        .map((h) => ({ id: h.id, date: h.date, type: h.type, description: h.description, responsible: h.responsible, status: h.status })),
      invoices: rows.invoices
        .filter((i) => i.client_id === client.id)
        .map((i) => ({
          id: i.id,
          month: i.month,
          amount: money(i.amount),
          status: i.status,
          paidAt: i.paid_at ?? undefined,
          method: i.method ?? undefined,
        })),
      metrics: rows.metrics
        .filter((m) => m.client_id === client.id)
        .map((m) => ({ label: m.label, value: m.value, delta: m.delta, trend: m.trend })),
      actions: rows.actions
        .filter((a) => a.client_id === client.id)
        .map((a) => ({ id: a.id, title: a.title, description: a.description, impact: a.impact, done: a.done })),
    };
  });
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

export async function fetchBootstrap(): Promise<{ plans: Plan[]; clients: Client[]; settings: SettingsRow | null }> {
  const [plans, clients, internalNotes, sites, google, reviews, requests, history, invoices, metrics, actions, settings] = await Promise.all([
    supabase.from("plans").select("*").order("id"),
    supabase.from("clients").select("*").order("created_at", { ascending: false }),
    supabase.from("client_internal_notes").select("*"),
    supabase.from("client_sites").select("*"),
    supabase.from("google_profiles").select("*"),
    supabase.from("reviews").select("*").order("date", { ascending: false }),
    supabase.from("update_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("service_entries").select("*").order("date", { ascending: false }),
    supabase.from("invoices").select("*").order("month"),
    supabase.from("performance_metrics").select("*").order("period", { ascending: false }),
    supabase.from("recommended_actions").select("*").order("id"),
    supabase.from("settings").select("*").maybeSingle(),
  ]);

  for (const result of [plans, clients, internalNotes, sites, google, reviews, requests, history, invoices, metrics, actions, settings]) {
    ensure(result);
  }

  return {
    plans: ((plans.data ?? []) as PlanRow[]).map((p) => ({
      id: p.id as Plan["id"],
      name: p.name,
      price: p.price,
      priceMonthly: p.price_monthly ?? null,
      period: p.period,
      description: p.description,
      features: p.features,
      highlight: p.highlight,
    })),
    clients: mapRowsToClients({
      plans: (plans.data ?? []) as PlanRow[],
      clients: clients.data ?? [],
      internalNotes: internalNotes.data ?? [],
      sites: sites.data ?? [],
      google: google.data ?? [],
      reviews: reviews.data ?? [],
      requests: requests.data ?? [],
      history: history.data ?? [],
      invoices: invoices.data ?? [],
      metrics: metrics.data ?? [],
      actions: actions.data ?? [],
    }),
    settings: settings.data,
  };
}

export type ClientInput = {
  name: string;
  segment: string;
  city: string;
  owner: string;
  phone: string;
  email: string;
  plan_id: string;
  status: ClientRow["status"];
  created_at?: string;
  internalNotes?: string | null;
}

export interface ClientEdit extends Partial<ClientInput> {
  site?: Partial<SiteRow>;
  google?: Partial<GoogleRow>;
}

export async function createClientRecord(input: ClientInput, userId: string): Promise<ClientRow> {
  const { internalNotes, ...clientInput } = input;
  const row = unwrap<ClientRow>(await supabase.from("clients").insert([{ ...clientInput, user_id: userId, google_location_id: null, google_place_id: null, google_reconciled_at: null }]).select().single());
  try {
    ensure(
      await supabase.from("client_sites").insert([
        {
          client_id: row.id,
          url: "",
          domain: "",
          domain_expiry: "2099-12-31",
          ssl: false,
          uptime: 0,
          last_deploy: "2000-01-01",
          pages: 0,
          seo_score: 0,
        },
      ]),
    );
    ensure(
      await supabase.from("google_profiles").insert([
        { client_id: row.id, name: row.name, category: "", address: "", phone: "", hours: "", photos: 0, posts: 0, completeness: 0, verified: false, profile_url: null, last_synced_at: null },
      ]),
    );
    if (internalNotes) {
      ensure(await supabase.from("client_internal_notes").upsert([{ client_id: row.id, notes: internalNotes }]));
    }
  } catch (error) {
    await supabase.from("clients").delete().eq("id", row.id);
    throw error;
  }
  return row;
}

export async function saveInternalNote(clientId: string, notes: string | null): Promise<InternalNoteRow> {
  return unwrap(
    await supabase.from("client_internal_notes").upsert([{ client_id: clientId, notes: notes ?? "" }]).select().single(),
  );
}

export async function updateClientRecord(id: string, patch: ClientEdit): Promise<ClientRow> {
  const { site, google, internalNotes, ...company } = patch;
  const row = unwrap<ClientRow>(
    await (Object.keys(company).length
      ? supabase.from("clients").update(company).eq("id", id).select().single()
      : supabase.from("clients").select("*").eq("id", id).single()),
  );
  if (site) ensure(await supabase.from("client_sites").update(site).eq("client_id", id));
  if (google) ensure(await supabase.from("google_profiles").update(google).eq("client_id", id));
  if (internalNotes !== undefined) await saveInternalNote(id, internalNotes);
  return row;
}

export async function deleteClientRecord(id: string): Promise<void> {
  ensure(await supabase.from("clients").delete().eq("id", id));
}

export async function saveRequestStatus(clientId: string, requestId: string, status: RequestRow["status"]): Promise<RequestRow> {
  return unwrap(await supabase.from("update_requests").update({ status }).eq("id", requestId).eq("client_id", clientId).select().single());
}

export async function createRequestRecord(
  clientId: string,
  input: { title: string; description: string; priority: RequestRow["priority"] },
): Promise<RequestRow> {
  return unwrap(await supabase.from("update_requests").insert([{ ...input, client_id: clientId, google_review_id: null }]).select().single());
}

export async function deleteRequestRecord(id: string): Promise<void> {
  ensure(await supabase.from("update_requests").delete().eq("id", id));
}

export async function setActionDone(id: string, done: boolean): Promise<ActionRow> {
  return unwrap(await supabase.from("recommended_actions").update({ done }).eq("id", id).select().single());
}

export async function createActionRecord(
  clientId: string,
  input: { title: string; description: string; impact: ActionRow["impact"] },
): Promise<ActionRow> {
  return unwrap(await supabase.from("recommended_actions").insert([{ ...input, client_id: clientId }]).select().single());
}

export async function deleteActionRecord(id: string): Promise<void> {
  ensure(await supabase.from("recommended_actions").delete().eq("id", id));
}

export type InvoiceInput = {
  id?: string;
  client_id: string;
  month: string;
  amount: number;
  status: InvoiceRow["status"];
  paid_at?: string | null;
  method?: string | null;
};

export async function saveInvoiceRecord(input: InvoiceInput): Promise<InvoiceRow> {
  return unwrap(await supabase.from("invoices").upsert([input]).select().single());
}

export async function deleteInvoiceRecord(id: string): Promise<void> {
  ensure(await supabase.from("invoices").delete().eq("id", id));
}

export async function setReviewReplied(id: string, replied: boolean): Promise<ReviewRow> {
  return unwrap(await supabase.from("reviews").update({ replied }).eq("id", id).select().single());
}

export async function createReviewRecord(
  clientId: string,
  input: { author: string; rating: number; text: string; date: string },
): Promise<ReviewRow> {
  return unwrap(await supabase.from("reviews").insert([{ ...input, client_id: clientId, google_review_id: null }]).select().single());
}

export async function deleteReviewRecord(id: string): Promise<void> {
  ensure(await supabase.from("reviews").delete().eq("id", id));
}

export async function createHistoryRecord(
  clientId: string,
  input: { type: string; description: string; responsible: string; status: HistoryRow["status"]; date: string },
): Promise<HistoryRow> {
  return unwrap(await supabase.from("service_entries").insert([{ ...input, client_id: clientId }]).select().single());
}

export async function saveSettings(userId: string, input: Omit<SettingsRow, "user_id">): Promise<SettingsRow> {
  return unwrap(await supabase.from("settings").upsert([{ ...input, user_id: userId }]).select().single());
}

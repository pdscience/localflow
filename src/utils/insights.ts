import type { Client, PlanId, UpdateRequest } from "@/types";

export interface Alert {
  id: string;
  clientId: string;
  clientName: string;
  type: "invoice" | "domain" | "review" | "request";
  tab: "invoices" | "site" | "reviews" | "requests";
  label: string;
  detail: string;
  severity: "high" | "medium";
}

const ageInDays = (date: string, today: Date) => {
  const parsed = new Date(date);
  if (!date || Number.isNaN(parsed.getTime())) return null;
  return Math.floor((today.getTime() - parsed.getTime()) / 86400000);
};

export interface AlertPrefs {
  notify_requests: boolean;
  notify_reviews: boolean;
  notify_domains: boolean;
  notify_invoices: boolean;
}

export interface BuildAlertsOptions {
  today?: Date;
  prefs?: AlertPrefs | null;
}

export interface OpenRequest {
  clientId: string;
  clientName: string;
  request: UpdateRequest;
}

const priorityRank: Record<UpdateRequest["priority"], number> = { high: 0, medium: 1, low: 2 };

export function flattenOpenRequests(clients: Client[]): OpenRequest[] {
  return clients
    .flatMap((client) =>
      client.updateRequests
        .filter((request) => request.status !== "done")
        .map((request) => ({ clientId: client.company.id, clientName: client.company.name, request })),
    )
    .sort((a, b) => {
      const byPriority = priorityRank[a.request.priority] - priorityRank[b.request.priority];
      if (byPriority !== 0) return byPriority;
      const timeA = Date.parse(a.request.createdAt);
      const timeB = Date.parse(b.request.createdAt);
      const valueA = Number.isNaN(timeA) ? Number.POSITIVE_INFINITY : timeA;
      const valueB = Number.isNaN(timeB) ? Number.POSITIVE_INFINITY : timeB;
      return valueA - valueB;
    });
}

export function buildAlerts(clients: Client[], options: BuildAlertsOptions = {}): Alert[] {
  const today = options.today ?? new Date();
  // Without stored preferences every existing alert type stays enabled.
  const prefs = options.prefs ?? null;
  const notifyRequests = prefs ? prefs.notify_requests : true;
  const notifyReviews = prefs ? prefs.notify_reviews : true;
  const notifyDomains = prefs ? prefs.notify_domains : true;
  const notifyInvoices = prefs ? prefs.notify_invoices : true;
  const alerts: Alert[] = [];
  const add = (alert: Alert) => alerts.push(alert);

  for (const client of clients) {
    const { id, name } = client.company;

    for (const invoice of notifyInvoices ? client.invoices : []) {
      if (invoice.status === "overdue") {
        add({
          id: `${id}-invoice-${invoice.id}`,
          clientId: id,
          clientName: name,
          type: "invoice",
          tab: "invoices",
          label: "Fatura em atraso",
          detail: `${invoice.month} · ${invoice.amount}`,
          severity: "high",
        });
      }
    }

    const domainAge = ageInDays(client.site.domainExpiry, today);
    if (notifyDomains && domainAge !== null && domainAge >= -60) {
      add({
        id: `${id}-domain`,
        clientId: id,
        clientName: name,
        type: "domain",
        tab: "site",
        label: domainAge > 0 ? "Domínio vencido" : "Domínio próximo do vencimento",
        detail: `Expira em ${client.site.domainExpiry}`,
        severity: domainAge > 0 ? "high" : "medium",
      });
    }

    for (const review of notifyReviews ? client.latestReviews : []) {
      const age = ageInDays(review.date, today);
      if (!review.replied && age !== null && age > 14) {
        add({
          id: `${id}-review-${review.id}`,
          clientId: id,
          clientName: name,
          type: "review",
          tab: "reviews",
          label: "Avaliação sem resposta",
          detail: `${review.author} · ${review.date}`,
          severity: "medium",
        });
      }
    }

    const reviewAge = ageInDays(client.reviews.lastDate, today);
    if (notifyReviews && client.reviews.count > 0 && reviewAge !== null && reviewAge > 30) {
      add({
        id: `${id}-stale-reviews`,
        clientId: id,
        clientName: name,
        type: "review",
        tab: "reviews",
        label: "Sem avaliações recentes",
        detail: `Última avaliação em ${client.reviews.lastDate}`,
        severity: "medium",
      });
    }

    for (const request of notifyRequests ? client.updateRequests : []) {
      if (request.status === "done") continue;
      if (request.origin === "client" && request.status === "pending") {
        add({
          id: `${id}-request-${request.id}`,
          clientId: id,
          clientName: name,
          type: "request",
          tab: "requests",
          label: "Solicitação do cliente pendente",
          detail: `${request.title} · ${request.createdAt}`,
          severity: "high",
        });
        continue;
      }
      const age = ageInDays(request.createdAt, today);
      if (age !== null && age > 14) {
        add({
          id: `${id}-request-${request.id}`,
          clientId: id,
          clientName: name,
          type: "request",
          tab: "requests",
          label: "Solicitação antiga em aberto",
          detail: `${request.title} · ${request.createdAt}`,
          severity: "medium",
        });
      }
    }
  }

  return alerts;
}

export interface ClientSummary {
  total: number;
  active: number;
  onboarding: number;
  paused: number;
  churned: number;
  averageRating: number;
  totalReviews: number;
  pendingRequests: number;
  openActions: number;
  revenueByPlan: Record<PlanId, number>;
}

export function summarizeClients(clients: Client[]): ClientSummary {
  const summary: ClientSummary = {
    total: clients.length,
    active: 0,
    onboarding: 0,
    paused: 0,
    churned: 0,
    averageRating: 0,
    totalReviews: 0,
    pendingRequests: 0,
    openActions: 0,
    revenueByPlan: { starter: 0, pro: 0, owner: 0, presence: 0, maintenance: 0, localpro: 0 },
  };

  for (const client of clients) {
    summary[client.company.status] += 1;
    summary.totalReviews += client.reviews.count;
    summary.pendingRequests += client.updateRequests.filter((r) => r.status !== "done").length;
    summary.openActions += client.actions.filter((a) => !a.done).length;
    if (client.company.status === "active" || client.company.status === "onboarding") {
      summary.revenueByPlan[client.company.plan] += client.company.planPriceMonthly ?? 0;
    }
  }

  const rated = clients.filter((c) => c.reviews.count > 0);
  const ratingTotal = rated.reduce((sum, c) => sum + c.reviews.rating, 0);
  summary.averageRating = rated.length ? Math.round((ratingTotal / rated.length) * 10) / 10 : 0;

  return summary;
}

export interface DiagnosticInput {
  name: string;
  hasSite: boolean;
  lastReview: string;
  reviewCount: number;
  wantsOwnership?: boolean;
}

export interface DiagnosticResult {
  name: string;
  valid: boolean;
  level: "Baixa" | "Média" | "Alta";
  score: number;
  planId: PlanId;
  actions: string[];
  opportunity: string;
}

export function buildDiagnostic(input: DiagnosticInput): DiagnosticResult {
  const validFormat = /^\d{4}$|^\d{4}-\d{2}-\d{2}$/.test(input.lastReview.trim());
  const parsedDate = validFormat && input.lastReview.length === 10 ? new Date(input.lastReview) : null;
  const validDate = parsedDate === null || (!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === input.lastReview);
  const year = Number.parseInt(input.lastReview.slice(0, 4), 10);
  if (!validFormat || !validDate || Number.isNaN(year)) {
    return {
      name: input.name,
      valid: false,
      level: "Baixa",
      score: 0,
      planId: "localpro",
      actions: [],
      opportunity: "Informe uma data válida para a última avaliação.",
    };
  }

  const recencyPoints = year >= 2026 ? 30 : year === 2025 ? 20 : 5;
  const volumePoints = input.reviewCount >= 50 ? 35 : input.reviewCount >= 20 ? 25 : input.reviewCount >= 1 ? 15 : 0;
  const score = (input.hasSite ? 35 : 0) + recencyPoints + volumePoints;
  const level = score >= 70 ? "Alta" : score >= 40 ? "Média" : "Baixa";
  const planId = input.wantsOwnership
    ? score < 40
      ? "owner"
      : "maintenance"
    : score < 40
      ? "localpro"
      : "presence";

  const actions: string[] = [];
  if (!input.hasSite) actions.push("Criar site profissional");
  if (year < 2026) actions.push("Implantar processo de avaliações");
  if (input.reviewCount < 50) actions.push("Ampliar volume de avaliações");
  actions.push("Otimizar perfil do Google");
  actions.push("Acompanhar a presença digital");

  return { name: input.name, valid: true, level, score, planId, actions, opportunity: actions.join("; ") + "." };
}

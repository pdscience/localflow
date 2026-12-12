import { describe, expect, it } from "vitest";
import { mapRowsToClients, type BootstrapRows } from "./localflow";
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
  SiteRow,
} from "@/types/database";

const client: ClientRow = {
  id: "c1",
  user_id: "u1",
  name: "Clínica Sorriso",
  segment: "Clínica odontológica",
  city: "Dourados - MS",
  owner: "Dra. Mariana",
  phone: "(67) 99999-2222",
  email: "contato@clinicasorriso.com",
  plan_id: "pro",
  status: "active",
  created_at: "2026-02-20",
  google_location_id: null,
  google_place_id: null,
  google_reconciled_at: null,
};

const rows: BootstrapRows = {
  plans: [
    {
      id: "pro",
      name: "Clínica / Empresa Estruturada",
      price: "R$ 497",
      price_monthly: 497,
      period: "/mês",
      description: "Plano para clínicas e empresas estruturadas.",
      features: [],
      highlight: true,
      user_id: "u1",
    } satisfies PlanRow,
  ],
  clients: [client],
  internalNotes: [
    { client_id: "c1", notes: "Cliente conquistado via diagnóstico visual.", updated_at: "2026-11-01T00:00:00Z" } satisfies InternalNoteRow,
  ],
  sites: [
    {
      client_id: "c1",
      url: "https://clinicasorriso.com.br",
      domain: "clinicasorriso.com.br",
      domain_expiry: "2027-02-20",
      ssl: true,
      uptime: 99.9,
      last_deploy: "2026-11-15",
      pages: 12,
      seo_score: 91,
    } satisfies SiteRow,
  ],
  google: [
    {
      client_id: "c1",
      name: "Clínica Sorriso",
      category: "Dentista",
      address: "Av. Marcelino Pires, 450",
      phone: "(67) 99999-2222",
      hours: "Seg-Sex 08:00-19:00",
      photos: 24,
      posts: 8,
      completeness: 96,
      verified: true,
      profile_url: null,
      last_synced_at: null,
    } satisfies GoogleRow,
  ],
  reviews: [
    { id: "r1", client_id: "c1", author: "Beatriz", rating: 5, text: "Ótima", date: "2026-11-20", replied: true, google_review_id: null } satisfies ReviewRow,
    { id: "r2", client_id: "c1", author: "Ricardo", rating: 4, text: "Bom", date: "2026-11-12", replied: false, google_review_id: null } satisfies ReviewRow,
  ],
  requests: [
    {
      id: "u1",
      client_id: "c1",
      title: "Novo serviço",
      description: "Clareamento",
      status: "pending",
      priority: "medium",
      created_at: "2026-11-10",
      origin: "manager",
      requested_by: null,
    } satisfies RequestRow,
  ],
  history: [
    {
      id: "h1",
      client_id: "c1",
      date: "2026-02-20",
      type: "Implantação",
      description: "Site entregue",
      responsible: "Agência",
      status: "done",
    } satisfies HistoryRow,
  ],
  invoices: [
    {
      id: "i1",
      client_id: "c1",
      month: "Nov/2026",
      amount: 497,
      status: "paid",
      paid_at: "2026-11-03",
      method: "Cartão",
    } satisfies InvoiceRow,
  ],
  metrics: [
    {
      id: "m1",
      client_id: "c1",
      label: "Visitas ao site",
      value: "3890",
      delta: "+31%",
      trend: "up",
      period: "2026-11",
    } satisfies MetricRow,
  ],
  actions: [
    {
      id: "a1",
      client_id: "c1",
      title: "Responder avaliação",
      description: "Uma pendente",
      impact: "high",
      done: false,
    } satisfies ActionRow,
  ],
};

describe("mapRowsToClients", () => {
  it("derives review summary, formats money and keeps child rows with their client", () => {
    const result = mapRowsToClients(rows)[0]!;

    expect(result.company.name).toBe("Clínica Sorriso");
    expect(result.reviews).toEqual({
      rating: 4.5,
      count: 2,
      lastDate: "2026-11-20",
      trend: "flat",
      distribution: [1, 1, 0, 0, 0],
    });
    expect(result.latestReviews.map((r) => r.author)).toEqual(["Beatriz", "Ricardo"]);
    expect(result.invoices[0]!.amount).toBe("R$ 497,00");
    expect(result.site.ssl).toBe(true);
    expect(result.metrics[0]!.value).toBe("3890");
    expect(result.actions[0]!.done).toBe(false);
    expect(result.company.planPriceMonthly).toBe(497);
    expect(result.company.notes).toBe("Cliente conquistado via diagnóstico visual.");
    expect(result.updateRequests[0]).toMatchObject({ origin: "manager", requestedBy: null });
  });

  it("counts a null monthly price (owner plan) as zero and leaves notes undefined without an internal note", () => {
    const result = mapRowsToClients({
      ...rows,
      plans: [{ ...rows.plans[0]!, price_monthly: null }],
      internalNotes: [],
    })[0]!;

    expect(result.company.planPriceMonthly).toBe(0);
    expect(result.company.notes).toBeUndefined();
  });

  it("returns zeroed review data instead of dividing by zero for a client without reviews", () => {
    const result = mapRowsToClients({ ...rows, reviews: [] })[0]!;

    expect(result.reviews.rating).toBe(0);
    expect(result.reviews.count).toBe(0);
    expect(result.reviews.distribution).toEqual([0, 0, 0, 0, 0]);
  });
});

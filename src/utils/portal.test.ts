import { describe, expect, it } from "vitest";
import { buildPortalSummary } from "./portal";
import type { PortalData } from "@/api/portal";
import type { InvoiceRow, RequestRow, ReviewRow } from "@/types/database";

const review = (patch: Partial<ReviewRow>): ReviewRow => ({
  id: "r1",
  client_id: "c1",
  author: "Beatriz",
  rating: 5,
  text: "Ótima",
  date: "2026-11-20",
  replied: true,
  google_review_id: null,
  ...patch,
});

const request = (patch: Partial<RequestRow>): RequestRow => ({
  id: "u1",
  client_id: "c1",
  title: "Novo serviço",
  description: "Clareamento",
  status: "pending",
  priority: "medium",
  created_at: "2026-11-10",
  origin: "client",
  requested_by: "u-cliente",
  ...patch,
});

const invoice = (patch: Partial<InvoiceRow>): InvoiceRow => ({
  id: "i1",
  client_id: "c1",
  month: "Nov/2026",
  amount: 497,
  status: "pending",
  paid_at: null,
  method: null,
  ...patch,
});

const data = (patch: Partial<PortalData> = {}): PortalData => ({
  client: {
    id: "c1",
    user_id: "u-gestor",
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
  },
  site: {
    client_id: "c1",
    url: "https://clinicasorriso.com.br",
    domain: "clinicasorriso.com.br",
    domain_expiry: "2027-02-20",
    ssl: true,
    uptime: 99.9,
    last_deploy: "2026-11-15",
    pages: 12,
    seo_score: 91,
  },
  google: {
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
  },
  planName: "Clínica / Empresa Estruturada",
  reviews: [
    review({ id: "r1", rating: 5, date: "2026-11-20", replied: true }),
    review({
      id: "r2",
      author: "Ricardo",
      rating: 4,
      text: "Bom",
      date: "2026-11-12",
      replied: false,
    }),
  ],
  requests: [request({ id: "u1", status: "pending" }), request({ id: "u2", status: "done" })],
  invoices: [invoice({ id: "i1", status: "pending" })],
  agency: { agency: "LocalFlow", phone: "(67) 3333-0000", email: "oi@localflow.com" },
  ...patch,
});

describe("buildPortalSummary", () => {
  it("derives rating, distribution and last-review fields from the reviews", () => {
    const summary = buildPortalSummary(data());

    expect(summary.rating).toBe(4.5);
    expect(summary.count).toBe(2);
    expect(summary.distribution).toEqual([1, 1, 0, 0, 0]);
    expect(summary.lastReviewDate).toBe("2026-11-20");
    expect(summary.lastReviewReplied).toBe(true);
  });

  it("rounds the average to one decimal and buckets ratings by rounded star", () => {
    const summary = buildPortalSummary(
      data({
        reviews: [
          review({ id: "r1", rating: 5 }),
          review({ id: "r2", rating: 4 }),
          review({ id: "r3", rating: 4 }),
        ],
      }),
    );

    expect(summary.rating).toBe(4.3);
    expect(summary.distribution).toEqual([1, 2, 0, 0, 0]);
  });

  it("takes the last-review fields from the newest review, regardless of array order", () => {
    const summary = buildPortalSummary(
      data({
        reviews: [
          review({ id: "r-old", date: "2026-11-01", replied: true }),
          review({ id: "r-new", date: "2026-11-25", replied: false }),
        ],
      }),
    );

    expect(summary.lastReviewDate).toBe("2026-11-25");
    expect(summary.lastReviewReplied).toBe(false);
  });

  it("returns rating 0, count 0 and lastReviewReplied null without reviews", () => {
    const summary = buildPortalSummary(data({ reviews: [] }));

    expect(summary.rating).toBe(0);
    expect(summary.count).toBe(0);
    expect(summary.distribution).toEqual([0, 0, 0, 0, 0]);
    expect(summary.lastReviewDate).toBe("");
    expect(summary.lastReviewReplied).toBeNull();
  });

  it("reports google completeness, site presence and open requests", () => {
    const summary = buildPortalSummary(data());

    expect(summary.googleCompleteness).toBe(96);
    expect(summary.hasSite).toBe(true);
    // pending conta como aberto; done não.
    expect(summary.openRequests).toBe(1);
  });

  it("counts in-progress requests as open too", () => {
    const summary = buildPortalSummary(
      data({
        requests: [
          request({ id: "u1", status: "in_progress" }),
          request({ id: "u2", status: "done" }),
        ],
      }),
    );

    expect(summary.openRequests).toBe(1);
  });

  it("hasSite is false without a site row or with an empty url, and completeness falls back to 0", () => {
    expect(buildPortalSummary(data({ site: null })).hasSite).toBe(false);
    expect(buildPortalSummary(data({ site: { ...data().site!, url: "" } })).hasSite).toBe(false);
    expect(buildPortalSummary(data({ google: null })).googleCompleteness).toBe(0);
  });

  it("gives an overdue invoice priority over a pending one as currentInvoice", () => {
    const pending = invoice({ id: "i-pending", status: "pending", month: "Dez/2026" });
    const overdue = invoice({ id: "i-overdue", status: "overdue", month: "Nov/2026" });

    const summary = buildPortalSummary(data({ invoices: [pending, overdue] }));

    expect(summary.currentInvoice).toBe(overdue);
  });

  it("falls back to the first pending invoice, then to null", () => {
    const pending = invoice({ id: "i-pending", status: "pending" });
    const paid = invoice({ id: "i-paid", status: "paid", paid_at: "2026-11-03" });

    expect(buildPortalSummary(data({ invoices: [paid, pending] })).currentInvoice).toBe(pending);
    expect(buildPortalSummary(data({ invoices: [paid] })).currentInvoice).toBeNull();
    expect(buildPortalSummary(data({ invoices: [] })).currentInvoice).toBeNull();
  });
});


describe("Google freshness", () => {
  it("exposes lastSyncedAt from google_profiles", () => {
    const summary = buildPortalSummary(
      data({ google: { ...data().google!, last_synced_at: "2026-12-10T12:30:00.000Z" } }),
    );

    expect(summary.lastSyncedAt).toBe("2026-12-10T12:30:00.000Z");
  });

  it("returns lastSyncedAt null and isStale true when there is no google profile or sync", () => {
    expect(buildPortalSummary(data({ google: null })).lastSyncedAt).toBeNull();
    expect(buildPortalSummary(data({ google: null })).isStale).toBe(true);
    expect(buildPortalSummary(data()).isStale).toBe(true); // last_synced_at null
    expect(buildPortalSummary(data()).lastSyncedAt).toBeNull();
  });

  it("isStale is false while the last sync is under 48h old", () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    const summary = buildPortalSummary(
      data({ google: { ...data().google!, last_synced_at: "2026-12-10T12:30:00.000Z" } }),
      now,
    );

    expect(summary.isStale).toBe(false);
  });

  it("isStale is true when the last sync is over 48h old", () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    const summary = buildPortalSummary(
      data({ google: { ...data().google!, last_synced_at: "2026-12-09T11:59:59.000Z" } }),
      now,
    );

    expect(summary.isStale).toBe(true);
  });

  it("isStale uses an invalid timestamp as stale", () => {
    const summary = buildPortalSummary(
      data({ google: { ...data().google!, last_synced_at: "não-é-data" } }),
    );

    expect(summary.isStale).toBe(true);
  });
});


describe("formatGoogleSyncDateTime", () => {
  it("formats a timestamp as dd/mm/aaaa hh:mm (pt-BR, horário local)", async () => {
    const { formatGoogleSyncDateTime } = await import("./portal");
    const local = new Date(2026, 11, 11, 22, 5, 30);
    expect(formatGoogleSyncDateTime(local.toISOString())).toBe("11/12/2026 22:05");
  });

  it("returns an empty string for an invalid timestamp", async () => {
    const { formatGoogleSyncDateTime } = await import("./portal");
    expect(formatGoogleSyncDateTime("não-é-data")).toBe("");
  });
});


describe("recentGoogleSyncError", () => {
  it("is false by default and true only when the latest google sync has an error", () => {
    expect(buildPortalSummary(data()).recentGoogleSyncError).toBe(false);
    expect(buildPortalSummary(data({ recentGoogleSyncError: true })).recentGoogleSyncError).toBe(true);
    expect(buildPortalSummary(data({ recentGoogleSyncError: false })).recentGoogleSyncError).toBe(false);
  });
});


describe("formatGoogleSyncDateTime year padding", () => {
  it("pads years to four digits", async () => {
    const { formatGoogleSyncDateTime } = await import("./portal");
    const local = new Date(2026, 11, 11, 22, 5, 30);
    local.setFullYear(5);

    expect(formatGoogleSyncDateTime(local.toISOString())).toBe("11/12/0005 22:05");
  });
});

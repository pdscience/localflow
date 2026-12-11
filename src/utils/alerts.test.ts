import { describe, expect, it } from "vitest";
import { clients } from "@/data/mock";
import { buildAlerts } from "./insights";
import type { UpdateRequest } from "@/types";

const today = new Date("2026-11-27T00:00:00Z");
const base = () => structuredClone(clients[1]!);

const allPrefs = {
  notify_requests: true,
  notify_reviews: true,
  notify_domains: true,
  notify_invoices: true,
};

const makeRequest = (patch: Partial<UpdateRequest> = {}): UpdateRequest => ({
  id: "u-new",
  title: "Trocar foto da fachada",
  description: "Enviar nova foto",
  status: "pending",
  createdAt: "2026-11-27",
  priority: "high",
  origin: "client",
  requestedBy: "user-cliente",
  ...patch,
});

describe("buildAlerts", () => {
  it("flags unanswered reviews older than 14 days", () => {
    const alerts = buildAlerts([base()], { today });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ type: "review", clientId: "c2", severity: "medium" });
  });

  it("flags overdue invoices", () => {
    const client = base();
    client.invoices[0]!.status = "overdue";

    const alerts = buildAlerts([client], { today });

    expect(alerts.some((a) => a.type === "invoice" && a.severity === "high")).toBe(true);
  });

  it("flags domains expiring within 60 days but not far away ones", () => {
    const client = base();
    client.site.domainExpiry = "2026-12-10";

    const alerts = buildAlerts([client], { today });

    expect(alerts.some((a) => a.type === "domain")).toBe(true);
    expect(buildAlerts([base()], { today }).some((a) => a.type === "domain")).toBe(false);
  });

  it("flags stale pending requests", () => {
    const client = base();
    client.updateRequests[0]!.status = "pending";
    client.updateRequests[0]!.createdAt = "2026-11-01";

    const alerts = buildAlerts([client], { today });

    expect(alerts.some((a) => a.type === "request")).toBe(true);
  });

  it("escalates an expired domain and points alerts to the right tab", () => {
    const client = base();
    client.site.domainExpiry = "2026-11-01";

    const alerts = buildAlerts([client], { today });
    const domain = alerts.find((a) => a.type === "domain");

    expect(domain).toMatchObject({ severity: "high", tab: "site" });
    expect(alerts.find((a) => a.type === "review")).toMatchObject({ tab: "reviews" });
  });

  it("ignores invalid dates and returns nothing for an empty portfolio", () => {
    const client = base();
    client.site.domainExpiry = "data-invalida";

    expect(buildAlerts([client], { today }).some((a) => a.type === "domain")).toBe(false);
    expect(buildAlerts([], { today })).toEqual([]);
  });

  it("generates an immediate high alert for a client-origin pending request made today", () => {
    const client = base();
    client.updateRequests = [makeRequest()];

    const alerts = buildAlerts([client], { today, prefs: allPrefs });
    const requestAlerts = alerts.filter((a) => a.type === "request");

    expect(requestAlerts).toHaveLength(1);
    expect(requestAlerts[0]).toMatchObject({
      clientId: "c2",
      severity: "high",
      tab: "requests",
    });
    expect(requestAlerts[0]!.detail).toContain("Trocar foto da fachada");
  });

  it("does not generate an immediate alert for a manager-origin pending request made today", () => {
    const client = base();
    client.updateRequests = [makeRequest({ origin: "manager", requestedBy: null })];

    const alerts = buildAlerts([client], { today, prefs: allPrefs });

    expect(alerts.some((a) => a.type === "request")).toBe(false);
  });

  it("suppresses request alerts when notify_requests is off but keeps invoice alerts", () => {
    const client = base();
    client.invoices[0]!.status = "overdue";
    client.updateRequests = [
      makeRequest(),
      makeRequest({
        id: "u-old",
        title: "Solicitação antiga do gestor",
        origin: "manager",
        requestedBy: null,
        createdAt: "2026-11-01",
      }),
    ];

    const alerts = buildAlerts([client], {
      today,
      prefs: { ...allPrefs, notify_requests: false },
    });

    expect(alerts.some((a) => a.type === "request")).toBe(false);
    expect(alerts.some((a) => a.type === "invoice" && a.severity === "high")).toBe(true);
  });

  it("respects the review, domain and invoice preferences independently", () => {
    const client = base();
    client.invoices[0]!.status = "overdue";
    client.site.domainExpiry = "2026-12-10";
    client.updateRequests = [makeRequest()];

    const alerts = buildAlerts([client], {
      today,
      prefs: { notify_requests: true, notify_reviews: false, notify_domains: false, notify_invoices: false },
    });

    expect(alerts.some((a) => a.type === "invoice")).toBe(false);
    expect(alerts.some((a) => a.type === "domain")).toBe(false);
    expect(alerts.some((a) => a.type === "review")).toBe(false);
    expect(alerts.some((a) => a.type === "request" && a.severity === "high")).toBe(true);
  });

  it("keeps current rules when prefs is null", () => {
    const client = base();
    client.invoices[0]!.status = "overdue";
    client.site.domainExpiry = "2026-12-10";

    const alerts = buildAlerts([client], { today, prefs: null });

    expect(alerts.some((a) => a.type === "invoice")).toBe(true);
    expect(alerts.some((a) => a.type === "domain")).toBe(true);
    expect(alerts.some((a) => a.type === "review")).toBe(true);
  });
});

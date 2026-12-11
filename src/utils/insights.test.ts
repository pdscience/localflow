import { describe, expect, it } from "vitest";
import { clients } from "@/data/mock";
import { buildDiagnostic, flattenOpenRequests, summarizeClients } from "./insights";
import type { UpdateRequest } from "@/types";

describe("summarizeClients", () => {
  it("aggregates counts, ratings, pending work and revenue from the client list", () => {
    const summary = summarizeClients(clients);

    expect(summary.total).toBe(5);
    expect(summary.active).toBe(3);
    expect(summary.onboarding).toBe(1);
    expect(summary.paused).toBe(1);
    expect(summary.churned).toBe(0);
    expect(summary.averageRating).toBe(4.4);
    expect(summary.totalReviews).toBe(199);
    expect(summary.pendingRequests).toBe(4);
    expect(summary.openActions).toBe(15);
    expect(summary.revenueByPlan).toEqual({
      starter: 197,
      pro: 497,
      owner: 0,
      presence: 0,
      maintenance: 0,
      localpro: 297,
    });
  });

  it("uses the plan price stored on the client instead of a hardcoded table", () => {
    const fixture = structuredClone(clients);
    const pro = fixture.find((c) => c.company.plan === "pro")!;
    pro.company.planPriceMonthly = 600;

    expect(summarizeClients(fixture).revenueByPlan.pro).toBe(600);
  });

  it("averages ratings only over clients that have reviews", () => {
    const fixture = structuredClone(clients);
    fixture[0]!.reviews = { ...fixture[0]!.reviews, rating: 0, count: 0 };
    fixture[2]!.reviews = { ...fixture[2]!.reviews, rating: 0, count: 0 };

    expect(summarizeClients(fixture).averageRating).toBe(4.5);
  });

  it("returns zeroed totals for an empty client list", () => {
    const summary = summarizeClients([]);

    expect(summary).toEqual({
      total: 0,
      active: 0,
      onboarding: 0,
      paused: 0,
      churned: 0,
      averageRating: 0,
      totalReviews: 0,
      pendingRequests: 0,
      openActions: 0,
      revenueByPlan: {
        starter: 0,
        pro: 0,
        owner: 0,
        presence: 0,
        maintenance: 0,
        localpro: 0,
      },
    });
  });
});

describe("buildDiagnostic", () => {
  it("flags a business without a site and stale reviews as low presence needing localpro", () => {
    const result = buildDiagnostic({
      name: "Oficina Mecânica Exemplo",
      hasSite: false,
      lastReview: "2023",
      reviewCount: 18,
    });

    expect(result.level).toBe("Baixa");
    expect(result.score).toBe(20);
    expect(result.planId).toBe("localpro");
    expect(result.actions).toContain("Criar site profissional");
    expect(result.actions).toContain("Implantar processo de avaliações");
    expect(result.opportunity).toContain("Criar site profissional");
  });

  it("flags a business with a site, recent reviews and volume as high presence needing only management", () => {
    const result = buildDiagnostic({
      name: "Clínica Sorriso",
      hasSite: true,
      lastReview: "2026-11-20",
      reviewCount: 64,
    });

    expect(result.level).toBe("Alta");
    expect(result.score).toBe(100);
    expect(result.planId).toBe("presence");
    expect(result.actions).not.toContain("Criar site profissional");
    expect(result.actions).not.toContain("Implantar processo de avaliações");
    expect(result.actions).not.toContain("Ampliar volume de avaliações");
  });

  it("flags a business with a site but stale reviews as medium presence", () => {
    const result = buildDiagnostic({
      name: "Studio Beleza",
      hasSite: true,
      lastReview: "2023-04-18",
      reviewCount: 18,
    });

    expect(result.level).toBe("Média");
    expect(result.score).toBe(55);
    expect(result.planId).toBe("presence");
    expect(result.actions).toContain("Ampliar volume de avaliações");
  });

  it("still recommends growing reviews when there are none", () => {
    const result = buildDiagnostic({
      name: "Negócio Novo",
      hasSite: true,
      lastReview: "2026",
      reviewCount: 0,
    });

    expect(result.level).toBe("Média");
    expect(result.actions).toContain("Ampliar volume de avaliações");
  });

  it("rejects an invalid review date instead of scoring silently", () => {
    const result = buildDiagnostic({
      name: "Negócio",
      hasSite: true,
      lastReview: "abc",
      reviewCount: 10,
    });

    expect(result.valid).toBe(false);
    expect(result.actions).toEqual([]);
    expect(result.opportunity).toContain("data válida");
  });

  it("rejects malformed dates that parse as a valid year prefix", () => {
    for (const lastReview of ["2026-13-45", "2026abc", "2026/99"]) {
      const result = buildDiagnostic({ name: "Negócio", hasSite: true, lastReview, reviewCount: 10 });
      expect(result.valid).toBe(false);
    }
  });

  it("recommends ownership plans when the business wants to own the project", () => {
    const low = buildDiagnostic({
      name: "Baixa",
      hasSite: false,
      lastReview: "2023",
      reviewCount: 18,
      wantsOwnership: true,
    });
    const high = buildDiagnostic({
      name: "Alta",
      hasSite: true,
      lastReview: "2026",
      reviewCount: 60,
      wantsOwnership: true,
    });

    expect(low.planId).toBe("owner");
    expect(high.planId).toBe("maintenance");
  });
});


describe("flattenOpenRequests", () => {
  const makeRequest = (patch: Partial<UpdateRequest> = {}): UpdateRequest => ({
    id: "u1",
    title: "Solicitação",
    description: "Detalhes",
    status: "pending",
    createdAt: "2026-11-10",
    priority: "medium",
    origin: "manager",
    requestedBy: null,
    ...patch,
  });

  it("orders by priority (high, medium, low) then createdAt ascending and ignores done requests", () => {
    const a = structuredClone(clients[1]!);
    a.updateRequests = [
      makeRequest({ id: "a-low-old", priority: "low", createdAt: "2026-11-01" }),
      makeRequest({ id: "a-high-new", priority: "high", createdAt: "2026-11-20" }),
      makeRequest({ id: "a-done-high", priority: "high", createdAt: "2026-11-01", status: "done" }),
    ];
    const b = structuredClone(clients[0]!);
    b.updateRequests = [
      makeRequest({ id: "b-medium-oldest", priority: "medium", createdAt: "2026-10-01" }),
      makeRequest({ id: "b-high-old", priority: "high", createdAt: "2026-11-05", status: "in_progress" }),
    ];

    const open = flattenOpenRequests([a, b]);

    expect(open.map((o) => o.request.id)).toEqual([
      "b-high-old",
      "a-high-new",
      "b-medium-oldest",
      "a-low-old",
    ]);
    expect(open[0]).toMatchObject({ clientId: b.company.id, clientName: b.company.name });
    expect(open.some((o) => o.request.id === "a-done-high")).toBe(false);
  });

  it("returns an empty array when there are no open requests", () => {
    const client = structuredClone(clients[1]!);
    client.updateRequests = [
      makeRequest({ id: "done-1", status: "done" }),
    ];

    expect(flattenOpenRequests([client])).toEqual([]);
    expect(flattenOpenRequests([])).toEqual([]);
  });
});

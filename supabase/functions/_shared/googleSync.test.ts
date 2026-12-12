import { describe, expect, it } from "vitest";
import type { ReviewRow } from "@/types/database";
import type {
  GooglePerformanceInput,
  GoogleProfileInput,
  GoogleReviewInput,
} from "./googleSync";
import {
  normalizeReviewText,
  planReconciliation,
  toMetricUpserts,
  toProfilePatch,
} from "./googleSync";

const manual: ReviewRow = {
  id: "m1",
  client_id: "c1",
  author: "João Silva",
  rating: 5,
  text: "Ótimo serviço!",
  date: "2026-08-10",
  replied: false,
  google_review_id: null,
};

describe("googleSync (puro)", () => {
  it("(a) casa exato após normalização (acento, case e espaços)", () => {
    const google: GoogleReviewInput[] = [
      { id: "g1", author: "joão silva", rating: 5, text: "otimo servico!", date: "2026-08-10", replied: false },
    ];

    expect(normalizeReviewText("Ótimo Serviço!  ")).toBe("otimo servico!");
    const result = planReconciliation([manual], google);

    expect(result.matches).toEqual([{ manualId: "m1", google: google[0]! }]);
    expect(result.unmatchedManual).toEqual([]);
    expect(result.unmatchedGoogle).toEqual([]);
  });

  it("(b) texto divergente não casa: sem match dos dois lados (uma palavra diferente)", () => {
    const google: GoogleReviewInput[] = [
      { id: "g1", author: "João Silva", rating: 5, text: "Ótimo atendimento!", date: "2026-08-10", replied: false },
    ];

    const result = planReconciliation([manual], google);

    expect(result.matches).toEqual([]);
    expect(result.unmatchedManual).toEqual([manual]);
    expect(result.unmatchedGoogle).toEqual(google);
  });

  it("(d2) patch de perfil parcial: só o campo informado entra no patch", () => {
    const input: GoogleProfileInput = {
      name: "Oficina X",
      category: undefined,
      address: undefined,
      phone: undefined,
      hours: undefined,
      photos: undefined,
      posts: undefined,
      verified: undefined,
      profile_url: undefined,
    };

    const patch = toProfilePatch(input);

    expect(patch).toEqual({ name: "Oficina X" });
    expect(patch).not.toHaveProperty("completeness");
    expect(patch).not.toHaveProperty("last_synced_at");
    expect(patch).not.toHaveProperty("client_id");
  });

  it("(d3) profile_url explicitamente null é incluído no patch", () => {
    const input: GoogleProfileInput = { profile_url: null };

    const patch = toProfilePatch(input);

    expect(patch).toEqual({ profile_url: null });
  });

  it("(c) duplicatas no Google geram 1 entrada (primeira vence)", () => {
    const google: GoogleReviewInput[] = [
      { id: "g1", author: "João Silva", rating: 5, text: "otimo servico!", date: "2026-08-10", replied: false },
      { id: "g2", author: "João Silva", rating: 5, text: "otimo servico!", date: "2026-08-10", replied: false },
    ];

    const result = planReconciliation([manual], google);

    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]!.google.id).toBe("g1");
    expect(result.unmatchedManual).toEqual([]);
    expect(result.unmatchedGoogle).toHaveLength(1);
    expect(result.unmatchedGoogle[0]!.id).toBe("g2");
  });

  it("(d) patch de perfil não toca completeness", () => {
    const input: GoogleProfileInput = {
      name: "Oficina X",
      category: "Oficina mecânica",
      address: "Rua A, 1",
      phone: "(67) 99999-0000",
      hours: "Seg-Sex 08:00-18:00",
      photos: 10,
      posts: 3,
      verified: true,
      profile_url: "https://maps.example.com",
    };

    const patch = toProfilePatch(input);

    expect(patch).toEqual({
      name: "Oficina X",
      category: "Oficina mecânica",
      address: "Rua A, 1",
      phone: "(67) 99999-0000",
      hours: "Seg-Sex 08:00-18:00",
      photos: 10,
      posts: 3,
      verified: true,
      profile_url: "https://maps.example.com",
    });
    expect(patch).not.toHaveProperty("completeness");
    expect(patch).not.toHaveProperty("last_synced_at");
    expect(patch).not.toHaveProperty("client_id");
  });

  it("(e) upserts de métricas com o period informado no argumento (não no valor)", () => {
    const values: GooglePerformanceInput[] = [
      { label: "Visualizações", value: "1240", delta: "+12%", trend: "up" },
      { label: "Ligações", value: "42", delta: "-5", trend: "down" },
    ];

    const upserts = toMetricUpserts("c1", "2026-11", values);

    expect(upserts).toEqual([
      { client_id: "c1", label: "Visualizações", value: "1240", delta: "+12%", trend: "up", period: "2026-11" },
      { client_id: "c1", label: "Ligações", value: "42", delta: "-5", trend: "down", period: "2026-11" },
    ]);
    expect(upserts[0]!).not.toHaveProperty("id");
    // period vem do argumento do toMetricUpserts, nunca do valor da entrada
    expect(upserts.every((u) => u.period === "2026-11")).toBe(true);
  });
});

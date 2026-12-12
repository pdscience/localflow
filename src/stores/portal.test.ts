import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({
  fetchPortalData: vi.fn(),
  createPortalRequest: vi.fn(),
}));

vi.mock("@/api/portal", () => api);

vi.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ user: { id: "u-cliente" }, portalClientId: "c1" }),
}));

import { usePortalStore } from "./portal";
import type { PortalData } from "@/api/portal";

const portalData = (patch: Partial<PortalData> = {}): PortalData => ({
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
  site: null,
  google: null,
  planName: "Clínica / Empresa Estruturada",
  reviews: [
    {
      id: "r1",
      client_id: "c1",
      author: "Beatriz",
      rating: 5,
      text: "Ótima",
      date: "2026-11-20",
      replied: true,
      google_review_id: null,
    },
    {
      id: "r2",
      client_id: "c1",
      author: "Ricardo",
      rating: 4,
      text: "Bom",
      date: "2026-11-12",
      replied: false,
      google_review_id: null,
    },
  ],
  requests: [],
  invoices: [],
  agency: { agency: "LocalFlow", phone: "(67) 3333-0000", email: "oi@localflow.com" },
  ...patch,
});

describe("portal store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    api.fetchPortalData.mockResolvedValue(portalData());
    api.createPortalRequest.mockResolvedValue({ id: "u2", client_id: "c1", title: "Novo título" });
  });

  it("starts empty with no summary", () => {
    const store = usePortalStore();

    expect(store.data).toBeNull();
    expect(store.summary).toBeNull();
    expect(store.loading).toBe(false);
    expect(store.saving).toBe(false);
    expect(store.error).toBe("");
  });

  it("loads the portal data and derives the summary from it", async () => {
    const store = usePortalStore();

    await store.load("c1");

    expect(api.fetchPortalData).toHaveBeenCalledWith("c1");
    expect(store.data?.client.name).toBe("Clínica Sorriso");
    expect(store.summary).toMatchObject({
      rating: 4.5,
      count: 2,
      hasSite: false,
      googleCompleteness: 0,
    });
    expect(store.loading).toBe(false);
    expect(store.error).toBe("");
  });

  it("reports a load failure instead of keeping a partial state", async () => {
    api.fetchPortalData.mockRejectedValue(new Error("sem conexão"));
    const store = usePortalStore();

    await store.load("c1");

    expect(store.error).toBe("sem conexão");
    expect(store.data).toBeNull();
    expect(store.summary).toBeNull();
    expect(store.loading).toBe(false);
  });

  it("creates a request with the auth user id and trimmed values, then reloads", async () => {
    const store = usePortalStore();
    await store.load("c1");

    const ok = await store.addRequest({ title: "  Novo título  ", description: "  Detalhes  " });

    expect(ok).toBe(true);
    expect(api.createPortalRequest).toHaveBeenCalledWith("c1", "u-cliente", {
      title: "Novo título",
      description: "Detalhes",
    });
    // load inicial + recarga ao concluir
    expect(api.fetchPortalData).toHaveBeenCalledTimes(2);
    expect(store.saving).toBe(false);
    expect(store.error).toBe("");
  });

  it("falls back to the auth portal client id when addRequest runs before any load", async () => {
    const store = usePortalStore();

    const ok = await store.addRequest({ title: "Pedido", description: "" });

    expect(ok).toBe(true);
    expect(api.createPortalRequest).toHaveBeenCalledWith("c1", "u-cliente", {
      title: "Pedido",
      description: "",
    });
    expect(api.fetchPortalData).toHaveBeenCalledWith("c1");
  });

  it("rejects an empty title without calling the API", async () => {
    const store = usePortalStore();
    await store.load("c1");

    const ok = await store.addRequest({ title: "   ", description: "Detalhes" });

    expect(ok).toBe(false);
    expect(api.createPortalRequest).not.toHaveBeenCalled();
    expect(api.fetchPortalData).toHaveBeenCalledTimes(1);
    expect(store.error).not.toBe("");
    expect(store.saving).toBe(false);
  });

  it("returns false and exposes the error when creating a request fails, without reloading", async () => {
    api.createPortalRequest.mockRejectedValue(new Error("RLS negado"));
    const store = usePortalStore();
    await store.load("c1");

    const ok = await store.addRequest({ title: "Novo título", description: "Detalhes" });

    expect(ok).toBe(false);
    expect(store.error).toBe("RLS negado");
    expect(api.fetchPortalData).toHaveBeenCalledTimes(1);
    expect(store.saving).toBe(false);
  });

  it("clears data, summary and error when the client session ends", async () => {
    const store = usePortalStore();
    await store.load("c1");

    store.clear();

    expect(store.data).toBeNull();
    expect(store.summary).toBeNull();
    expect(store.error).toBe("");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({
  fetchBootstrap: vi.fn(),
  saveRequestStatus: vi.fn(),
  createHistoryRecord: vi.fn(),
  setActionDone: vi.fn(),
  createClientRecord: vi.fn(),
}));

vi.mock("@/api/localflow", () => api);

vi.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ user: { id: "u-gestor" } }),
}));

import { useLocalFlowStore } from "./localflow";

const client = {
  company: { id: "c1", name: "Clínica Sorriso", status: "active", planPriceMonthly: 497 },
  updateRequests: [{ id: "u1", status: "pending" }],
  actions: [{ id: "a1", done: false }],
  reviews: { rating: 4.8, count: 10 },
};

describe("localflow store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    api.fetchBootstrap.mockResolvedValue({ plans: [], clients: [client], settings: null });
    api.saveRequestStatus.mockResolvedValue({ id: "u1", status: "done" });
    api.createHistoryRecord.mockResolvedValue({ id: "h-new" });
    api.setActionDone.mockResolvedValue({ id: "a1", done: true });
    api.createClientRecord.mockResolvedValue({ id: "c2" });
  });

  it("loads clients and plans from the API into state", async () => {
    const store = useLocalFlowStore();

    await store.load();

    expect(store.clientsList).toEqual([client]);
    expect(store.loading).toBe(false);
    expect(store.error).toBe("");
  });

  it("sums MRR from the stored plan price of active/onboarding clients only", async () => {
    const store = useLocalFlowStore();
    await store.load();

    expect(store.mrr).toBe(497);

    store.clientsList[0]!.company.status = "paused";
    expect(store.mrr).toBe(0);
    store.clientsList[0]!.company.status = "active";
  });

  it("reports a load failure instead of showing stale demo data", async () => {
    api.fetchBootstrap.mockRejectedValue(new Error("sem conexão"));
    const store = useLocalFlowStore();

    await store.load();

    expect(store.error).toBe("sem conexão");
    expect(store.clientsList).toEqual([]);
  });

  it("persists a request status change and refreshes after success", async () => {
    const store = useLocalFlowStore();
    await store.load();

    await store.setRequestStatus("c1", "u1", "done");

    expect(api.saveRequestStatus).toHaveBeenCalledWith("c1", "u1", "done");
    expect(api.fetchBootstrap).toHaveBeenCalledTimes(2);
    expect(store.error).toBe("");
  });

  it("keeps local state untouched when a write fails", async () => {
    api.saveRequestStatus.mockRejectedValue(new Error("RLS negado"));
    const store = useLocalFlowStore();
    await store.load();

    await store.setRequestStatus("c1", "u1", "done");

    expect(store.error).toBe("RLS negado");
    expect(store.clientsList[0]!.updateRequests[0]!.status).toBe("pending");
  });

  it("returns false to the caller when a write fails", async () => {
    api.saveRequestStatus.mockRejectedValueOnce(new Error("RLS negado"));
    const store = useLocalFlowStore();
    await store.load();

    const ok = await store.setRequestStatus("c1", "u1", "done");

    expect(ok).toBe(false);
  });

  it("passes the gestor id when creating a client", async () => {
    const store = useLocalFlowStore();
    const input = { name: "Nova" };

    await store.addClient(input as never);

    expect(api.createClientRecord).toHaveBeenCalledWith(input, "u-gestor");
  });

  it("adds a history entry and refreshes after success", async () => {
    const store = useLocalFlowStore();
    await store.load();
    const input = {
      type: "Manutenção",
      description: "Atualização do site",
      responsible: "Agência",
      status: "done" as const,
      date: "2026-12-11",
    };

    const ok = await store.addHistory("c1", input);

    expect(ok).toBe(true);
    expect(api.createHistoryRecord).toHaveBeenCalledWith("c1", input);
    expect(api.fetchBootstrap).toHaveBeenCalledTimes(2);
    expect(store.error).toBe("");
  });

  it("finishRequest saves done status then creates the concluded history entry in one run", async () => {
    const store = useLocalFlowStore();
    await store.load();
    const today = new Date().toISOString().slice(0, 10);

    const ok = await store.finishRequest("c1", { id: "u1", title: "Trocar banner" });

    expect(ok).toBe(true);
    expect(api.saveRequestStatus).toHaveBeenCalledWith("c1", "u1", "done");
    expect(api.createHistoryRecord).toHaveBeenCalledWith("c1", {
      type: "Solicitação concluída",
      description: "Trocar banner",
      responsible: "Agência",
      status: "done",
      date: today,
    });
    expect(api.saveRequestStatus.mock.invocationCallOrder[0]!).toBeLessThan(api.createHistoryRecord.mock.invocationCallOrder[0]!);
    // Single run() reload: 1 from load() + 1 after both writes (not one per write).
    expect(api.fetchBootstrap).toHaveBeenCalledTimes(2);
    expect(store.error).toBe("");
  });

  it("finishRequest surfaces the error when history fails after the status was saved", async () => {
    api.createHistoryRecord.mockRejectedValue(new Error("Histórico falhou"));
    const store = useLocalFlowStore();
    await store.load();

    const ok = await store.finishRequest("c1", { id: "u1", title: "Trocar banner" });

    expect(ok).toBe(false);
    expect(api.saveRequestStatus).toHaveBeenCalledWith("c1", "u1", "done");
    expect(store.error).toBe("Histórico falhou");
  });

  it("clears data when the gestor session ends", async () => {
    const store = useLocalFlowStore();
    await store.load();

    store.clear();

    expect(store.clientsList).toEqual([]);
    expect(store.settings).toBeNull();
    expect(store.selectedId).toBe("");
  });
});

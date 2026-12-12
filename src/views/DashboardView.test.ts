import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import type { Client } from "@/types";
import type { SyncLogRow } from "@/types/database";
import type { SyncResult } from "@/api/google";
import { formatGoogleSyncDateTime } from "@/utils/portal";

const mocks = vi.hoisted(() => ({
  getLastSync: vi.fn(),
  requestGoogleSync: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/api/google", () => ({
  getLastSync: mocks.getLastSync,
  requestGoogleSync: mocks.requestGoogleSync,
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import DashboardView from "./DashboardView.vue";
import { useLocalFlowStore } from "@/stores/localflow";
import { clients } from "@/data/mock";

const clientFixture = (patch: Partial<Client["company"]> = {}): Client => {
  const cloned = structuredClone(clients[0]!);
  cloned.company = { ...cloned.company, id: "c1", name: "Clínica Sorriso", ...patch };
  return cloned;
};

const syncLog = (patch: Partial<SyncLogRow> = {}): SyncLogRow => ({
  id: "s1",
  client_id: "c1",
  source: "google",
  status: "success",
  started_at: "2026-12-10T12:00:00.000Z",
  finished_at: "2026-12-10T12:01:00.000Z",
  records: 3,
  error: null,
  detalhe: {},
  ...patch,
});

const emptySync = (patch: Partial<SyncResult> = {}): SyncResult => ({
  clients: 1,
  upsertedReviews: 0,
  upsertedMetrics: 0,
  errors: [],
  ...patch,
});

const reconciliationPreview = (patch: Record<string, unknown> = {}): SyncResult =>
  emptySync({
    dryRun: true,
    plans: [
      {
        clientId: "c1",
        reconciliation: {
          needed: true,
          applied: false,
          matches: [{}, {}], // 2 casadas
          unmatchedManual: [{}], // 1 só manual
          unmatchedGoogle: [{}, {}, {}], // 3 só no Google
          ...patch,
        },
      },
    ],
  });

const buttonByText = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find((b) => b.text().includes(text));

const mountGoogleTab = async (clientPatch: Partial<Client["company"]> = {}) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useLocalFlowStore();
  const cloned = clientFixture(clientPatch);
  store.clientsList = [cloned];
  store.selectedId = "c1";
  store.activeTab = "google";
  (store as unknown as { load: typeof mocks.load }).load = mocks.load;

  const wrapper = mount(DashboardView, {
    global: { plugins: [pinia], stubs: { StatusBadge: true } },
  });
  await flushPromises();
  return wrapper;
};

describe("DashboardView — aba Google", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLastSync.mockResolvedValue(null);
    mocks.requestGoogleSync.mockResolvedValue(emptySync());
    mocks.load.mockResolvedValue(undefined);
  });

  it("renders a last-sync badge from sync_logs for the selected client", async () => {
    const started = "2026-12-10T12:00:00.000Z";
    mocks.getLastSync.mockResolvedValue(syncLog({ started_at: started, finished_at: "2026-12-10T12:01:00.000Z" }));

    const wrapper = await mountGoogleTab();

    expect(mocks.getLastSync).toHaveBeenCalledWith("c1");
    expect(wrapper.text()).toContain(formatGoogleSyncDateTime("2026-12-10T12:01:00.000Z"));
  });

  it("shows a no-sync state when there is no sync log", async () => {
    const wrapper = await mountGoogleTab();

    expect(wrapper.text()).toContain("Google sem sincronização");
  });

  it("shows recent sync errors", async () => {
    mocks.getLastSync.mockResolvedValue(syncLog({ status: "error", error: "GoogleAuthError: expired" }));

    const wrapper = await mountGoogleTab();

    expect(wrapper.text()).toContain("GoogleAuthError: expired");
  });

  it("Sincronizar agora runs a plain sync for the selected client, reloads, and shows errors", async () => {
    const wrapper = await mountGoogleTab();

    await buttonByText(wrapper, "Sincronizar agora")!.trigger("click");
    await flushPromises();

    expect(mocks.requestGoogleSync).toHaveBeenCalledWith({ clientId: "c1" });
    expect(mocks.load).toHaveBeenCalled();
  });

  it("Sincronizar agora surfaces per-client errors returned by the Edge Function", async () => {
    mocks.requestGoogleSync.mockResolvedValue(emptySync({ errors: [{ clientId: "c1", error: "Token expirado." }] }));
    const wrapper = await mountGoogleTab();

    await buttonByText(wrapper, "Sincronizar agora")!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Token expirado.");
  });

  it("Sincronizar agora surfaces thrown errors", async () => {
    mocks.requestGoogleSync.mockRejectedValue(new Error("Integração Google não configurada no servidor."));
    const wrapper = await mountGoogleTab();

    await buttonByText(wrapper, "Sincronizar agora")!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Integração Google não configurada no servidor.");
  });

  it("Ver prévia da reconciliação runs dryRun and shows matched / só-manual / só-Google counts without applying", async () => {
    mocks.requestGoogleSync.mockResolvedValue(reconciliationPreview());
    const wrapper = await mountGoogleTab();

    await buttonByText(wrapper, "Ver prévia da reconciliação")!.trigger("click");
    await flushPromises();

    expect(mocks.requestGoogleSync).toHaveBeenCalledWith({ clientId: "c1", dryRun: true });
    expect(mocks.requestGoogleSync).not.toHaveBeenCalledWith(
      expect.objectContaining({ applyReconciliation: true }),
    );
    const text = wrapper.text();
    expect(text).toContain("Casadas");
    expect(text).toContain("Só manuais");
    expect(text).toContain("Só no Google");
    // contagens
    expect(text).toMatch(/Casadas[^0-9]*2/);
    expect(text).toMatch(/Só manuais[^0-9]*1/);
    expect(text).toMatch(/Só no Google[^0-9]*3/);
    // nada aplicado ainda
    expect(mocks.requestGoogleSync).toHaveBeenCalledTimes(1);
  });

  it("Aplicar reconciliação requires confirmation and calls applyReconciliation", async () => {
    mocks.requestGoogleSync.mockResolvedValueOnce(reconciliationPreview());
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await mountGoogleTab();

    await buttonByText(wrapper, "Ver prévia da reconciliação")!.trigger("click");
    await flushPromises();

    await buttonByText(wrapper, "Aplicar reconciliação")!.trigger("click");
    await flushPromises();

    expect(confirmSpy).toHaveBeenCalled();
    expect(mocks.requestGoogleSync).toHaveBeenCalledTimes(1); // só a prévia

    confirmSpy.mockReturnValue(true);
    await buttonByText(wrapper, "Aplicar reconciliação")!.trigger("click");
    await flushPromises();

    expect(mocks.requestGoogleSync).toHaveBeenCalledWith({ clientId: "c1", applyReconciliation: true });
    expect(mocks.load).toHaveBeenCalled();
  });

  it("hides the reconciliation offer when it is not the first sync and no preview is loaded", async () => {
    const wrapper = await mountGoogleTab({ googleReconciledAt: "2026-12-01T00:00:00.000Z" });

    expect(buttonByText(wrapper, "Ver prévia da reconciliação")).toBeFalsy();
    expect(buttonByText(wrapper, "Sincronizar agora")).toBeTruthy();
  });
});


describe("Google tab review fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLastSync.mockResolvedValue(null);
    mocks.requestGoogleSync.mockResolvedValue(emptySync());
    mocks.load.mockResolvedValue(undefined);
  });

  it("Ver prévia button exposes accessible name Ver prévia", async () => {
    const wrapper = await mountGoogleTab();

    const button = buttonByText(wrapper, "Ver prévia da reconciliação")!;
    expect(button.attributes("aria-label")).toBe("Ver prévia");
  });

  it("failed sync shows last attempt, not Google atualizado em", async () => {
    const started = "2026-12-10T12:00:00.000Z";
    mocks.getLastSync.mockResolvedValue(syncLog({ status: "error", started_at: started, finished_at: null, error: "x" }));
    const wrapper = await mountGoogleTab();

    const { formatGoogleSyncDateTime } = await import("@/utils/portal");
    expect(wrapper.text()).toContain("Última tentativa em " + formatGoogleSyncDateTime(started));
    expect(wrapper.text()).not.toContain("Google atualizado em");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  getGoogleConnection: vi.fn(),
  getLastSync: vi.fn(),
  startGoogleConnect: vi.fn(),
  disconnectGoogle: vi.fn(),
  storeRef: null as unknown,
  authRef: null as unknown,
}));

vi.mock("@/api/google", () => ({
  getGoogleConnection: mocks.getGoogleConnection,
  getLastSync: mocks.getLastSync,
  startGoogleConnect: mocks.startGoogleConnect,
  disconnectGoogle: mocks.disconnectGoogle,
}));

vi.mock("@/stores/localflow", async () => {
  const { reactive } = await import("vue");
  const store = reactive({
    settings: {
      agency: "LocalFlow",
      email: "oi@localflow.com",
      phone: "",
      city: "",
      currency: "BRL",
      timezone: "America/Campo_Grande",
      date_format: "DD/MM/AAAA",
      notify_requests: true,
      notify_reviews: true,
      notify_domains: true,
      notify_invoices: false,
    },
    saving: false,
    error: "",
    saveSettings: vi.fn(async () => {}),
  });
  mocks.storeRef = store;
  return { useLocalFlowStore: () => store };
});

vi.mock("@/stores/auth", () => {
  const auth = { user: { id: "u-gestor", email: "gestor@localflow.com" } };
  mocks.authRef = auth;
  return { useAuthStore: () => auth };
});

import SettingsView from "./SettingsView.vue";
import type { GoogleConnectionRow, SyncLogRow } from "@/types/database";

const connection = (patch: Partial<GoogleConnectionRow> = {}): GoogleConnectionRow => ({
  id: "g1",
  user_id: "u-gestor",
  google_email: "agencia@example.com",
  status: "connected",
  scopes: ["https://www.googleapis.com/auth/business.manage"],
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-10T10:00:00.000Z",
  ...patch,
});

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

const buttonByText = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find((b) => b.text().includes(text));

describe("SettingsView — integração Google real", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getGoogleConnection.mockResolvedValue(null);
    mocks.getLastSync.mockResolvedValue(null);
    mocks.startGoogleConnect.mockResolvedValue(undefined);
    mocks.disconnectGoogle.mockResolvedValue(undefined);
  });

  it("shows a clear 'Não conectado' state with a Conectar Google button when nothing is connected", async () => {
    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain("Google Business Profile");
    expect(wrapper.text()).toContain("Não conectado");
    expect(buttonByText(wrapper, "Conectar Google")).toBeTruthy();
    expect(buttonByText(wrapper, "Desconectar")).toBeFalsy();
    expect(mocks.getGoogleConnection).toHaveBeenCalledTimes(1);
    expect(mocks.getLastSync).toHaveBeenCalledTimes(1);
  });

  it("shows 'Conectado como <email>', last sync from sync_logs and a Desconectar button when connected", async () => {
    mocks.getGoogleConnection.mockResolvedValue(connection());
    mocks.getLastSync.mockResolvedValue(syncLog({ started_at: "2026-12-10T12:00:00.000Z" }));

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain("Conectado como agencia@example.com");
    expect(wrapper.text()).toContain("Última sync");
    expect(wrapper.text()).not.toContain("Não conectado");
    expect(buttonByText(wrapper, "Desconectar")).toBeTruthy();
    expect(buttonByText(wrapper, "Conectar Google")).toBeFalsy();
  });

  it("shows the expired state with a reconnect button when the token expired", async () => {
    mocks.getGoogleConnection.mockResolvedValue(connection({ status: "expired", google_email: "agencia@example.com" }));

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain("Expirado");
    expect(buttonByText(wrapper, "Conectar Google")).toBeTruthy();
    expect(buttonByText(wrapper, "Desconectar")).toBeFalsy();
  });

  it("Conectar Google starts the OAuth flow with returnTo back to /settings", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const wrapper = mount(SettingsView);
    await flushPromises();

    await buttonByText(wrapper, "Conectar Google")!.trigger("click");
    await flushPromises();

    expect(mocks.startGoogleConnect).toHaveBeenCalledTimes(1);
    const returnTo = mocks.startGoogleConnect.mock.calls[0]![0] as string;
    expect(returnTo).toContain("/settings");
  });

  it("Desconectar asks for confirmation and only disconnects when confirmed", async () => {
    mocks.getGoogleConnection.mockResolvedValue(connection());
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    const wrapper = mount(SettingsView);
    await flushPromises();

    await buttonByText(wrapper, "Desconectar")!.trigger("click");
    await flushPromises();

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectGoogle).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    await buttonByText(wrapper, "Desconectar")!.trigger("click");
    await flushPromises();

    expect(mocks.disconnectGoogle).toHaveBeenCalledTimes(1);
  });

  it("shows integration errors without crashing", async () => {
    mocks.getGoogleConnection.mockRejectedValue(new Error("Falha ao ler a conexão."));

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain("Falha ao ler a conexão.");
    expect(wrapper.text()).toContain("Não conectado");
  });
});


describe("SettingsView review fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getGoogleConnection.mockResolvedValue(connection({ status: "connected" }));
    mocks.getLastSync.mockResolvedValue(null);
    mocks.startGoogleConnect.mockResolvedValue(undefined);
    mocks.disconnectGoogle.mockResolvedValue(undefined);
  });

  it("truthy invalid timestamp renders fallback instead of empty last-sync", async () => {
    mocks.getLastSync.mockResolvedValue(syncLog({ started_at: "não-é-data", finished_at: null }));

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain("Nenhuma sincronização registrada.");
    expect(wrapper.text()).not.toMatch(/Última sync:\s*\(ok\)/);
  });
});

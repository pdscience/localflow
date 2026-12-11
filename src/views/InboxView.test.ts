import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, RouterLinkStub } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  stateRef: null as unknown,
}));

vi.mock("@/stores/localflow", async () => {
  const { reactive } = await import("vue");
  const state = reactive({
    clientsList: [],
    loading: false,
    error: "",
  });
  mocks.stateRef = state;
  return { useLocalFlowStore: () => state };
});

import InboxView from "./InboxView.vue";
import { clients } from "@/data/mock";
import type { Client, UpdateRequest } from "@/types";

type MockState = {
  clientsList: Client[];
  loading: boolean;
  error: string;
};

const state = (): MockState => mocks.stateRef as MockState;

const dayOffset = (days: number) => {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
};

const makeRequest = (patch: Partial<UpdateRequest> = {}): UpdateRequest => ({
  id: "u1",
  title: "Solicitação",
  description: "Descrição da solicitação",
  status: "pending",
  createdAt: dayOffset(0),
  priority: "medium",
  origin: "manager",
  requestedBy: null,
  ...patch,
});

const withRequests = (source: Client, requests: UpdateRequest[]): Client => {
  const client = structuredClone(source);
  client.updateRequests = requests;
  return client;
};

describe("InboxView", () => {
  beforeEach(() => {
    const s = state();
    s.clientsList = [];
    s.loading = false;
    s.error = "";
  });

  it("lists open requests with company, origin, age and a deep link to the dashboard requests tab", () => {
    state().clientsList = [
      withRequests(clients[1]!, [
        makeRequest({
          id: "u-low",
          title: "Atualizar horários",
          description: "Domingo abre às 9h",
          priority: "low",
          origin: "manager",
          createdAt: dayOffset(5),
        }),
        makeRequest({
          id: "u-high",
          title: "Trocar telefone",
          description: "Novo número principal",
          priority: "high",
          origin: "client",
          requestedBy: "user-cliente",
          createdAt: dayOffset(0),
        }),
        makeRequest({ id: "u-done", title: "Já concluída", status: "done", priority: "high" }),
      ]),
    ];

    const wrapper = mount(InboxView, { global: { stubs: { RouterLink: RouterLinkStub } } });
    const text = wrapper.text();

    expect(text).toContain("Clínica Sorriso");
    expect(text).toContain("Trocar telefone");
    expect(text).toContain("Cliente");
    expect(text).toContain("Gestor");
    expect(text).toContain("hoje");
    expect(text).toContain("há 5 dias");
    expect(text).not.toContain("Já concluída");

    const links = wrapper.findAllComponents(RouterLinkStub);
    expect(links).toHaveLength(2);
    expect(links[0]!.props().to).toEqual({
      path: "/dashboard",
      query: { client: "c2", tab: "requests" },
    });
    // high priority first despite being listed second in the fixture
    expect(text.indexOf("Trocar telefone")).toBeLessThan(text.indexOf("Atualizar horários"));
  });

  it("shows the empty state when there are no open requests", () => {
    state().clientsList = [
      withRequests(clients[1]!, [makeRequest({ status: "done" })]),
    ];

    const wrapper = mount(InboxView, { global: { stubs: { RouterLink: RouterLinkStub } } });

    expect(wrapper.text()).toContain("Nenhuma solicitação em aberto");
  });

  it("shows loading and error states from the store", () => {
    state().loading = true;
    const loadingWrapper = mount(InboxView, { global: { stubs: { RouterLink: RouterLinkStub } } });
    expect(loadingWrapper.text()).toContain("Carregando");

    state().loading = false;
    state().error = "Falha ao carregar os dados.";
    const errorWrapper = mount(InboxView, { global: { stubs: { RouterLink: RouterLinkStub } } });
    expect(errorWrapper.text()).toContain("Falha ao carregar os dados.");
  });
});

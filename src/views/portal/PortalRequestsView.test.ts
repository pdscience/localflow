import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  addRequest: vi.fn(),
  stateRef: null as unknown,
}));

vi.mock("@/stores/portal", async () => {
  const { reactive } = await import("vue");
  const state = reactive({
    data: null,
    summary: null,
    loading: false,
    saving: false,
    error: "",
    addRequest: mocks.addRequest,
    load: async () => {},
    clear: () => {},
  });
  mocks.stateRef = state;
  return { usePortalStore: () => state };
});

import PortalRequestsView from "./PortalRequestsView.vue";
import type { PortalData } from "@/api/portal";
import type { RequestRow } from "@/types/database";

type MockState = {
  data: PortalData | null;
  summary: unknown;
  loading: boolean;
  saving: boolean;
  error: string;
};

const state = (): MockState => mocks.stateRef as MockState;

const request = (patch: Partial<RequestRow> = {}): RequestRow => ({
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

const portalData = (requests: RequestRow[]): PortalData => ({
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
  reviews: [],
  requests,
  invoices: [],
  agency: null,
});

const titleInput = (wrapper: ReturnType<typeof mount>) =>
  wrapper.find('[name="title"]');
const descriptionInput = (wrapper: ReturnType<typeof mount>) =>
  wrapper.find('[name="description"]');
const inputValue = (wrapper: ReturnType<typeof mount>, name: string) =>
  (wrapper.find(`[name="${name}"]`).element as HTMLInputElement | HTMLTextAreaElement).value;

describe("PortalRequestsView", () => {
  beforeEach(() => {
    mocks.addRequest.mockReset();
    const s = state();
    s.data = portalData([]);
    s.summary = {};
    s.loading = false;
    s.saving = false;
    s.error = "";
  });

  it("shows the loading state while the summary is still null", () => {
    state().data = null;
    state().summary = null;

    const wrapper = mount(PortalRequestsView);

    expect(wrapper.text()).toContain("Carregando");
    expect(wrapper.find('[name="title"]').exists()).toBe(false);
  });

  it("does not call addRequest when the title is empty or only whitespace", async () => {
    const wrapper = mount(PortalRequestsView);
    await titleInput(wrapper).setValue("   ");
    await descriptionInput(wrapper).setValue("Detalhes");
    await wrapper.find("form").trigger("submit");

    expect(mocks.addRequest).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Informe o título da solicitação.");
    expect(inputValue(wrapper, "description")).toBe("Detalhes");
  });

  it("calls addRequest once with trimmed values and clears the fields when it returns true", async () => {
    mocks.addRequest.mockResolvedValue(true);
    const wrapper = mount(PortalRequestsView);
    await titleInput(wrapper).setValue("  Novo site  ");
    await descriptionInput(wrapper).setValue("  Preciso de uma página nova  ");
    await wrapper.find("form").trigger("submit");

    expect(mocks.addRequest).toHaveBeenCalledTimes(1);
    expect(mocks.addRequest).toHaveBeenCalledWith({
      title: "Novo site",
      description: "Preciso de uma página nova",
    });
    expect(inputValue(wrapper, "title")).toBe("");
    expect(inputValue(wrapper, "description")).toBe("");
  });

  it("keeps the fields and shows the store error when addRequest returns false", async () => {
    mocks.addRequest.mockImplementation(async () => {
      state().error = "RLS negado";
      return false;
    });
    const wrapper = mount(PortalRequestsView);
    await titleInput(wrapper).setValue("Novo site");
    await descriptionInput(wrapper).setValue("Detalhes");
    await wrapper.find("form").trigger("submit");

    expect(inputValue(wrapper, "title")).toBe("Novo site");
    expect(inputValue(wrapper, "description")).toBe("Detalhes");
    expect(wrapper.text()).toContain("RLS negado");
  });

  it("shows a fallback error when addRequest returns false without a store error", async () => {
    mocks.addRequest.mockResolvedValue(false);
    const wrapper = mount(PortalRequestsView);
    await titleInput(wrapper).setValue("Novo site");
    await wrapper.find("form").trigger("submit");

    expect(inputValue(wrapper, "title")).toBe("Novo site");
    expect(wrapper.text()).toContain("Não foi possível enviar a solicitação.");
  });

  it("clears the fields but still shows portal.error when addRequest returns true after a failed reload", async () => {
    mocks.addRequest.mockImplementation(async () => {
      state().error = "Falha ao recarregar a lista.";
      return true;
    });
    const wrapper = mount(PortalRequestsView);
    await titleInput(wrapper).setValue("Novo site");
    await descriptionInput(wrapper).setValue("Detalhes");
    await wrapper.find("form").trigger("submit");

    expect(inputValue(wrapper, "title")).toBe("");
    expect(inputValue(wrapper, "description")).toBe("");
    expect(wrapper.text()).toContain("Falha ao recarregar a lista.");
  });

  it("disables the submit button while the store is saving", () => {
    state().saving = true;

    const wrapper = mount(PortalRequestsView);
    const button = wrapper.find('button[type="submit"]');

    expect(button.attributes("disabled")).toBeDefined();
    expect(button.text()).toContain("Salvando");
  });

  it("renders requests with translated status badges and formatted dates", () => {
    state().data = portalData([
      request({ id: "u1", title: "Trocar fotos", description: "Fotos novas", status: "pending", created_at: "2026-11-10" }),
      request({ id: "u2", title: "Atualizar horários", description: "Seg a Sex", status: "in_progress", created_at: "2026-11-18" }),
      request({ id: "u3", title: "Publicar post", description: "", status: "done", created_at: "2026-10-01" }),
    ]);

    const wrapper = mount(PortalRequestsView);
    const text = wrapper.text();

    expect(text).toContain("Trocar fotos");
    expect(text).toContain("Fotos novas");
    expect(text).toContain("Pendente");
    expect(text).toContain("10/11/2026");
    expect(text).toContain("Atualizar horários");
    expect(text).toContain("Em andamento");
    expect(text).toContain("18/11/2026");
    expect(text).toContain("Publicar post");
    expect(text).toContain("Concluído");
    expect(text).toContain("01/10/2026");
  });

  it("shows the empty state when there are no requests", () => {
    const wrapper = mount(PortalRequestsView);

    expect(wrapper.text()).toContain(
      "Nenhuma solicitação ainda. Peça uma atualização quando precisar.",
    );
    expect(wrapper.find('[name="title"]').exists()).toBe(true);
  });
});

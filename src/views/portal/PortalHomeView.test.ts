import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PortalHomeView from "./PortalHomeView.vue";
import { usePortalStore } from "@/stores/portal";
import type { PortalData } from "@/api/portal";

const fixture: PortalData = {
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
  },
  site: null,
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
  },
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
    },
    {
      id: "r2",
      client_id: "c1",
      author: "Ricardo",
      rating: 4,
      text: "Bom",
      date: "2026-11-12",
      replied: false,
    },
  ],
  requests: [
    {
      id: "u1",
      client_id: "c1",
      title: "Novo serviço",
      description: "Clareamento",
      status: "pending",
      priority: "medium",
      created_at: "2026-11-10",
      origin: "client",
      requested_by: "u-cliente",
    },
    {
      id: "u2",
      client_id: "c1",
      title: "Concluído",
      description: "",
      status: "done",
      priority: "low",
      created_at: "2026-10-01",
      origin: "manager",
      requested_by: null,
    },
  ],
  invoices: [
    {
      id: "i1",
      client_id: "c1",
      month: "Nov/2026",
      amount: 497,
      status: "pending",
      paid_at: null,
      method: null,
    },
  ],
  agency: { agency: "LocalFlow", phone: "(67) 3333-0000", email: "oi@localflow.com" },
};

describe("PortalHomeView", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("shows the loading state while the summary is still null", () => {
    const wrapper = mount(PortalHomeView);

    expect(wrapper.text()).toContain("Carregando");
    expect(wrapper.text()).not.toContain("Sem site cadastrado");
  });

  it("renders rating 4.5, no-site text, completeness, last review and current invoice from the summary", () => {
    const store = usePortalStore();
    store.data = fixture;

    const wrapper = mount(PortalHomeView);
    const text = wrapper.text();

    expect(text).toContain("Clínica Sorriso");
    expect(text).toContain("4,5");
    expect(text).toContain("2 avaliações");
    expect(text).toContain("96%");
    expect(text).toContain("Sem site cadastrado");
    expect(text).toContain("Respondida");
    expect(text).toContain("20/11/2026");
    expect(text).toContain("Nov/2026");
    expect(text).toContain("Pendente");
  });
});

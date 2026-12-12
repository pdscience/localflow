import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PortalGoogleView from "./PortalGoogleView.vue";
import { usePortalStore } from "@/stores/portal";
import type { PortalData } from "@/api/portal";
import { formatGoogleSyncDateTime } from "@/utils/portal";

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
    google_location_id: null,
    google_place_id: null,
    google_reconciled_at: null,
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
    profile_url: null,
    last_synced_at: null,
  },
  planName: "Clínica / Empresa Estruturada",
  reviews: [],
  requests: [],
  invoices: [],
  agency: null,
};

describe("PortalGoogleView freshness", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("shows when Google was last updated when the sync is recent", () => {
    const recent = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const store = usePortalStore();
    const cloned = structuredClone(fixture);
    cloned.google = cloned.google ? { ...cloned.google, last_synced_at: recent } : cloned.google;
    store.data = cloned;

    const wrapper = mount(PortalGoogleView);

    expect(wrapper.text()).toContain("Google atualizado em " + formatGoogleSyncDateTime(recent));
    expect(wrapper.text()).not.toContain("Dados do Google desatualizados");
  });

  it("shows an amber stale badge when last_synced_at is missing or older than 48h", () => {
    const old = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    const store = usePortalStore();
    const cloned = structuredClone(fixture);
    cloned.google = cloned.google ? { ...cloned.google, last_synced_at: old } : cloned.google;
    store.data = cloned;

    const wrapper = mount(PortalGoogleView);

    expect(wrapper.text()).toContain("Dados do Google desatualizados — a agência já está cuidando disso.");
    expect(wrapper.html()).toContain("text-amber");
  });
});


describe("recent Google sync error", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("shows amber stale badge when last sync was recent but latest Google sync failed (no portal fetch error)", () => {
    const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const store = usePortalStore();
    const cloned = structuredClone(fixture);
    cloned.google = cloned.google ? { ...cloned.google, last_synced_at: recent } : cloned.google;
    cloned.recentGoogleSyncError = true;
    store.data = cloned;
    store.error = "";

    const wrapper = mount(PortalGoogleView);

    expect(wrapper.text()).toContain("Dados do Google desatualizados — a agência já está cuidando disso.");
    expect(wrapper.html()).toContain("text-amber");
    expect(wrapper.text()).not.toContain("Google atualizado em");
  });

  it("shows fresh Google atualizado em when latest Google sync succeeded and last_synced_at is recent", () => {
    const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const store = usePortalStore();
    const cloned = structuredClone(fixture);
    cloned.google = cloned.google ? { ...cloned.google, last_synced_at: recent } : cloned.google;
    cloned.recentGoogleSyncError = false;
    store.data = cloned;
    store.error = "";

    const wrapper = mount(PortalGoogleView);

    expect(wrapper.text()).toContain("Google atualizado em");
    expect(wrapper.text()).not.toContain("Dados do Google desatualizados");
  });
});

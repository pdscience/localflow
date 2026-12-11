import { defineStore } from "pinia";
import { computed, ref } from "vue";
import * as api from "@/api/localflow";
import { useAuthStore } from "@/stores/auth";
import type { Client, Plan } from "@/types";
import type { SettingsRow } from "@/types/database";
import type { InvoiceInput } from "@/api/localflow";

const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export const useLocalFlowStore = defineStore("localflow", () => {
  const clientsList = ref<Client[]>([]);
  const plans = ref<Plan[]>([]);
  const settings = ref<SettingsRow | null>(null);
  const selectedId = ref("");
  const activeTab = ref("overview");
  const search = ref("");
  const loading = ref(false);
  const saving = ref(false);
  const error = ref("");

  const selected = computed(() => clientsList.value.find((c) => c.company.id === selectedId.value) ?? null);

  const filtered = computed(() => {
    const q = normalize(search.value.trim());
    if (!q) return clientsList.value;
    return clientsList.value.filter((c) =>
      normalize([c.company.name, c.company.segment, c.company.city, c.company.owner, c.company.email].join(" ")).includes(q),
    );
  });

  const mrr = computed(() => {
    return clientsList.value
      .filter((c) => c.company.status === "active" || c.company.status === "onboarding")
      .reduce((s, c) => s + (c.company.planPriceMonthly ?? 0), 0);
  });

  const selectClient = (id: string) => {
    selectedId.value = id;
    activeTab.value = "overview";
  };

  const setTab = (t: string) => (activeTab.value = t);

  const load = async () => {
    loading.value = true;
    error.value = "";
    try {
      const data = await api.fetchBootstrap();
      plans.value = data.plans;
      settings.value = data.settings;
      clientsList.value = data.clients;
      if (!data.clients.some((c) => c.company.id === selectedId.value)) {
        selectedId.value = data.clients[0]?.company.id ?? "";
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Falha ao carregar os dados.";
    } finally {
      loading.value = false;
    }
  };

  const clear = () => {
    clientsList.value = [];
    plans.value = [];
    settings.value = null;
    selectedId.value = "";
    activeTab.value = "overview";
    error.value = "";
  };

  const run = async (fn: () => Promise<unknown>) => {
    saving.value = true;
    error.value = "";
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Falha ao salvar.";
      return false;
    } finally {
      saving.value = false;
    }
  };

  const addClient = (input: api.ClientInput) => run(() => api.createClientRecord(input, useAuthStore().user?.id ?? ""));
  const editClient = (id: string, patch: api.ClientEdit) => run(() => api.updateClientRecord(id, patch));
  const removeClient = (id: string) => run(() => api.deleteClientRecord(id));

  const setRequestStatus = (clientId: string, reqId: string, status: "pending" | "in_progress" | "done") =>
    run(() => api.saveRequestStatus(clientId, reqId, status));
  const finishRequest = (clientId: string, request: { id: string; title: string }) =>
    run(async () => {
      await api.saveRequestStatus(clientId, request.id, "done");
      await api.createHistoryRecord(clientId, {
        type: "Solicitação concluída",
        description: request.title,
        responsible: "Agência",
        status: "done",
        date: new Date().toISOString().slice(0, 10),
      });
    });
  const addHistory = (
    clientId: string,
    input: { type: string; description: string; responsible: string; status: "done" | "scheduled"; date: string },
  ) => run(() => api.createHistoryRecord(clientId, input));
  const addRequest = (
    clientId: string,
    input: { title: string; description: string; priority: "low" | "medium" | "high" },
  ) => run(() => api.createRequestRecord(clientId, input));
  const removeRequest = (id: string) => run(() => api.deleteRequestRecord(id));

  const toggleAction = (clientId: string, actionId: string) => {
    const action = clientsList.value.find((c) => c.company.id === clientId)?.actions.find((a) => a.id === actionId);
    return run(() => api.setActionDone(actionId, !action?.done));
  };
  const addAction = (clientId: string, input: { title: string; description: string; impact: "high" | "medium" | "low" }) =>
    run(() => api.createActionRecord(clientId, input));
  const removeAction = (id: string) => run(() => api.deleteActionRecord(id));

  const saveInvoice = (input: InvoiceInput) => run(() => api.saveInvoiceRecord(input));
  const removeInvoice = (id: string) => run(() => api.deleteInvoiceRecord(id));

  const toggleReview = (id: string, replied: boolean) => run(() => api.setReviewReplied(id, replied));
  const addReview = (clientId: string, input: { author: string; rating: number; text: string; date: string }) =>
    run(() => api.createReviewRecord(clientId, input));
  const removeReview = (id: string) => run(() => api.deleteReviewRecord(id));

  const saveSettings = (userId: string, input: Omit<SettingsRow, "user_id">) => run(() => api.saveSettings(userId, input));

  return {
    clientsList,
    plans,
    settings,
    selectedId,
    activeTab,
    search,
    loading,
    saving,
    error,
    selected,
    filtered,
    mrr,
    selectClient,
    setTab,
    load,
    clear,
    addClient,
    editClient,
    removeClient,
    setRequestStatus,
    finishRequest,
    addHistory,
    addRequest,
    removeRequest,
    toggleAction,
    addAction,
    removeAction,
    saveInvoice,
    removeInvoice,
    toggleReview,
    addReview,
    removeReview,
    saveSettings,
  };
});

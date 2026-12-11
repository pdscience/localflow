import { defineStore } from "pinia";
import { computed, ref } from "vue";
import * as api from "@/api/portal";
import { useAuthStore } from "@/stores/auth";
import { buildPortalSummary } from "@/utils/portal";
import type { PortalData } from "@/api/portal";
import type { PortalSummary } from "@/utils/portal";

export const usePortalStore = defineStore("portal", () => {
  const data = ref<PortalData | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref("");

  let currentClientId: string | null = null;

  const summary = computed<PortalSummary | null>(() =>
    data.value ? buildPortalSummary(data.value) : null,
  );

  const load = async (clientId: string) => {
    loading.value = true;
    error.value = "";
    try {
      data.value = await api.fetchPortalData(clientId);
      currentClientId = clientId;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Falha ao carregar os dados.";
    } finally {
      loading.value = false;
    }
  };

  const clear = () => {
    data.value = null;
    currentClientId = null;
    loading.value = false;
    saving.value = false;
    error.value = "";
  };

  const run = async (clientId: string, fn: () => Promise<unknown>) => {
    saving.value = true;
    error.value = "";
    try {
      await fn();
      await load(clientId);
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Falha ao salvar.";
      return false;
    } finally {
      saving.value = false;
    }
  };

  const addRequest = async (input: { title: string; description: string }): Promise<boolean> => {
    const title = input.title.trim();
    const description = input.description.trim();
    if (!title) {
      error.value = "Informe o título da solicitação.";
      return false;
    }

    const auth = useAuthStore();
    const clientId = currentClientId ?? data.value?.client.id ?? auth.portalClientId ?? null;
    if (!clientId) {
      error.value = "Nenhum cliente vinculado a este acesso.";
      return false;
    }

    const requestedBy = auth.user?.id ?? null;
    return run(clientId, () =>
      api.createPortalRequest(clientId, requestedBy, { title, description }),
    );
  };

  return {
    data,
    summary,
    loading,
    saving,
    error,
    load,
    addRequest,
    clear,
  };
});

<script setup lang="ts">
import { computed, ref } from "vue";
import { usePortalStore } from "@/stores/portal";
import type { RequestRow } from "@/types/database";

const portal = usePortalStore();

const summary = computed(() => portal.summary);
const requests = computed(() => portal.data?.requests ?? []);

const title = ref("");
const description = ref("");
const localError = ref("");

// A prioridade quem define é o gestor (Dashboard), por isso o cliente
// só informa título/descrição e acompanha o andamento aqui.
const statusLabel: Record<RequestRow["status"], string> = {
  pending: "Pendente",
  in_progress: "Em andamento",
  done: "Concluído",
};

const statusClass: Record<RequestRow["status"], string> = {
  pending: "bg-amber-dim text-amber",
  in_progress: "bg-blue-dim text-blue",
  done: "bg-emerald-dim text-emerald",
};

const formatDate = (value: string): string => {
  const parts = value.slice(0, 10).split("-").map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
};

// store.error cobre os dois caminhos de addRequest: o retorno false (INSERT
// falhou, campos ficam preenchidos) e o true com recarga falhada (INSERT
// ok, mas a lista pode estar desatualizada). Só cai para o erro local
// quando a store não registrou mensagem alguma.
const displayedError = computed(() => localError.value || portal.error);

const submit = async () => {
  localError.value = "";
  if (portal.saving) return;

  const trimmedTitle = title.value.trim();
  const trimmedDescription = description.value.trim();
  if (!trimmedTitle) {
    localError.value = "Informe o título da solicitação.";
    return;
  }

  const ok = await portal.addRequest({
    title: trimmedTitle,
    description: trimmedDescription,
  });

  // Só limpa quando a solicitação foi registrada (addRequest === true);
  // no false os valores digitados ficam para tentar de novo.
  if (ok) {
    title.value = "";
    description.value = "";
    return;
  }

  if (!portal.error) {
    localError.value = "Não foi possível enviar a solicitação.";
  }
};
</script>

<template>
  <div v-if="!summary" class="py-10 text-center text-sm text-text-muted" role="status">
    Carregando seus dados…
  </div>
  <div v-else class="space-y-4">
    <div>
      <h1 class="font-display text-2xl text-text">Solicitações</h1>
      <p class="text-sm text-text-muted mt-1">
        Peça uma atualização e acompanhe o andamento dos seus pedidos.
      </p>
    </div>

    <form
      @submit.prevent="submit"
      class="glass-panel rounded-2xl p-4 space-y-4"
      aria-label="Nova solicitação"
    >
      <h2 class="text-xs uppercase tracking-wider text-text-muted">Nova solicitação</h2>
      <div>
        <label
          for="portal-request-title"
          class="block text-xs uppercase tracking-wider text-text-muted mb-2"
        >
          Título *
        </label>
        <input
          id="portal-request-title"
          name="title"
          v-model="title"
          type="text"
          required
          autocomplete="off"
          placeholder="Ex.: Atualizar fotos do perfil"
          class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 min-h-[44px]"
        />
      </div>
      <div>
        <label
          for="portal-request-description"
          class="block text-xs uppercase tracking-wider text-text-muted mb-2"
        >
          Descrição
        </label>
        <textarea
          id="portal-request-description"
          name="description"
          v-model="description"
          rows="4"
          placeholder="Conte o que você precisa (opcional)"
          class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50"
        />
      </div>
      <p
        v-if="displayedError"
        class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2"
        role="alert"
      >
        {{ displayedError }}
      </p>
      <button
        type="submit"
        :disabled="portal.saving"
        class="inline-flex items-center min-h-[44px] px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 transition-colors disabled:opacity-60"
      >
        {{ portal.saving ? "Salvando..." : "Enviar solicitação" }}
      </button>
    </form>

    <p v-if="requests.length === 0" class="text-sm text-text-muted glass-panel rounded-2xl p-4">
      Nenhuma solicitação ainda. Peça uma atualização quando precisar.
    </p>
    <section v-else class="space-y-3" aria-label="Lista de solicitações">
      <article v-for="request in requests" :key="request.id" class="glass-panel rounded-2xl p-4">
        <div class="flex items-start justify-between gap-3">
          <p class="font-medium text-sm min-w-0">{{ request.title }}</p>
          <span
            class="px-2 py-0.5 rounded-full text-xs whitespace-nowrap shrink-0"
            :class="statusClass[request.status]"
          >
            {{ statusLabel[request.status] }}
          </span>
        </div>
        <p v-if="request.description.trim()" class="text-sm text-text-muted mt-2">
          {{ request.description }}
        </p>
        <p class="text-xs text-text-muted mt-3">{{ formatDate(request.created_at) }}</p>
      </article>
    </section>
  </div>
</template>

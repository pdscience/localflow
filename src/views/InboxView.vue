<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { useLocalFlowStore } from "@/stores/localflow";
import { flattenOpenRequests } from "@/utils/insights";
import type { UpdateRequest } from "@/types";

const store = useLocalFlowStore();

const openRequests = computed(() => flattenOpenRequests(store.clientsList));
const pendingClientCount = computed(
  () =>
    store.clientsList.reduce(
      (total, client) =>
        total + client.updateRequests.filter((r) => r.origin === "client" && r.status === "pending").length,
      0,
    ),
);

const ageLabel = (createdAt: string) => {
  const parsed = new Date(createdAt);
  if (!createdAt || Number.isNaN(parsed.getTime())) return "—";
  const age = Math.floor((Date.now() - parsed.getTime()) / 86400000);
  if (age <= 0) return "hoje";
  if (age === 1) return "há 1 dia";
  return `há ${age} dias`;
};

const originLabel = (origin: UpdateRequest["origin"]) =>
  origin === "client" ? "Cliente" : origin === "system" ? "Sistema" : "Gestor";

const priorityBadge = (priority: UpdateRequest["priority"]) => {
  const map = {
    high: { cls: "bg-rose-dim text-rose", label: "Alta" },
    medium: { cls: "bg-amber-dim text-amber", label: "Média" },
    low: { cls: "bg-surface text-text-muted", label: "Baixa" },
  } as const;
  return map[priority];
};

const statusBadge = (status: UpdateRequest["status"]) => {
  const map = {
    pending: { cls: "bg-amber-dim text-amber", label: "Pendente" },
    in_progress: { cls: "bg-blue-dim text-blue", label: "Em andamento" },
    done: { cls: "bg-emerald-dim text-emerald", label: "Concluído" },
  } as const;
  return map[status];
};
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 space-y-6 animate-fadeIn">
    <div>
      <h1 class="font-display text-2xl text-text">Caixa de entrada</h1>
      <p class="text-sm text-text-muted mt-1">
        Solicitações em aberto de todos os clientes · {{ openRequests.length }} em aberto ·
        {{ pendingClientCount }} pendente(s) do cliente
      </p>
    </div>

    <p v-if="store.loading" class="text-sm text-text-muted">Carregando solicitações...</p>
    <p v-else-if="store.error" class="text-sm text-rose bg-rose-dim rounded-lg px-4 py-3">{{ store.error }}</p>

    <div v-else-if="openRequests.length === 0" class="bg-surface rounded-lg p-6 border border-border text-center text-text-muted text-sm">
      Nenhuma solicitação em aberto.
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="item in openRequests"
        :key="`${item.clientId}-${item.request.id}`"
        class="bg-surface rounded-lg p-4 border border-border flex items-start justify-between gap-3 flex-wrap"
      >
        <div class="flex-1 min-w-0">
          <p class="text-[11px] uppercase tracking-wider text-accent">{{ item.clientName }}</p>
          <p class="font-medium mt-1">{{ item.request.title }}</p>
          <p v-if="item.request.description" class="text-sm text-text-muted mt-1">{{ item.request.description }}</p>
          <p class="text-[11px] text-text-muted mt-2">
            {{ ageLabel(item.request.createdAt) }} · {{ originLabel(item.request.origin) }}
          </p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs px-2 py-1 rounded-full" :class="priorityBadge(item.request.priority).cls">
            Prioridade {{ priorityBadge(item.request.priority).label }}
          </span>
          <span class="text-xs px-2 py-1 rounded-full" :class="statusBadge(item.request.status).cls">
            {{ statusBadge(item.request.status).label }}
          </span>
          <RouterLink
            :to="{ path: '/dashboard', query: { client: item.clientId, tab: 'requests' } }"
            class="text-xs px-3 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:text-accent transition-colors"
          >
            Ver solicitação
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

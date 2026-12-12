<script setup lang="ts">
import { computed } from "vue";
import { usePortalStore } from "@/stores/portal";
import { formatGoogleSyncDateTime } from "@/utils/portal";
import type { InvoiceRow } from "@/types/database";

const portal = usePortalStore();

const summary = computed(() => portal.summary);
const data = computed(() => portal.data);

const invoiceStatusLabel: Record<InvoiceRow["status"], string> = {
  paid: "Paga",
  pending: "Pendente",
  overdue: "Vencida",
};

const formatDate = (value: string): string => {
  const parts = value.slice(0, 10).split("-").map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
};

const money = (value: number): string =>
  "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ratingText = computed(() =>
  (summary.value?.rating ?? 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }),
);

// Frescor do Google: verde quando atualizado nas últimas 48h; âmbar caso contrário.
const freshnessBroken = computed(() => (summary.value?.isStale ?? true) || (summary.value?.recentGoogleSyncError ?? false));
const googleUpdatedAt = computed(() => {
  const value = summary.value?.lastSyncedAt;
  return value ? formatGoogleSyncDateTime(value) : "";
});
</script>

<template>
  <div v-if="!summary" class="py-10 text-center text-sm text-text-muted" role="status">
    Carregando seus dados…
  </div>
  <div v-else class="space-y-4">
    <div>
      <h1 class="font-display text-2xl text-text">Meu negócio</h1>
      <p v-if="data" class="text-sm text-text-muted mt-1">{{ data.client.name }}</p>
    </div>

    <section class="grid grid-cols-2 gap-3" aria-label="Resumo do negócio">
      <div class="glass-panel rounded-2xl p-4">
        <p class="text-xs uppercase tracking-wider text-text-muted">Avaliação média</p>
        <p class="font-display text-3xl text-accent mt-2">★ {{ ratingText }}</p>
        <p class="text-sm text-text-muted mt-1">{{ summary.count }} avaliações</p>
      </div>
      <div class="glass-panel rounded-2xl p-4">
        <p class="text-xs uppercase tracking-wider text-text-muted">Perfil do Google</p>
        <p class="font-display text-3xl text-accent mt-2">{{ summary.googleCompleteness }}%</p>
        <p class="text-sm text-text-muted mt-1">completo</p>
      </div>
      <div class="glass-panel rounded-2xl p-4">
        <p class="text-xs uppercase tracking-wider text-text-muted">Site</p>
        <p v-if="summary.hasSite && data?.site?.url" class="text-sm font-medium mt-2 break-all">
          <a :href="data.site.url" target="_blank" rel="noopener" class="text-accent hover:underline">
            {{ data.site.url }}
          </a>
        </p>
        <p v-else class="text-sm text-text-muted mt-2">Sem site cadastrado</p>
      </div>
      <div class="glass-panel rounded-2xl p-4">
        <p class="text-xs uppercase tracking-wider text-text-muted">Solicitações</p>
        <p class="font-display text-3xl text-accent mt-2">{{ summary.openRequests }}</p>
        <p class="text-sm text-text-muted mt-1">em aberto</p>
      </div>
    </section>

    <section class="glass-panel rounded-2xl p-4" aria-label="Frescor dos dados do Google">
      <p v-if="!freshnessBroken && summary.lastSyncedAt" class="text-sm text-emerald">
        Google atualizado em {{ googleUpdatedAt }}
      </p>
      <p v-else class="text-sm text-amber">
        Dados do Google desatualizados — a agência já está cuidando disso.
      </p>
    </section>

    <section class="glass-panel rounded-2xl p-4" aria-label="Última avaliação">
      <p class="text-xs uppercase tracking-wider text-text-muted">Última avaliação</p>
      <template v-if="summary.lastReviewDate">
        <p class="text-sm mt-2">{{ formatDate(summary.lastReviewDate) }}</p>
        <p class="text-sm mt-1" :class="summary.lastReviewReplied ? 'text-emerald' : 'text-amber'">
          {{ summary.lastReviewReplied ? "Respondida" : "Aguardando resposta" }}
        </p>
      </template>
      <p v-else class="text-sm text-text-muted mt-2">Nenhuma avaliação ainda.</p>
    </section>

    <section class="glass-panel rounded-2xl p-4" aria-label="Fatura atual">
      <p class="text-xs uppercase tracking-wider text-text-muted">Fatura atual</p>
      <template v-if="summary.currentInvoice">
        <p class="text-sm font-medium mt-2">
          {{ summary.currentInvoice.month }} · {{ money(summary.currentInvoice.amount) }}
        </p>
        <p class="text-sm mt-1 text-text-muted">
          Status: {{ invoiceStatusLabel[summary.currentInvoice.status] }}
        </p>
      </template>
      <p v-else class="text-sm text-text-muted mt-2">Nenhuma fatura em aberto.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useLocalFlowStore } from "@/stores/localflow";
import { summarizeClients } from "@/utils/insights";
import StatusBadge from "@/components/StatusBadge.vue";

const store = useLocalFlowStore();
const summary = computed(() => summarizeClients(store.clientsList));
const selected = computed(() => store.selected);

const mrr = computed(() => Object.values(summary.value.revenueByPlan).reduce((a, b) => a + b, 0));
const planName = (id: string) => store.plans.find((p) => p.id === id)?.name ?? id;
const trendIcon = (t: string) => (t === "up" ? "▲" : t === "down" ? "▼" : "•");
const trendColor = (t: string) => (t === "up" ? "text-emerald" : t === "down" ? "text-rose" : "text-text-muted");
const maxRevenue = computed(() => Math.max(...Object.values(summary.value.revenueByPlan), 1));
const revenueRows = computed(() => store.plans.map((p) => ({ id: p.id, name: p.name, value: summary.value.revenueByPlan[p.id] })));

const chartBars = computed(() => {
  const metrics = selected.value?.metrics ?? [];
  const max = Math.max(...metrics.map((m) => Number(m.value.replace(/\D/g, "")) || 0), 1);
  return metrics.map((m) => ({ label: m.label, pct: ((Number(m.value.replace(/\D/g, "")) || 0) / max) * 100, value: m.value }));
});

const onSelect = (event: Event) => store.selectClient((event.target as HTMLSelectElement).value);
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 space-y-6 animate-fadeIn">
    <div>
      <p class="text-xs uppercase tracking-widest text-accent mb-1">Visão consolidada</p>
      <h1 class="font-display text-3xl">Relatórios</h1>
      <p class="text-sm text-text-muted mt-1">Indicadores de presença digital e receita da carteira.</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="glass-panel rounded-xl p-5 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Clientes ativos</p>
        <p class="font-display text-3xl mt-2 text-emerald">{{ summary.active }}</p>
        <p class="text-xs mt-2 text-text-muted">{{ summary.total }} no total</p>
      </div>
      <div class="glass-panel rounded-xl p-5 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">MRR</p>
        <p class="font-display text-3xl mt-2 text-accent">R$ {{ mrr.toLocaleString("pt-BR") }}</p>
        <p class="text-xs mt-2 text-text-muted">receita recorrente</p>
      </div>
      <div class="glass-panel rounded-xl p-5 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Avaliação média</p>
        <p class="font-display text-3xl mt-2 text-blue">{{ summary.averageRating.toFixed(1) }} ★</p>
        <p class="text-xs mt-2 text-text-muted">{{ summary.totalReviews }} avaliações</p>
      </div>
      <div class="glass-panel rounded-xl p-5 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Pendências</p>
        <p class="font-display text-3xl mt-2 text-amber">{{ summary.pendingRequests }}</p>
        <p class="text-xs mt-2 text-text-muted">{{ summary.openActions }} ações em aberto</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="glass-panel rounded-xl p-6">
        <div class="flex items-center justify-between gap-3 flex-wrap mb-4">
          <h2 class="font-display text-xl">Receita por plano</h2>
          <span class="text-xs text-text-muted">MRR</span>
        </div>
        <div class="space-y-3">
          <div v-for="row in revenueRows" :key="row.id">
            <div class="flex justify-between text-xs mb-1">
              <span class="text-text-muted truncate mr-2">{{ row.name }}</span>
              <span class="font-medium whitespace-nowrap">R$ {{ row.value.toLocaleString("pt-BR") }}</span>
            </div>
            <div class="h-2 bg-ink rounded-full overflow-hidden">
              <div class="h-full bg-primary/80 rounded-full" :style="{ width: (row.value / maxRevenue * 100) + '%' }"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="glass-panel rounded-xl p-6">
        <div class="flex items-center justify-between gap-3 flex-wrap mb-4">
          <h2 class="font-display text-xl">Detalhe por cliente</h2>
          <select :value="store.selectedId" @change="onSelect" class="bg-surface border border-border rounded-lg text-sm px-3 py-2 outline-none focus:border-primary/50">
            <option v-for="c in store.clientsList" :key="c.company.id" :value="c.company.id">{{ c.company.name }}</option>
          </select>
        </div>
        <template v-if="selected">
          <div class="flex items-center justify-between gap-3 mb-4">
            <p class="text-sm font-medium">{{ selected.company.name }}</p>
            <StatusBadge :status="selected.company.status" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div v-for="m in selected.metrics" :key="m.label" class="bg-surface rounded-lg p-4 border border-border">
              <p class="text-xs text-text-muted uppercase tracking-wider">{{ m.label }}</p>
              <p class="font-display text-2xl mt-2">{{ m.value }}</p>
              <p class="text-xs mt-2" :class="trendColor(m.trend)">{{ trendIcon(m.trend) }} {{ m.delta }} vs mês anterior</p>
            </div>
          </div>
        </template>
        <p v-else class="text-sm text-text-muted">Selecione um cliente.</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="glass-panel rounded-xl p-6">
        <h2 class="font-display text-xl mb-4">Métricas registradas</h2>
        <div class="flex items-end gap-3 h-40">
          <div v-for="bar in chartBars" :key="bar.label" class="flex-1 flex flex-col items-center gap-2">
            <div class="w-full bg-primary/80 rounded-t-md" :style="{ height: bar.pct + '%' }" :title="bar.value"></div>
            <span class="text-[10px] text-text-muted text-center leading-tight">{{ bar.label }}</span>
          </div>
        </div>
        <p v-if="chartBars.length === 0" class="text-sm text-text-muted mt-4">Nenhuma métrica registrada no banco.</p>
        <p class="text-xs text-text-muted mt-4">Valores do período registrado. Dados de Google Analytics exigem integração separada.</p>
      </div>

      <div class="glass-panel rounded-xl p-6">
        <h2 class="font-display text-xl mb-4">Distribuição de avaliações</h2>
        <template v-if="selected">
          <p class="text-xs text-text-muted mb-4">{{ selected.company.name }} · {{ selected.reviews.count }} avaliações</p>
          <div v-for="(v, i) in selected.reviews.distribution.slice().reverse()" :key="i" class="flex items-center gap-3 text-xs mb-3">
            <span class="w-6 text-right">{{ 5 - i }}★</span>
            <div class="flex-1 h-2 bg-ink rounded-full overflow-hidden">
              <div class="h-full bg-primary" :style="{ width: (selected.reviews.count ? (v / selected.reviews.count) * 100 : 0) + '%' }"></div>
            </div>
            <span class="w-8 text-right text-text-muted">{{ v }}</span>
          </div>
        </template>
        <p v-else class="text-sm text-text-muted">Selecione um cliente.</p>
      </div>
    </div>

    <div class="glass-panel rounded-xl overflow-hidden">
      <div class="p-5 border-b border-border">
        <h2 class="font-display text-xl">Resumo da carteira</h2>
      </div>
      <div class="overflow-x-auto custom-scrollbar">
        <table class="w-full text-sm min-w-[720px]">
          <thead class="bg-ink/60 text-xs text-text-muted uppercase tracking-wider">
            <tr>
              <th class="text-left p-3">Cliente</th>
              <th class="text-left p-3">Plano</th>
              <th class="text-left p-3">Status</th>
              <th class="text-left p-3">Avaliação</th>
              <th class="text-left p-3">Visitas</th>
              <th class="text-left p-3">Cliques Google</th>
              <th class="text-left p-3">Ações pendentes</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in store.clientsList" :key="c.company.id" class="border-t border-border/60 hover:bg-surface-hover transition-colors">
              <td class="p-3">
                <p class="font-medium">{{ c.company.name }}</p>
                <p class="text-xs text-text-muted">{{ c.company.city }}</p>
              </td>
              <td class="p-3 text-text-muted">{{ planName(c.company.plan) }}</td>
              <td class="p-3"><StatusBadge :status="c.company.status" /></td>
              <td class="p-3 text-accent">{{ c.reviews.rating.toFixed(1) }} ★</td>
              <td class="p-3">{{ c.metrics[0]?.value ?? "—" }}</td>
              <td class="p-3">{{ c.metrics[1]?.value ?? "—" }}</td>
              <td class="p-3 text-text-muted">{{ c.actions.filter((a) => !a.done).length }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

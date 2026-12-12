<script setup lang="ts">
import { computed } from "vue";
import { useLocalFlowStore } from "@/stores/localflow";
import { summarizeClients } from "@/utils/insights";

const store = useLocalFlowStore();
const plans = computed(() => store.plans);
const summary = computed(() => summarizeClients(store.clientsList));
const clientCount = (id: string) => store.clientsList.filter((c) => c.company.plan === id).length;
const money = (value: number) => "R$ " + value.toLocaleString("pt-BR");
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 space-y-6 animate-fadeIn">
    <div>
      <p class="text-xs uppercase tracking-widest text-accent mb-1">Modelos de oferta</p>
      <h1 class="font-display text-3xl">Planos</h1>
      <p class="text-sm text-text-muted mt-1">Assinaturas, projetos avulsos e serviços de manutenção para cada perfil de cliente.</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      <div
        v-for="p in plans"
        :key="p.id"
        class="glass-panel rounded-xl p-6 flex flex-col"
        :class="p.highlight ? 'border-primary/50 card-glow' : ''"
      >
        <div class="flex items-start justify-between gap-3">
          <h2 class="font-display text-xl">{{ p.name }}</h2>
          <span v-if="p.highlight" class="text-[10px] px-2 py-0.5 rounded-full bg-primary-dim text-accent whitespace-nowrap">Destaque</span>
        </div>
        <p class="text-sm text-text-muted mt-2 flex-1">{{ p.description }}</p>
        <div class="flex items-end gap-1 mt-5">
          <p class="font-display text-3xl text-accent">{{ p.price }}</p>
          <p class="text-xs text-text-muted mb-1">{{ p.period }}</p>
        </div>
        <div class="h-px bg-border my-4" />
        <ul class="space-y-2">
          <li v-for="feature in p.features" :key="feature" class="flex items-start gap-2 text-sm">
            <span class="text-accent mt-0.5">✓</span>
            <span class="text-text-muted">{{ feature }}</span>
          </li>
        </ul>
        <p class="text-[11px] text-text-muted mt-5 pt-4 border-t border-border">{{ clientCount(p.id) }} cliente(s) neste plano</p>
      </div>
    </div>

    <div class="glass-panel rounded-xl overflow-hidden">
      <div class="p-5 border-b border-border">
        <h2 class="font-display text-xl">Visão comparativa</h2>
        <p class="text-xs text-text-muted mt-1">Receita considera apenas clientes ativos e em onboarding.</p>
      </div>
      <div class="overflow-x-auto custom-scrollbar">
        <table class="w-full text-sm min-w-[640px]">
          <thead class="bg-ink/60 text-xs text-text-muted uppercase tracking-wider">
            <tr>
              <th class="text-left p-3">Plano</th>
              <th class="text-left p-3">Preço</th>
              <th class="text-left p-3">Ciclo</th>
              <th class="text-left p-3">Clientes</th>
              <th class="text-left p-3">Receita mensal</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in plans" :key="p.id" class="border-t border-border/60">
              <td class="p-3 font-medium">{{ p.name }}</td>
              <td class="p-3 text-accent">{{ p.price }}</td>
              <td class="p-3 text-text-muted">{{ p.period }}</td>
              <td class="p-3 text-text-muted">{{ clientCount(p.id) }}</td>
              <td class="p-3 font-medium">{{ money(summary.revenueByPlan[p.id]) }}</td>
            </tr>
          </tbody>
          <tfoot class="border-t border-border bg-ink/40">
            <tr>
              <td class="p-3 font-medium" colspan="4">MRR total</td>
              <td class="p-3 font-display text-lg text-accent">{{ money(Object.values(summary.revenueByPlan).reduce((a, b) => a + b, 0)) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  </div>
</template>

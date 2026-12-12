<script setup lang="ts">
import { computed, ref } from "vue";
import { diagnosticExample } from "@/data/mock";
import { useLocalFlowStore } from "@/stores/localflow";
import { buildDiagnostic } from "@/utils/insights";

const store = useLocalFlowStore();

const name = ref(diagnosticExample.name);
const hasSite = ref(diagnosticExample.hasSite);
const lastReview = ref(diagnosticExample.lastReview);
const reviewCount = ref(diagnosticExample.reviewCount);
const wantsOwnership = ref(false);

const result = computed(() =>
  buildDiagnostic({
    name: name.value,
    hasSite: hasSite.value,
    lastReview: lastReview.value,
    reviewCount: reviewCount.value,
    wantsOwnership: wantsOwnership.value,
  }),
);
const recommendedPlan = computed(() => store.plans.find((p) => p.id === result.value.planId));

const levelColor = computed(() => {
  const map = { Baixa: "text-rose bg-rose-dim", Média: "text-amber bg-amber-dim", Alta: "text-emerald bg-emerald-dim" };
  return map[result.value.level];
});
const scoreColor = computed(() => (result.value.score >= 70 ? "bg-emerald" : result.value.score >= 40 ? "bg-amber" : "bg-rose"));
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 animate-fadeIn">
    <div class="mb-6">
      <p class="text-xs uppercase tracking-widest text-accent mb-1">Oportunidade comercial</p>
      <h1 class="font-display text-3xl">Diagnóstico de Presença Digital</h1>
      <p class="text-sm text-text-muted mt-1">Informe os dados do negócio para descobrir a oportunidade e o plano mais adequado.</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div class="lg:col-span-2 glass-panel rounded-xl p-6 space-y-4">
        <h2 class="font-display text-xl mb-2">Dados do negócio</h2>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Nome do estabelecimento</label>
          <input v-model="name" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 transition-colors" />
        </div>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Possui site profissional?</label>
          <select v-model="hasSite" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 transition-colors">
            <option :value="false">Não possui site</option>
            <option :value="true">Possui site</option>
          </select>
        </div>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Última avaliação recebida</label>
          <input v-model="lastReview" type="text" placeholder="2026-11-20" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 transition-colors" />
          <p class="text-[11px] text-text-muted mt-1">Informe o ano ou a data completa.</p>
        </div>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Quantidade de avaliações</label>
          <input v-model.number="reviewCount" type="number" min="0" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 transition-colors" />
        </div>
        <label class="flex items-center gap-3 bg-surface rounded-lg p-4 border border-border cursor-pointer">
          <input v-model="wantsOwnership" type="checkbox" class="accent-primary w-4 h-4" />
          <span>
            <span class="block text-sm font-medium">Quer ser proprietário do projeto?</span>
            <span class="block text-xs text-text-muted mt-1">Considera planos de site fixo e manutenção.</span>
          </span>
        </label>
      </div>

      <div class="lg:col-span-3 glass-panel rounded-xl p-6 space-y-5">
        <template v-if="result.valid">
        <div class="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p class="text-xs uppercase tracking-widest text-accent mb-1">Resultado</p>
            <h2 class="font-display text-2xl">{{ result.name || "Negócio sem nome" }}</h2>
          </div>
          <span class="text-xs px-3 py-1.5 rounded-full font-medium" :class="levelColor">Presença {{ result.level }}</span>
        </div>

        <div class="bg-surface rounded-lg p-5 border border-border">
          <div class="flex items-center justify-between text-sm mb-2">
            <span class="text-text-muted">Índice de presença digital</span>
            <span class="font-display text-xl">{{ result.score }}/100</span>
          </div>
          <div class="h-2 bg-ink rounded-full overflow-hidden">
            <div class="h-full rounded-full transition-all" :class="scoreColor" :style="{ width: result.score + '%' }"></div>
          </div>
        </div>

        <div class="bg-surface rounded-lg p-5 border border-border">
          <p class="text-xs uppercase tracking-wider text-text-muted mb-3">Oportunidade identificada</p>
          <p class="text-sm leading-relaxed">{{ result.opportunity }}</p>
          <ul class="mt-4 space-y-2">
            <li v-for="action in result.actions" :key="action" class="flex items-start gap-2 text-sm">
              <span class="text-accent mt-0.5">✓</span>
              <span>{{ action }}</span>
            </li>
          </ul>
        </div>

        <div v-if="recommendedPlan" class="bg-primary-dim rounded-lg p-5 border border-primary/30 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p class="text-xs uppercase tracking-wider text-accent mb-1">Plano recomendado</p>
            <p class="font-display text-xl text-text">{{ recommendedPlan.name }}</p>
            <p class="text-xs text-text-muted mt-1">{{ recommendedPlan.description }}</p>
          </div>
          <div class="text-right">
            <p class="font-display text-2xl text-accent">{{ recommendedPlan.price }}</p>
            <p class="text-[11px] text-text-muted">{{ recommendedPlan.period }}</p>
          </div>
        </div>
        </template>
        <div v-else class="bg-rose-dim rounded-lg p-5 text-sm text-rose">{{ result.opportunity }}</div>
      </div>
    </div>
  </div>
</template>

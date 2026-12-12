<script setup lang="ts">
import { computed } from "vue";
import { usePortalStore } from "@/stores/portal";

const portal = usePortalStore();
const summary = computed(() => portal.summary);
const reviews = computed(() => portal.data?.reviews ?? []);

const distributionRows = computed(() => {
  const counts = summary.value?.distribution ?? [0, 0, 0, 0, 0];
  const max = Math.max(...counts, 0);
  return [5, 4, 3, 2, 1].map((star, index) => ({
    star,
    count: counts[index] ?? 0,
    percent: max > 0 ? Math.round(((counts[index] ?? 0) / max) * 100) : 0,
  }));
});

const ratingText = computed(() =>
  (summary.value?.rating ?? 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }),
);

const stars = (rating: number): string => {
  const full = Math.min(5, Math.max(0, Math.round(rating)));
  return "★".repeat(full) + "☆".repeat(5 - full);
};

const formatDate = (value: string): string => {
  const parts = value.slice(0, 10).split("-").map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
};
</script>

<template>
  <div v-if="!summary" class="py-10 text-center text-sm text-text-muted" role="status">
    Carregando seus dados…
  </div>
  <div v-else class="space-y-4">
    <div>
      <h1 class="font-display text-2xl text-text">Avaliações</h1>
      <p class="text-sm text-text-muted mt-1">
        ★ {{ ratingText }} · {{ summary.count }} avaliações
      </p>
    </div>

    <section class="glass-panel rounded-2xl p-4 space-y-2" aria-label="Distribuição de notas">
      <div v-for="row in distributionRows" :key="row.star" class="flex items-center gap-3">
        <span class="w-8 shrink-0 text-sm">{{ row.star }}★</span>
        <div class="flex-1 h-3 rounded-full bg-surface overflow-hidden">
          <div class="h-full bg-primary" :style="{ width: row.percent + '%' }" />
        </div>
        <span class="w-8 shrink-0 text-right text-sm text-text-muted">{{ row.count }}</span>
      </div>
    </section>

    <p v-if="reviews.length === 0" class="text-sm text-text-muted glass-panel rounded-2xl p-4">
      Nenhuma avaliação ainda.
    </p>
    <section v-else class="space-y-3" aria-label="Lista de avaliações">
      <article v-for="review in reviews" :key="review.id" class="glass-panel rounded-2xl p-4">
        <div class="flex items-start justify-between gap-3">
          <p class="font-medium text-sm">{{ review.author }}</p>
          <p class="text-accent text-sm shrink-0">{{ stars(review.rating) }}</p>
        </div>
        <p v-if="review.text.trim()" class="text-sm text-text-muted mt-2">{{ review.text }}</p>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-xs">
          <span class="text-text-muted">{{ formatDate(review.date) }}</span>
          <span
            class="px-2 py-0.5 rounded-full"
            :class="review.replied ? 'bg-emerald-dim text-emerald' : 'bg-amber-dim text-amber'"
          >
            {{ review.replied ? "Respondida" : "Aguardando resposta" }}
          </span>
        </div>
      </article>
    </section>
  </div>
</template>

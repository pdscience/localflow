<script setup lang="ts">
import { computed } from "vue";
import { usePortalStore } from "@/stores/portal";
import { formatGoogleSyncDateTime } from "@/utils/portal";

const portal = usePortalStore();
const summary = computed(() => portal.summary);
const google = computed(() => portal.data?.google ?? null);

// profile_url é o campo da Task 13: renderizar o link só quando ele existir.
const profileUrl = computed(() => {
  const row = portal.data?.google as ({ profile_url?: string | null } & object) | null | undefined;
  const url = row?.profile_url?.trim();
  return url ? url : null;
});

const freshnessBroken = computed(() => (summary.value?.isStale ?? true) || (summary.value?.recentGoogleSyncError ?? false));
const googleUpdatedAt = computed(() => {
  const value = summary.value?.lastSyncedAt;
  return value ? formatGoogleSyncDateTime(value) : "";
});

const rows = computed(() => {
  const g = google.value;
  if (!g) return [];
  return [
    { label: "Nome", value: g.name || "—" },
    { label: "Categoria", value: g.category || "—" },
    { label: "Endereço", value: g.address || "—" },
    { label: "Telefone", value: g.phone || "—" },
    { label: "Horário", value: g.hours || "—" },
    { label: "Fotos", value: String(g.photos) },
    { label: "Posts", value: String(g.posts) },
    { label: "Verificado", value: g.verified ? "Verificado" : "Não verificado" },
  ];
});
</script>

<template>
  <div v-if="!summary" class="py-10 text-center text-sm text-text-muted" role="status">
    Carregando seus dados…
  </div>
  <div v-else class="space-y-4">
    <div>
      <h1 class="font-display text-2xl text-text">Perfil do Google</h1>
      <p class="text-sm text-text-muted mt-1">{{ summary.googleCompleteness }}% completo</p>
    </div>

    <section class="glass-panel rounded-2xl p-4" aria-label="Frescor dos dados do Google">
      <p v-if="!freshnessBroken && summary.lastSyncedAt" class="text-sm text-emerald">
        Google atualizado em {{ googleUpdatedAt }}
      </p>
      <p v-else class="text-sm text-amber">
        Dados do Google desatualizados — a agência já está cuidando disso.
      </p>
    </section>

    <p v-if="!google" class="text-sm text-text-muted glass-panel rounded-2xl p-4">
      Perfil do Google ainda não cadastrado.
    </p>
    <section v-else class="glass-panel rounded-2xl p-4" aria-label="Dados do perfil do Google">
      <dl class="divide-y divide-border">
        <div v-for="row in rows" :key="row.label" class="py-3 flex gap-4">
          <dt class="w-28 shrink-0 text-xs uppercase tracking-wider text-text-muted pt-0.5">
            {{ row.label }}
          </dt>
          <dd class="text-sm min-w-0">{{ row.value }}</dd>
        </div>
      </dl>
      <a
        v-if="profileUrl"
        :href="profileUrl"
        target="_blank"
        rel="noopener"
        class="inline-flex items-center min-h-[44px] mt-2 text-sm text-accent hover:underline"
      >
        Ver perfil no Google
      </a>
    </section>
  </div>
</template>

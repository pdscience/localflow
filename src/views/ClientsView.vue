<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useLocalFlowStore } from "@/stores/localflow";
import { summarizeClients } from "@/utils/insights";
import StatusBadge from "@/components/StatusBadge.vue";
import ClientAccessManager from "@/components/ClientAccessManager.vue";
import ClientForm from "@/components/ClientForm.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import type { ClientInput } from "@/api/localflow";
import type { Client, Company } from "@/types";

const store = useLocalFlowStore();
const statusFilter = ref<Company["status"] | "all">("all");
const filters = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Ativos" },
  { id: "onboarding", label: "Onboarding" },
  { id: "paused", label: "Pausados" },
  { id: "churned", label: "Cancelados" },
];

const summary = computed(() => summarizeClients(store.clientsList));
const detail = computed(() => store.selected);
const creating = ref(false);
const editing = ref<Client | null>(null);
const deleting = ref<Client | null>(null);
const notice = ref("");

const visible = computed(() =>
  store.filtered.filter((c) => statusFilter.value === "all" || c.company.status === statusFilter.value),
);

const planName = (id: string) => store.plans.find((p) => p.id === id)?.name ?? id;
const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

const submitClient = async (payload: { id?: string; data: ClientInput }) => {
  const ok = payload.id ? await store.editClient(payload.id, payload.data) : await store.addClient(payload.data);
  if (!ok) return;
  creating.value = false;
  editing.value = null;
  notice.value = "Cliente salvo com sucesso.";
};

const confirmDelete = async () => {
  if (!deleting.value) return;
  const ok = await store.removeClient(deleting.value.company.id);
  if (!ok) return;
  deleting.value = null;
  notice.value = "Cliente excluído.";
};
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 space-y-6 animate-fadeIn">
    <div class="flex items-end justify-between gap-4 flex-wrap">
      <div>
        <p class="text-xs uppercase tracking-widest text-accent mb-1">Carteira</p>
        <h1 class="font-display text-3xl">Clientes</h1>
        <p class="text-sm text-text-muted mt-1">{{ summary.total }} cadastrados · {{ summary.active }} ativos · {{ summary.onboarding }} em onboarding</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <RouterLink to="/dashboard" class="text-xs px-3 py-2 rounded-lg border border-border hover:border-primary/40 hover:text-accent transition-colors">
          Abrir Dashboard
        </RouterLink>
        <button @click="creating = true" class="text-xs px-3 py-2 rounded-lg bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors">Novo cliente</button>
      </div>
    </div>

    <p v-if="store.loading" class="text-sm text-text-muted">Carregando dados do Supabase...</p>
    <p v-if="store.error" class="text-sm text-rose bg-rose-dim rounded-lg px-4 py-3">{{ store.error }}</p>
    <p v-else-if="notice" class="text-sm text-emerald bg-emerald-dim rounded-lg px-4 py-3">{{ notice }}</p>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="glass-panel rounded-xl p-4 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Avaliação média</p>
        <p class="font-display text-2xl mt-2 text-accent">{{ summary.averageRating.toFixed(1) }} ★</p>
      </div>
      <div class="glass-panel rounded-xl p-4 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Avaliações</p>
        <p class="font-display text-2xl mt-2">{{ summary.totalReviews }}</p>
      </div>
      <div class="glass-panel rounded-xl p-4 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Solicitações abertas</p>
        <p class="font-display text-2xl mt-2 text-amber">{{ summary.pendingRequests }}</p>
      </div>
      <div class="glass-panel rounded-xl p-4 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">Ações pendentes</p>
        <p class="font-display text-2xl mt-2 text-blue">{{ summary.openActions }}</p>
      </div>
    </div>

    <div class="glass-panel rounded-xl overflow-hidden">
      <div class="p-4 border-b border-border flex items-center gap-2 overflow-x-auto custom-scrollbar">
        <button
          v-for="f in filters"
          :key="f.id"
          @click="statusFilter = f.id as Company['status'] | 'all'"
          class="px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors"
          :class="statusFilter === f.id ? 'bg-primary text-ink font-medium' : 'text-text-muted hover:bg-surface hover:text-text'"
        >{{ f.label }}</button>
        <span class="ml-auto text-xs text-text-muted whitespace-nowrap">{{ visible.length }} de {{ store.clientsList.length }}</span>
      </div>

      <div class="overflow-x-auto custom-scrollbar">
        <table class="w-full text-sm min-w-[760px]">
          <thead class="bg-ink/60 text-xs text-text-muted uppercase tracking-wider">
            <tr>
              <th class="text-left p-3">Cliente</th>
              <th class="text-left p-3">Cidade</th>
              <th class="text-left p-3">Plano</th>
              <th class="text-left p-3">Status</th>
              <th class="text-left p-3">Avaliação</th>
              <th class="text-left p-3">Pendências</th>
              <th class="text-left p-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in visible"
              :key="c.company.id"
              @click="store.selectClient(c.company.id)"
              class="border-t border-border/60 cursor-pointer transition-colors hover:bg-surface-hover"
              :class="store.selectedId === c.company.id ? 'bg-surface-hover' : ''"
            >
              <td class="p-3">
                <p class="font-medium">{{ c.company.name }}</p>
                <p class="text-xs text-text-muted">{{ c.company.segment }} · {{ c.company.owner }}</p>
              </td>
              <td class="p-3 text-text-muted">{{ c.company.city }}</td>
              <td class="p-3">
                <span class="text-xs px-2 py-1 rounded-md bg-surface border border-border">{{ planName(c.company.plan) }}</span>
              </td>
              <td class="p-3"><StatusBadge :status="c.company.status" /></td>
              <td class="p-3">
                <span class="text-accent">{{ stars(c.reviews.rating) }}</span>
                <span class="text-xs text-text-muted ml-2">{{ c.reviews.rating.toFixed(1) }} ({{ c.reviews.count }})</span>
              </td>
              <td class="p-3 text-text-muted">{{ c.updateRequests.filter((r) => r.status !== "done").length }} solicitações</td>
              <td class="p-3">
                <div class="flex gap-2">
                  <button @click.stop="editing = c" class="text-xs px-2 py-1 rounded-md border border-border hover:border-gold/40 hover:text-accent">Editar</button>
                  <button @click.stop="deleting = c" class="text-xs px-2 py-1 rounded-md border border-border hover:border-rose/40 hover:text-rose">Excluir</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="visible.length === 0" class="p-8 text-center text-text-muted text-sm">Nenhum cliente corresponde ao filtro.</div>
      </div>
    </div>

    <div v-if="detail" class="glass-panel rounded-xl p-6 animate-fadeIn">
      <div class="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p class="text-xs uppercase tracking-widest text-accent mb-1">Cliente selecionado</p>
          <h2 class="font-display text-2xl">{{ detail.company.name }}</h2>
          <p class="text-sm text-text-muted mt-1">{{ detail.company.phone }} · {{ detail.company.email }}</p>
        </div>
        <RouterLink :to="{ path: '/dashboard', query: { client: detail.company.id, tab: store.activeTab } }" class="text-xs px-3 py-2 rounded-lg bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors">
          Ver detalhes completos
        </RouterLink>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
        <div class="bg-surface rounded-lg p-4 border border-border">
          <p class="text-xs text-text-muted">Site</p>
          <a :href="detail.site.url" target="_blank" class="text-xs text-accent hover:underline break-all mt-1 block">{{ detail.site.domain }}</a>
          <p class="text-[11px] text-text-muted mt-2">SEO {{ detail.site.seoScore }}/100 · uptime {{ detail.site.uptime }}%</p>
        </div>
        <div class="bg-surface rounded-lg p-4 border border-border">
          <p class="text-xs text-text-muted">Perfil Google</p>
          <p class="font-medium mt-1">{{ detail.google.completeness }}% completo</p>
          <p class="text-[11px] text-text-muted mt-2">{{ detail.google.photos }} fotos · {{ detail.google.posts }} posts</p>
        </div>
        <div class="bg-surface rounded-lg p-4 border border-border">
          <p class="text-xs text-text-muted">Avaliações</p>
          <p class="font-medium mt-1 text-accent">{{ detail.reviews.rating.toFixed(1) }} ★ ({{ detail.reviews.count }})</p>
          <p class="text-[11px] text-text-muted mt-2">Última em {{ detail.reviews.lastDate }}</p>
        </div>
        <div class="bg-surface rounded-lg p-4 border border-border">
          <p class="text-xs text-text-muted">Plano</p>
          <p class="font-medium mt-1">{{ planName(detail.company.plan) }}</p>
          <p class="text-[11px] text-text-muted mt-2">Desde {{ detail.company.createdAt }}</p>
        </div>
      </div>
      <section class="mt-6 border-t border-border pt-5" aria-label="Acesso do cliente ao portal">
        <h3 class="font-display text-lg mb-4">Acesso do cliente ao portal</h3>
        <ClientAccessManager
          :key="detail.company.id"
          :client-id="detail.company.id"
          :client-name="detail.company.name"
        />
      </section>
      </div>
    </div>

    <ClientForm
      v-if="creating || editing"
      :key="editing?.company.id ?? 'new'"
      :plans="store.plans"
      :client="editing"
      @close="creating = false; editing = null"
      @submit="submitClient"
    />
    <ConfirmDialog
      v-if="deleting"
      :message="`Excluir ${deleting.company.name} e todos os registros vinculados?`"
      @cancel="deleting = null"
      @confirm="confirmDelete"
    />
</template>

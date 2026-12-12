<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useLocalFlowStore } from "@/stores/localflow";
import { resolveRouteSelection } from "@/utils/deeplink";
import { buildAlerts } from "@/utils/insights";
import { formatGoogleSyncDateTime } from "@/utils/portal";
import { getLastSync, requestGoogleSync, type SyncResult } from "@/api/google";
import StatusBadge from "@/components/StatusBadge.vue";
import type { SyncLogRow } from "@/types/database";
import type { UpdateRequest } from "@/types";

const store = useLocalFlowStore();
const route = useRoute();
const router = useRouter();
const selected = computed(() => store.selected);
const saved = ref("");

// ---------------------------------------------------------------------------
// Aba Google — sincronização com Google Business Profile (Fase 2, leitura).
// Sync manual + reconciliação da primeira sync: prévia (dry-run) sem escrita,
// aplicar só com confirmação explícita do gestor. Erros da função são
// mostrados na tela; nada é duplicado silenciosamente.
// ---------------------------------------------------------------------------
const googleLastSync = ref<SyncLogRow | null>(null);
const googleSyncing = ref(false);
const googleSyncError = ref("");
const googleSyncNotice = ref("");

interface ReconciliationPreviewCounts {
  needed: boolean;
  matched: number;
  unmatchedManual: number;
  unmatchedGoogle: number;
}

const reconciliationPreview = ref<ReconciliationPreviewCounts | null>(null);

const googleLastSyncAt = computed(
  () => googleLastSync.value?.finished_at ?? googleLastSync.value?.started_at ?? null,
);
const googleLastSyncFailed = computed(() => googleLastSync.value?.status === "error");
const firstSyncPending = computed(() => !selected.value?.company.googleReconciledAt);

const refreshGoogleLastSync = async () => {
  const clientId = selected.value?.company.id ?? "";
  if (!clientId) {
    googleLastSync.value = null;
    return;
  }
  try {
    googleLastSync.value = await getLastSync(clientId);
  } catch (e) {
    googleSyncError.value = e instanceof Error ? e.message : "Falha ao carregar a última sincronização.";
  }
};

watch(
  () => selected.value?.company.id,
  () => {
    reconciliationPreview.value = null;
    void refreshGoogleLastSync();
  },
  { immediate: true },
);

const syncErrorsText = (result: SyncResult): string =>
  (result.errors ?? [])
    .map((e) => (e.clientId ? e.clientId + ": " : "") + e.error)
    .join("; ");

const syncGoogleNow = async () => {
  const clientId = selected.value?.company.id ?? "";
  if (!clientId || googleSyncing.value) return;
  googleSyncing.value = true;
  googleSyncError.value = "";
  googleSyncNotice.value = "";
  try {
    const result = await requestGoogleSync({ clientId });
    const perClientErrors = syncErrorsText(result);
    if (perClientErrors) googleSyncError.value = perClientErrors;
    else googleSyncNotice.value = "Sincronização concluída.";
    await store.load();
    await refreshGoogleLastSync();
  } catch (e) {
    googleSyncError.value = e instanceof Error ? e.message : "Falha ao sincronizar com o Google.";
  } finally {
    googleSyncing.value = false;
  }
};

const previewReconciliation = async () => {
  const clientId = selected.value?.company.id ?? "";
  if (!clientId || googleSyncing.value) return;
  googleSyncing.value = true;
  googleSyncError.value = "";
  googleSyncNotice.value = "";
  try {
    const result = await requestGoogleSync({ clientId, dryRun: true });
    const perClientError = (result.errors ?? []).find((e) => !e.clientId || e.clientId === clientId);
    if (perClientError) throw new Error(perClientError.error);

    const plan = (result.plans ?? []).find((p) => p.clientId === clientId);
    const reconciliation = plan?.reconciliation;
    reconciliationPreview.value = reconciliation
      ? {
          needed: reconciliation.needed,
          matched: reconciliation.matches?.length ?? 0,
          unmatchedManual: reconciliation.unmatchedManual?.length ?? 0,
          unmatchedGoogle: reconciliation.unmatchedGoogle?.length ?? 0,
        }
      : { needed: false, matched: 0, unmatchedManual: 0, unmatchedGoogle: 0 };
  } catch (e) {
    googleSyncError.value = e instanceof Error ? e.message : "Falha ao gerar a prévia da reconciliação.";
  } finally {
    googleSyncing.value = false;
  }
};

const applyReconciliation = async () => {
  const clientId = selected.value?.company.id ?? "";
  if (!clientId || googleSyncing.value) return;
  const counts = reconciliationPreview.value;
  const confirmationText =
    "Aplicar reconciliação da primeira sync? " +
    (counts
      ? counts.matched +
        " casada(s), " +
        counts.unmatchedManual +
        " só manual(is) arquivada(s) com backup, " +
        counts.unmatchedGoogle +
        " só no Google inserida(s)."
      : "Dados excedentes serão arquivados com backup antes de remover.") +
    " Nenhuma linha manual sem par será apagada sem backup.";
  if (!window.confirm(confirmationText)) return;

  googleSyncing.value = true;
  googleSyncError.value = "";
  googleSyncNotice.value = "";
  try {
    const result = await requestGoogleSync({ clientId, applyReconciliation: true });
    const perClientErrors = syncErrorsText(result);
    if (perClientErrors) googleSyncError.value = perClientErrors;
    else googleSyncNotice.value = "Reconciliação aplicada.";
    await store.load();
    await refreshGoogleLastSync();
    reconciliationPreview.value = null;
  } catch (e) {
    googleSyncError.value = e instanceof Error ? e.message : "Falha ao aplicar a reconciliação.";
  } finally {
    googleSyncing.value = false;
  }
};

watch(
  [() => route.query, () => store.clientsList],
  ([query]) => {
    const next = resolveRouteSelection(query as Record<string, unknown>, store.clientsList, {
      selectedId: store.selectedId,
      activeTab: store.activeTab,
    });
    if (next.selectedId && next.selectedId !== store.selectedId) store.selectClient(next.selectedId);
    if (next.activeTab !== store.activeTab) store.setTab(next.activeTab);
  },
  { immediate: true, deep: true },
);

watch([() => store.selectedId, () => store.activeTab], ([id, tab]) => {
  if (id && (route.query.client !== id || route.query.tab !== tab)) {
    router.replace({ query: { client: id, tab } });
  }
});

const tabs = [
  { id: "overview", label: "Visão Geral" },
  { id: "site", label: "Site & Domínio" },
  { id: "google", label: "Google" },
  { id: "reviews", label: "Avaliações" },
  { id: "requests", label: "Solicitações" },
  { id: "history", label: "Histórico" },
  { id: "invoices", label: "Mensalidades" },
  { id: "reports", label: "Relatórios" },
  { id: "actions", label: "Próximas Ações" },
];

const reqBadge = (s: UpdateRequest["status"]) => {
  const map = { pending: "bg-amber-dim text-amber", in_progress: "bg-blue-dim text-blue", done: "bg-emerald-dim text-emerald" };
  const label = { pending: "Pendente", in_progress: "Em andamento", done: "Concluído" };
  return { cls: map[s], label: label[s] };
};

const trendIcon = (t: string) => (t === "up" ? "▲" : t === "down" ? "▼" : "•");
const trendColor = (t: string) => (t === "up" ? "text-emerald" : t === "down" ? "text-rose" : "text-text-muted");
const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
const planName = (id: string) => store.plans.find((p) => p.id === id)?.name ?? id;
const parseAmount = (value: string) => Number(value.replace(/[^\d,]/g, "").replace(",", "."));
const today = () => new Date().toISOString().slice(0, 10);

const alerts = computed(() =>
  buildAlerts(store.clientsList, { prefs: store.settings }).sort((a, b) => (a.severity === "high" ? 0 : 1) - (b.severity === "high" ? 0 : 1)),
);

const recentClients = computed(() => {
  const limit = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return store.clientsList.filter((c) => new Date(c.company.createdAt).getTime() >= limit).length;
});

const kpis = computed(() => [
  { label: "Clientes ativos", value: store.clientsList.filter((c) => c.company.status === "active").length, delta: `${recentClients.value} novos em 30 dias`, color: "text-emerald" },
  { label: "MRR", value: "R$ " + store.mrr.toLocaleString("pt-BR"), delta: "receita recorrente", color: "text-accent" },
  { label: "Média de avaliações", value: (() => { const rated = store.clientsList.filter((c) => c.reviews.count > 0); return (rated.reduce((s, c) => s + c.reviews.rating, 0) / (rated.length || 1)).toFixed(1); })(), delta: "Google", color: "text-blue" },
  { label: "Pendências", value: store.clientsList.reduce((s, c) => s + c.updateRequests.filter((r) => r.status !== "done").length, 0), delta: "solicitações abertas", color: "text-amber" },
]);

const editingPresence = ref(false);
const siteDraft = reactive({ url: "", domain: "", domainExpiry: "", ssl: false, uptime: 0, lastDeploy: "", pages: 0, seoScore: 0 });
const googleDraft = reactive({ name: "", category: "", address: "", phone: "", hours: "", photos: 0, posts: 0, completeness: 0, verified: false });

watch(
  selected,
  (client) => {
    editingPresence.value = false;
    if (!client) return;
    Object.assign(siteDraft, {
      url: client.site.url,
      domain: client.site.domain,
      domainExpiry: client.site.domainExpiry,
      ssl: client.site.ssl,
      uptime: client.site.uptime,
      lastDeploy: client.site.lastDeploy,
      pages: client.site.pages,
      seoScore: client.site.seoScore,
    });
    Object.assign(googleDraft, { ...client.google });
  },
  { immediate: true },
);

const savePresence = async () => {
  if (!selected.value) return;
  const ok = await store.editClient(selected.value.company.id, {
    site: {
      url: siteDraft.url,
      domain: siteDraft.domain,
      domain_expiry: siteDraft.domainExpiry,
      ssl: siteDraft.ssl,
      uptime: siteDraft.uptime,
      last_deploy: siteDraft.lastDeploy,
      pages: siteDraft.pages,
      seo_score: siteDraft.seoScore,
    },
    google: { ...googleDraft },
  });
  if (!ok) return;
  editingPresence.value = false;
  saved.value = "Dados atualizados.";
};

const newRequest = reactive({ title: "", description: "", priority: "medium" as "low" | "medium" | "high" });
const addRequest = async () => {
  if (!selected.value || !newRequest.title.trim()) return;
  const ok = await store.addRequest(selected.value.company.id, { ...newRequest, title: newRequest.title.trim() });
  if (!ok) return;
  newRequest.title = "";
  newRequest.description = "";
};

const changeRequestStatus = async (request: UpdateRequest, status: UpdateRequest["status"]) => {
  if (!selected.value) return;
  if (status === "done") await store.finishRequest(selected.value.company.id, { id: request.id, title: request.title });
  else await store.setRequestStatus(selected.value.company.id, request.id, status);
};

const newAction = reactive({ title: "", description: "", impact: "medium" as "high" | "medium" | "low" });
const addAction = async () => {
  if (!selected.value || !newAction.title.trim()) return;
  const ok = await store.addAction(selected.value.company.id, { ...newAction, title: newAction.title.trim() });
  if (!ok) return;
  newAction.title = "";
  newAction.description = "";
};

const newReview = reactive({ author: "", rating: 5, text: "", date: today() });
const addReview = async () => {
  if (!selected.value || !newReview.author.trim()) return;
  const ok = await store.addReview(selected.value.company.id, { ...newReview, author: newReview.author.trim() });
  if (!ok) return;
  newReview.author = "";
  newReview.text = "";
};

const newHistory = reactive({ type: "", description: "", responsible: "", status: "done" as "done" | "scheduled", date: today() });
const addHistory = async () => {
  if (!selected.value || !newHistory.type.trim()) return;
  const ok = await store.addHistory(selected.value.company.id, { ...newHistory, type: newHistory.type.trim() });
  if (!ok) return;
  newHistory.type = "";
  newHistory.description = "";
  newHistory.responsible = "";
};

const newInvoice = reactive({ month: "", amount: 0, status: "pending" as "paid" | "pending" | "overdue" });
const addInvoice = async () => {
  if (!selected.value || !newInvoice.month.trim()) return;
  const ok = await store.saveInvoice({
    client_id: selected.value.company.id,
    month: newInvoice.month.trim(),
    amount: newInvoice.amount,
    status: newInvoice.status,
    paid_at: newInvoice.status === "paid" ? today() : null,
    method: null,
  });
  if (!ok) return;
  newInvoice.month = "";
  newInvoice.amount = 0;
};

const updateInvoiceStatus = async (invoice: { id: string; month: string; amount: string; paidAt?: string; method?: string }, status: "paid" | "pending" | "overdue") => {
  if (!selected.value) return;
  await store.saveInvoice({
    id: invoice.id,
    client_id: selected.value.company.id,
    month: invoice.month,
    amount: parseAmount(invoice.amount),
    status,
    paid_at: status === "paid" ? today() : null,
    method: invoice.method ?? null,
  });
};
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 space-y-6 animate-fadeIn">
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div v-for="k in kpis" :key="k.label" class="glass-panel rounded-xl p-5 card-glow">
        <p class="text-xs text-text-muted uppercase tracking-wider">{{ k.label }}</p>
        <p class="font-display text-3xl mt-2 text-text">{{ k.value }}</p>
        <p class="text-xs mt-2" :class="k.color">{{ k.delta }}</p>
      </div>
    </div>

    <div v-if="alerts.length" class="glass-panel rounded-xl p-5 space-y-3">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <h2 class="font-display text-xl">Atenção necessária</h2>
        <span class="text-xs text-text-muted">{{ alerts.length }} pendência(s)</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        <button
          v-for="alert in alerts.slice(0, 6)"
          :key="alert.id"
          @click="store.selectClient(alert.clientId)"
          class="text-left bg-surface rounded-lg p-3 border border-border hover:border-primary/40 transition-colors"
        >
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium">{{ alert.label }}</p>
            <span class="text-[10px] px-2 py-0.5 rounded-full" :class="alert.severity === 'high' ? 'bg-rose-dim text-rose' : 'bg-amber-dim text-amber'">{{ alert.severity === 'high' ? 'alta' : 'média' }}</span>
          </div>
          <p class="text-xs text-text-muted mt-1">{{ alert.clientName }} · {{ alert.detail }}</p>
        </button>
      </div>
    </div>

    <p v-if="store.loading" class="text-sm text-text-muted">Carregando dados do Supabase...</p>
    <p v-if="store.error" class="text-sm text-rose bg-rose-dim rounded-lg px-4 py-3">{{ store.error }}</p>
    <p v-else-if="saved" class="text-sm text-emerald bg-emerald-dim rounded-lg px-4 py-3">{{ saved }}</p>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div class="xl:col-span-1 glass-panel rounded-xl overflow-hidden flex flex-col max-h-[calc(100vh-260px)]">
        <div class="p-4 border-b border-border flex items-center justify-between">
          <h2 class="font-display text-lg">Clientes</h2>
          <span class="text-xs text-text-muted">{{ store.filtered.length }} de {{ store.clientsList.length }}</span>
        </div>
        <div class="overflow-y-auto custom-scrollbar flex-1">
          <button
            v-for="c in store.filtered"
            :key="c.company.id"
            @click="store.selectClient(c.company.id)"
            class="w-full text-left p-4 border-b border-border/60 hover:bg-surface-hover transition-colors"
            :class="store.selectedId === c.company.id ? 'bg-surface-hover border-l-2 border-l-primary' : ''"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="font-medium text-sm truncate">{{ c.company.name }}</p>
                <p class="text-xs text-text-muted truncate">{{ c.company.segment }} · {{ c.company.city }}</p>
              </div>
              <StatusBadge :status="c.company.status" />
            </div>
            <div class="flex items-center gap-3 mt-2 text-xs text-text-muted">
              <span class="text-accent">{{ stars(c.reviews.rating) }}</span>
              <span>{{ c.reviews.rating.toFixed(1) }} ({{ c.reviews.count }})</span>
            </div>
          </button>
          <div v-if="store.filtered.length === 0" class="p-6 text-center text-text-muted text-sm">Nenhum cliente encontrado.</div>
        </div>
      </div>

      <div class="xl:col-span-2 glass-panel rounded-xl overflow-hidden flex flex-col max-h-[calc(100vh-260px)]">
        <div v-if="selected" class="flex flex-col h-full">
          <div class="p-5 border-b border-border">
            <div class="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 class="font-display text-2xl">{{ selected.company.name }}</h2>
                <p class="text-sm text-text-muted mt-1">{{ selected.company.segment }} · {{ selected.company.city }} · {{ selected.company.owner }}</p>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <StatusBadge :status="selected.company.status" />
                <span class="text-xs px-3 py-1 rounded-full bg-primary-dim text-accent">{{ planName(selected.company.plan) }}</span>
              </div>
            </div>
            <div class="flex gap-1 mt-4 overflow-x-auto custom-scrollbar">
              <button
                v-for="t in tabs"
                :key="t.id"
                @click="store.setTab(t.id)"
                class="px-3 py-2 text-xs rounded-md whitespace-nowrap transition-colors"
                :class="store.activeTab === t.id ? 'bg-primary text-ink font-medium' : 'text-text-muted hover:bg-surface hover:text-text'"
              >{{ t.label }}</button>
            </div>
          </div>

          <div class="flex-1 overflow-y-auto custom-scrollbar p-5">
            <div v-if="store.activeTab === 'overview'" class="space-y-5 animate-fadeIn">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="bg-surface rounded-lg p-4 border border-border">
                  <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Cadastro da Empresa</h3>
                  <dl class="space-y-2 text-sm">
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Razão / Nome</dt><dd class="text-right">{{ selected.company.name }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Segmento</dt><dd class="text-right">{{ selected.company.segment }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Cidade</dt><dd class="text-right">{{ selected.company.city }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Responsável</dt><dd class="text-right">{{ selected.company.owner }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Telefone</dt><dd class="text-right">{{ selected.company.phone }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">E-mail</dt><dd class="text-right truncate">{{ selected.company.email }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Cliente desde</dt><dd class="text-right">{{ selected.company.createdAt }}</dd></div>
                  </dl>
                  <p v-if="selected.company.notes" class="text-xs text-text-muted mt-3 italic">{{ selected.company.notes }}</p>
                </div>
                <div class="bg-surface rounded-lg p-4 border border-border">
                  <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Resumo de Presença</h3>
                  <div class="space-y-3">
                    <div>
                      <div class="flex justify-between text-xs mb-1"><span>Perfil Google</span><span>{{ selected.google.completeness }}%</span></div>
                      <div class="h-2 bg-ink rounded-full overflow-hidden"><div class="h-full bg-primary" :style="{ width: selected.google.completeness + '%' }"></div></div>
                    </div>
                    <div>
                      <div class="flex justify-between text-xs mb-1"><span>SEO do site</span><span>{{ selected.site.seoScore }}%</span></div>
                      <div class="h-2 bg-ink rounded-full overflow-hidden"><div class="h-full bg-blue" :style="{ width: selected.site.seoScore + '%' }"></div></div>
                    </div>
                    <div class="flex items-center justify-between text-sm pt-2">
                      <span class="text-text-muted">Avaliação média</span>
                      <span class="text-accent font-medium">{{ selected.reviews.rating.toFixed(1) }} ★ ({{ selected.reviews.count }})</span>
                    </div>
                    <div class="flex items-center justify-between text-sm">
                      <span class="text-text-muted">Uptime do site</span>
                      <span :class="selected.site.uptime >= 99 ? 'text-emerald' : 'text-amber'">{{ selected.site.uptime }}%</span>
                    </div>
                    <div class="flex items-center justify-between text-sm">
                      <span class="text-text-muted">Última avaliação</span>
                      <span>{{ selected.reviews.lastDate || "—" }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-4 border border-border">
                <div class="flex items-center justify-between mb-3">
                  <h3 class="text-xs uppercase tracking-wider text-text-muted">Próximas Ações ({{ selected.actions.filter((a) => !a.done).length }} pendentes)</h3>
                  <button @click="store.setTab('actions')" class="text-xs text-accent hover:underline">Ver todas</button>
                </div>
                <ul class="space-y-2">
                  <li v-for="a in selected.actions.filter((a) => !a.done).slice(0, 3)" :key="a.id" class="flex items-start gap-3 text-sm">
                    <span class="mt-0.5 w-4 h-4 rounded border border-border flex-shrink-0"></span>
                    <div class="flex-1">
                      <p class="font-medium">{{ a.title }}</p>
                      <p class="text-xs text-text-muted">{{ a.description }}</p>
                    </div>
                    <span class="text-[10px] px-2 py-0.5 rounded-full" :class="a.impact === 'high' ? 'bg-rose-dim text-rose' : a.impact === 'medium' ? 'bg-amber-dim text-amber' : 'bg-surface text-text-muted'">{{ a.impact }}</span>
                  </li>
                  <li v-if="selected.actions.every((a) => a.done)" class="text-sm text-text-muted">Nenhuma ação pendente.</li>
                </ul>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'site'" class="space-y-4 animate-fadeIn">
              <div class="bg-surface rounded-lg p-5 border border-border">
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <p class="text-xs text-text-muted uppercase tracking-wider">URL</p>
                    <a v-if="selected.site.url" :href="selected.site.url" target="_blank" class="text-accent hover:underline break-all">{{ selected.site.url }}</a>
                    <span v-else class="text-text-muted">Sem site cadastrado</span>
                  </div>
                  <span class="text-xs px-3 py-1 rounded-full" :class="selected.site.ssl ? 'bg-emerald-dim text-emerald' : 'bg-amber-dim text-amber'">
                    {{ selected.site.ssl ? "SSL Ativo" : "SSL não configurado" }}
                  </span>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
                  <div><p class="text-xs text-text-muted">Domínio</p><p class="text-sm font-medium mt-1">{{ selected.site.domain || "—" }}</p></div>
                  <div><p class="text-xs text-text-muted">Expira em</p><p class="text-sm font-medium mt-1">{{ selected.site.domainExpiry || "—" }}</p></div>
                  <div><p class="text-xs text-text-muted">Uptime</p><p class="text-sm font-medium mt-1" :class="selected.site.uptime >= 99 ? 'text-emerald' : 'text-amber'">{{ selected.site.uptime }}%</p></div>
                  <div><p class="text-xs text-text-muted">Páginas</p><p class="text-sm font-medium mt-1">{{ selected.site.pages }}</p></div>
                  <div><p class="text-xs text-text-muted">Último deploy</p><p class="text-sm font-medium mt-1">{{ selected.site.lastDeploy || "—" }}</p></div>
                  <div><p class="text-xs text-text-muted">Score SEO</p><p class="text-sm font-medium mt-1">{{ selected.site.seoScore }}/100</p></div>
                  <div><p class="text-xs text-text-muted">SSL</p><p class="text-sm font-medium mt-1">{{ selected.site.ssl ? "Válido" : "Inválido" }}</p></div>
                  <div><p class="text-xs text-text-muted">Status</p><p class="text-sm font-medium mt-1" :class="selected.site.uptime >= 99 ? 'text-emerald' : 'text-amber'">{{ selected.site.uptime >= 99 ? "Online" : "Instável" }}</p></div>
                </div>
                <button v-if="!editingPresence" @click="editingPresence = true" class="mt-5 text-xs px-3 py-2 rounded-lg border border-border hover:border-gold/40 hover:text-accent">Editar site e Google</button>
              </div>

              <div v-if="editingPresence" class="bg-surface rounded-lg p-5 border border-border space-y-4">
                <h3 class="font-display text-lg">Editar presença</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label class="text-xs text-text-muted">URL<input v-model="siteDraft.url" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Domínio<input v-model="siteDraft.domain" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Expira em<input v-model="siteDraft.domainExpiry" type="date" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Último deploy<input v-model="siteDraft.lastDeploy" type="date" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Uptime<input v-model.number="siteDraft.uptime" type="number" step="0.1" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Páginas<input v-model.number="siteDraft.pages" type="number" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">SEO<input v-model.number="siteDraft.seoScore" type="number" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted flex items-end gap-2 pb-2"><input v-model="siteDraft.ssl" type="checkbox" class="accent-primary w-4 h-4" /> SSL ativo</label>
                  <label class="text-xs text-text-muted">Categoria Google<input v-model="googleDraft.category" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Endereço<input v-model="googleDraft.address" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Telefone Google<input v-model="googleDraft.phone" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Horário<input v-model="googleDraft.hours" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted">Completude<input v-model.number="googleDraft.completeness" type="number" class="mt-1 w-full bg-ink border border-border rounded-md px-3 py-2 text-sm text-text" /></label>
                  <label class="text-xs text-text-muted flex items-end gap-2 pb-2"><input v-model="googleDraft.verified" type="checkbox" class="accent-primary w-4 h-4" /> Perfil verificado</label>
                </div>
                <div class="flex gap-2">
                  <button @click="savePresence" :disabled="store.saving" class="px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium disabled:opacity-60">Salvar</button>
                  <button @click="editingPresence = false" class="px-4 py-2 rounded-lg border border-border text-sm">Cancelar</button>
                </div>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'google'" class="space-y-4 animate-fadeIn">
              <div class="bg-surface rounded-lg p-5 border border-border" aria-label="Sincronização Google">
                <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
                  <div>
                    <h3 class="font-display text-lg">Sincronização com o Google</h3>
                    <p class="text-xs text-text-muted mt-1">Perfil, avaliações e métricas disponíveis (somente leitura).</p>
                  </div>
                  <span
                    v-if="googleLastSyncAt && !googleLastSyncFailed"
                    class="text-xs px-3 py-1 rounded-full bg-emerald-dim text-emerald"
                  >
                    Google atualizado em {{ formatGoogleSyncDateTime(googleLastSyncAt) }}
                  </span>
                  <span
                    v-else-if="googleLastSyncAt"
                    class="text-xs px-3 py-1 rounded-full bg-rose-dim text-rose"
                  >
                    Última tentativa em {{ formatGoogleSyncDateTime(googleLastSyncAt) }}
                  </span>
                  <span v-else class="text-xs px-3 py-1 rounded-full bg-amber-dim text-amber">Google sem sincronização</span>
                </div>

                <p v-if="googleLastSyncFailed" class="text-xs text-rose mt-1 mb-3">
                  Última sync com erro{{ googleLastSync?.error ? ': ' + googleLastSync.error : '.' }}
                </p>

                <p v-if="googleSyncError" class="text-sm text-rose bg-rose-dim rounded-lg px-4 py-3 mb-3">{{ googleSyncError }}</p>
                <p v-else-if="googleSyncNotice" class="text-sm text-emerald bg-emerald-dim rounded-lg px-4 py-3 mb-3">{{ googleSyncNotice }}</p>

                <div class="flex items-center gap-3 flex-wrap">
                  <button
                    @click="syncGoogleNow"
                    :disabled="googleSyncing"
                    class="px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 disabled:opacity-60"
                  >Sincronizar agora</button>
                  <button
                    v-if="firstSyncPending || reconciliationPreview"
                    @click="previewReconciliation"
                    :disabled="googleSyncing"
                    aria-label="Ver prévia"
                    class="px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:border-gold/50 hover:text-accent disabled:opacity-60"
                  >Ver prévia da reconciliação</button>
                </div>

                <div v-if="reconciliationPreview" class="mt-4 rounded-lg border border-border p-4" aria-label="Prévia da reconciliação">
                  <template v-if="reconciliationPreview.needed">
                    <h4 class="text-sm font-medium mb-3">Reconciliação da primeira sync — prévia (nada foi gravado)</h4>
                    <dl class="grid grid-cols-3 gap-3 text-sm mb-4">
                      <div class="bg-ink rounded-lg p-3 text-center">
                        <dt class="text-xs text-text-muted uppercase tracking-wider">Casadas</dt>
                        <dd class="font-display text-2xl mt-1 text-emerald">{{ reconciliationPreview.matched }}</dd>
                      </div>
                      <div class="bg-ink rounded-lg p-3 text-center">
                        <dt class="text-xs text-text-muted uppercase tracking-wider">Só manuais</dt>
                        <dd class="font-display text-2xl mt-1 text-amber">{{ reconciliationPreview.unmatchedManual }}</dd>
                      </div>
                      <div class="bg-ink rounded-lg p-3 text-center">
                        <dt class="text-xs text-text-muted uppercase tracking-wider">Só no Google</dt>
                        <dd class="font-display text-2xl mt-1 text-blue">{{ reconciliationPreview.unmatchedGoogle }}</dd>
                      </div>
                    </dl>
                    <p class="text-xs text-text-muted mb-4">
                      Linhas manuais sem par serão arquivadas em backup antes de remover; só então as linhas do Google são inseridas. Nada é duplicado.
                    </p>
                    <button
                      @click="applyReconciliation"
                      :disabled="googleSyncing"
                      class="px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 disabled:opacity-60"
                    >Aplicar reconciliação</button>
                  </template>
                  <p v-else class="text-sm text-text-muted">Reconciliação da primeira sync já concluída.</p>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-5 border border-border">
                <div class="flex items-center justify-between flex-wrap gap-2 mb-4">
                  <h3 class="font-display text-lg">{{ selected.google.name || "Sem perfil" }}</h3>
                  <span class="text-xs px-3 py-1 rounded-full" :class="selected.google.verified ? 'bg-emerald-dim text-emerald' : 'bg-amber-dim text-amber'">{{ selected.google.verified ? "Verificado" : "Não verificado" }}</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <dl class="space-y-2 text-sm">
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Categoria</dt><dd>{{ selected.google.category || "—" }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Endereço</dt><dd class="text-right">{{ selected.google.address || "—" }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Telefone</dt><dd>{{ selected.google.phone || "—" }}</dd></div>
                    <div class="flex justify-between gap-2"><dt class="text-text-muted">Horário</dt><dd class="text-right">{{ selected.google.hours || "—" }}</dd></div>
                  </dl>
                  <div class="space-y-3">
                    <div class="flex justify-between text-sm"><span class="text-text-muted">Fotos</span><span class="font-medium">{{ selected.google.photos }}</span></div>
                    <div class="flex justify-between text-sm"><span class="text-text-muted">Posts</span><span class="font-medium">{{ selected.google.posts }}</span></div>
                    <div>
                      <div class="flex justify-between text-xs mb-1"><span>Completude do perfil</span><span>{{ selected.google.completeness }}%</span></div>
                      <div class="h-2 bg-ink rounded-full overflow-hidden"><div class="h-full bg-primary" :style="{ width: selected.google.completeness + '%' }"></div></div>
                    </div>
                  </div>
                </div>
                <button @click="store.setTab('site')" class="mt-4 text-xs text-accent hover:underline">Editar dados do perfil</button>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'reviews'" class="space-y-4 animate-fadeIn">
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="bg-surface rounded-lg p-5 border border-border text-center">
                  <p class="font-display text-5xl text-accent">{{ selected.reviews.rating.toFixed(1) }}</p>
                  <p class="text-accent mt-1">{{ stars(selected.reviews.rating) }}</p>
                  <p class="text-xs text-text-muted mt-2">{{ selected.reviews.count }} avaliações</p>
                </div>
                <div class="md:col-span-2 bg-surface rounded-lg p-5 border border-border">
                  <p class="text-xs text-text-muted uppercase tracking-wider mb-3">Distribuição</p>
                  <div v-for="(v, i) in selected.reviews.distribution.slice().reverse()" :key="i" class="flex items-center gap-3 text-xs mb-2">
                    <span class="w-6 text-right">{{ 5 - i }}★</span>
                    <div class="flex-1 h-2 bg-ink rounded-full overflow-hidden"><div class="h-full bg-gold" :style="{ width: (selected.reviews.count ? v / selected.reviews.count * 100 : 0) + '%' }"></div></div>
                    <span class="w-8 text-right text-text-muted">{{ v }}</span>
                  </div>
                  <p class="text-xs mt-3" :class="trendColor(selected.reviews.trend)">Tendência: {{ trendIcon(selected.reviews.trend) }} {{ selected.reviews.trend === 'up' ? 'subindo' : selected.reviews.trend === 'down' ? 'caindo' : 'estável' }} · Última em {{ selected.reviews.lastDate || '—' }}</p>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-5 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Últimas avaliações recebidas</h3>
                <div class="space-y-3">
                  <div v-for="r in selected.latestReviews" :key="r.id" class="border-b border-border/60 pb-3 last:border-0 last:pb-0">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <p class="font-medium text-sm">{{ r.author }}</p>
                      <div class="flex items-center gap-2">
                        <span class="text-accent text-xs">{{ stars(r.rating) }}</span>
                        <button @click="store.toggleReview(r.id, !r.replied)" class="text-[10px] px-2 py-0.5 rounded-full" :class="r.replied ? 'bg-emerald-dim text-emerald' : 'bg-amber-dim text-amber'">{{ r.replied ? "Respondida" : "Sem resposta" }}</button>
                        <button @click="store.removeReview(r.id)" class="text-[10px] px-2 py-0.5 rounded-full text-rose hover:bg-rose-dim">Excluir</button>
                      </div>
                    </div>
                    <p class="text-sm text-text-muted mt-1">{{ r.text }}</p>
                    <p class="text-[11px] text-text-muted mt-1">{{ r.date }}</p>
                  </div>
                  <p v-if="selected.latestReviews.length === 0" class="text-sm text-text-muted">Nenhuma avaliação registrada.</p>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-5 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Registrar avaliação</h3>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input v-model="newReview.author" placeholder="Autor" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model.number="newReview.rating" type="number" min="1" max="5" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newReview.date" type="date" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newReview.text" placeholder="Comentário" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                </div>
                <button @click="addReview" class="mt-3 px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium">Adicionar</button>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'requests'" class="space-y-4 animate-fadeIn">
              <div v-if="selected.updateRequests.length === 0" class="bg-surface rounded-lg p-6 border border-border text-center text-text-muted text-sm">Nenhuma solicitação de atualização.</div>
              <div v-for="r in selected.updateRequests" :key="r.id" class="bg-surface rounded-lg p-4 border border-border">
                <div class="flex items-start justify-between gap-3 flex-wrap">
                  <div class="flex-1 min-w-0">
                    <p class="font-medium">{{ r.title }}</p>
                    <p class="text-sm text-text-muted mt-1">{{ r.description }}</p>
                    <p class="text-[11px] text-text-muted mt-2">{{ r.createdAt }} · prioridade {{ r.priority }}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs px-2 py-1 rounded-full" :class="reqBadge(r.status).cls">{{ reqBadge(r.status).label }}</span>
                    <select :value="r.status" @change="changeRequestStatus(r, ($event.target as HTMLSelectElement).value as UpdateRequest['status'])" class="bg-ink border border-border rounded-md text-xs px-2 py-1">
                      <option value="pending">Pendente</option>
                      <option value="in_progress">Em andamento</option>
                      <option value="done">Concluído</option>
                    </select>
                    <button @click="store.removeRequest(r.id)" class="text-xs px-2 py-1 rounded-md text-rose hover:bg-rose-dim">Excluir</button>
                  </div>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-4 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Nova solicitação</h3>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input v-model="newRequest.title" placeholder="Título" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newRequest.description" placeholder="Descrição" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <select v-model="newRequest.priority" class="bg-ink border border-border rounded-md px-3 py-2 text-sm">
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                  </select>
                </div>
                <button @click="addRequest" class="mt-3 px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium">Adicionar</button>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'history'" class="space-y-4 animate-fadeIn">
              <div class="relative pl-6">
                <div class="absolute left-2 top-0 bottom-0 w-px bg-border"></div>
                <div v-for="h in selected.history" :key="h.id" class="relative mb-5">
                  <span class="absolute -left-[18px] top-1 w-3 h-3 rounded-full border-2 border-ink" :class="h.status === 'done' ? 'bg-emerald' : 'bg-amber'"></span>
                  <div class="bg-surface rounded-lg p-4 border border-border">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <p class="font-medium text-sm">{{ h.type }}</p>
                      <span class="text-[11px] text-text-muted">{{ h.date }}</span>
                    </div>
                    <p class="text-sm text-text-muted mt-1">{{ h.description }}</p>
                    <p class="text-[11px] text-text-muted mt-2">Responsável: {{ h.responsible }} · {{ h.status === 'done' ? 'Concluído' : 'Agendado' }}</p>
                  </div>
                </div>
              </div>
              <div class="bg-surface rounded-lg p-4 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Novo registro no histórico</h3>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input v-model="newHistory.type" placeholder="Tipo" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newHistory.description" placeholder="Descrição" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newHistory.responsible" placeholder="Responsável" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <select v-model="newHistory.status" class="bg-ink border border-border rounded-md px-3 py-2 text-sm">
                    <option value="done">Concluído</option>
                    <option value="scheduled">Agendado</option>
                  </select>
                  <input v-model="newHistory.date" type="date" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                </div>
                <button @click="addHistory" class="mt-3 px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium">Adicionar</button>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'invoices'" class="space-y-4 animate-fadeIn">
              <div class="bg-surface rounded-lg border border-border overflow-hidden">
                <table class="w-full text-sm">
                  <thead class="bg-ink/60 text-xs text-text-muted uppercase tracking-wider">
                    <tr>
                      <th class="text-left p-3">Mês</th>
                      <th class="text-left p-3">Valor</th>
                      <th class="text-left p-3">Status</th>
                      <th class="text-left p-3">Pagamento</th>
                      <th class="text-left p-3">Método</th>
                      <th class="text-left p-3">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="inv in selected.invoices" :key="inv.id" class="border-t border-border/60">
                      <td class="p-3">{{ inv.month }}</td>
                      <td class="p-3 font-medium">{{ inv.amount }}</td>
                      <td class="p-3">
                        <select :value="inv.status" @change="updateInvoiceStatus(inv, ($event.target as HTMLSelectElement).value as 'paid' | 'pending' | 'overdue')" class="bg-ink border border-border rounded-md text-xs px-2 py-1">
                          <option value="paid">Pago</option>
                          <option value="pending">Pendente</option>
                          <option value="overdue">Atrasado</option>
                        </select>
                      </td>
                      <td class="p-3 text-text-muted">{{ inv.paidAt ?? "—" }}</td>
                      <td class="p-3 text-text-muted">{{ inv.method ?? "—" }}</td>
                      <td class="p-3"><button @click="store.removeInvoice(inv.id)" class="text-xs text-rose hover:underline">Excluir</button></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="bg-surface rounded-lg p-4 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Nova mensalidade</h3>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input v-model="newInvoice.month" placeholder="Mês" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model.number="newInvoice.amount" type="number" step="0.01" placeholder="Valor" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <select v-model="newInvoice.status" class="bg-ink border border-border rounded-md px-3 py-2 text-sm">
                    <option value="pending">Pendente</option>
                    <option value="paid">Pago</option>
                    <option value="overdue">Atrasado</option>
                  </select>
                </div>
                <button @click="addInvoice" class="mt-3 px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium">Adicionar</button>
              </div>
            </div>

            <div v-else-if="store.activeTab === 'reports'" class="space-y-4 animate-fadeIn">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div v-for="m in selected.metrics" :key="m.label" class="bg-surface rounded-lg p-4 border border-border">
                  <p class="text-xs text-text-muted uppercase tracking-wider">{{ m.label }}</p>
                  <p class="font-display text-2xl mt-2">{{ m.value }}</p>
                  <p class="text-xs mt-2" :class="trendColor(m.trend)">{{ trendIcon(m.trend) }} {{ m.delta }} vs mês anterior</p>
                </div>
              </div>
              <p v-if="selected.metrics.length === 0" class="text-sm text-text-muted">Nenhuma métrica registrada para este cliente.</p>
            </div>

            <div v-else-if="store.activeTab === 'actions'" class="space-y-3 animate-fadeIn">
              <div v-for="a in selected.actions" :key="a.id" class="bg-surface rounded-lg p-4 border border-border flex items-start gap-3">
                <input type="checkbox" :checked="a.done" @change="store.toggleAction(selected.company.id, a.id)" class="mt-1 accent-primary w-4 h-4" />
                <div class="flex-1">
                  <p class="font-medium text-sm" :class="a.done ? 'line-through text-text-muted' : ''">{{ a.title }}</p>
                  <p class="text-xs text-text-muted mt-1">{{ a.description }}</p>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded-full" :class="a.impact === 'high' ? 'bg-rose-dim text-rose' : a.impact === 'medium' ? 'bg-amber-dim text-amber' : 'bg-surface text-text-muted'">{{ a.impact }}</span>
                <button @click="store.removeAction(a.id)" class="text-xs text-rose hover:underline">Excluir</button>
              </div>
              <div class="bg-surface rounded-lg p-4 border border-border">
                <h3 class="text-xs uppercase tracking-wider text-text-muted mb-3">Nova ação</h3>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input v-model="newAction.title" placeholder="Título" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <input v-model="newAction.description" placeholder="Descrição" class="bg-ink border border-border rounded-md px-3 py-2 text-sm" />
                  <select v-model="newAction.impact" class="bg-ink border border-border rounded-md px-3 py-2 text-sm">
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                  </select>
                </div>
                <button @click="addAction" class="mt-3 px-4 py-2 rounded-lg bg-gradient-btn text-ink text-sm font-medium">Adicionar</button>
              </div>
            </div>
          </div>
        </div>
        <div v-else class="flex items-center justify-center h-full text-text-muted text-sm">Selecione um cliente.</div>
      </div>
    </div>
  </div>
</template>

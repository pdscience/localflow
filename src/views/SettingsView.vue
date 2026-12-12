<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useLocalFlowStore } from "@/stores/localflow";
import { useAuthStore } from "@/stores/auth";
import {
  disconnectGoogle,
  getGoogleConnection,
  getLastSync,
  startGoogleConnect,
} from "@/api/google";
import type { GoogleConnectionRow, SyncLogRow } from "@/types/database";
import { formatGoogleSyncDateTime } from "@/utils/portal";

const store = useLocalFlowStore();
const auth = useAuthStore();
const notice = ref("");

const form = reactive({
  agency: "",
  email: "",
  phone: "",
  city: "",
  currency: "BRL",
  timezone: "America/Campo_Grande",
  date_format: "DD/MM/AAAA",
  notify_requests: true,
  notify_reviews: true,
  notify_domains: true,
  notify_invoices: false,
});

watch(
  () => store.settings,
  (settings) => {
    if (settings) Object.assign(form, settings);
  },
  { immediate: true },
);

const save = async () => {
  if (!auth.user) return;
  await store.saveSettings(auth.user.id, { ...form });
  notice.value = store.error ? "" : "Preferências salvas no Supabase.";
};

const toggles = [
  { key: "notify_requests" as const, label: "Novas solicitações de clientes", hint: "Avisar quando um cliente pedir uma atualização." },
  { key: "notify_reviews" as const, label: "Avaliações sem resposta", hint: "Lembrar de responder avaliações recentes." },
  { key: "notify_domains" as const, label: "Domínios próximos do vencimento", hint: "Antecipar a renovação de domínios." },
  { key: "notify_invoices" as const, label: "Faturas em atraso", hint: "Acompanhar mensalidades pendentes." },
];

// ---------------------------------------------------------------------------
// Integração real Google Business Profile (Fase 2, somente leitura).
// Estado vem de google_connections + sync_logs; nenhum token trafega no front.
// ---------------------------------------------------------------------------
const googleConnection = ref<GoogleConnectionRow | null>(null);
const googleLastSync = ref<SyncLogRow | null>(null);
const googleLoading = ref(false);
const googleBusy = ref(false);
const googleError = ref("");
const googleNotice = ref("");

const googleConnected = computed(() => googleConnection.value?.status === "connected");

const googleStateLabel = computed(() => {
  const conn = googleConnection.value;
  if (conn?.status === "connected") {
    return conn.google_email ? "Conectado como " + conn.google_email : "Conectado";
  }
  if (conn?.status === "expired") return "Expirado";
  if (conn?.status === "error") return "Erro na conexão";
  return "Não conectado";
});

const googleTone = computed(() => {
  if (googleConnection.value?.status === "connected") return "text-emerald";
  if (googleConnection.value?.status === "expired" || googleConnection.value?.status === "error") return "text-rose";
  return "text-amber";
});

const googleLastSyncAt = computed(() => googleLastSync.value?.finished_at ?? googleLastSync.value?.started_at ?? null);
const googleLastSyncLabel = computed(() => {
  const at = googleLastSyncAt.value;
  if (!at) return "Nenhuma sincronização registrada.";
  return formatGoogleSyncDateTime(at) || "Nenhuma sincronização registrada.";
});
const googleLastSyncFailed = computed(() => googleLastSync.value?.status === "error");

const loadGoogleIntegration = async () => {
  googleLoading.value = true;
  googleError.value = "";
  try {
    const [connection, lastSync] = await Promise.all([getGoogleConnection(), getLastSync()]);
    googleConnection.value = connection;
    googleLastSync.value = lastSync;
  } catch (e) {
    googleError.value = e instanceof Error ? e.message : "Falha ao carregar a integração Google.";
  } finally {
    googleLoading.value = false;
  }
};

const connectGoogle = async () => {
  if (
    !window.confirm(
      "Conectar a conta Google da agência? Você será levado ao consentimento do Google; nenhum dado é alterado no perfil.",
    )
  )
    return;
  googleBusy.value = true;
  googleError.value = "";
  googleNotice.value = "";
  try {
    const returnTo = window.location.origin + "/settings";
    await startGoogleConnect(returnTo);
  } catch (e) {
    googleError.value = e instanceof Error ? e.message : "Não foi possível iniciar a conexão com o Google.";
  } finally {
    googleBusy.value = false;
  }
};

const disconnectGoogleIntegration = async () => {
  if (
    !window.confirm(
      "Desconectar o Google Business Profile? Os tokens de acesso serão removidos; dados já sincronizados permanecem.",
    )
  )
    return;
  googleBusy.value = true;
  googleError.value = "";
  googleNotice.value = "";
  try {
    await disconnectGoogle();
    await loadGoogleIntegration();
    googleNotice.value = "Google desconectado.";
  } catch (e) {
    googleError.value = e instanceof Error ? e.message : "Não foi possível desconectar o Google.";
  } finally {
    googleBusy.value = false;
  }
};

onMounted(async () => {
  await loadGoogleIntegration();
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") {
      googleNotice.value = "Google conectado.";
      await loadGoogleIntegration();
    } else if (params.get("google") === "error") {
      googleError.value = "Não foi possível conectar ao Google.";
    }
  } catch {
    // query inválida: sem efeito
  }
});
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 animate-fadeIn">
    <div class="mb-6">
      <p class="text-xs uppercase tracking-widest text-accent mb-1">Preferências do painel</p>
      <h1 class="font-display text-3xl">Configurações</h1>
      <p class="text-sm text-text-muted mt-1">Dados da agência, preferências de exibição e avisos.</p>
    </div>

    <p v-if="store.error" class="mb-4 text-sm text-rose bg-rose-dim rounded-lg px-4 py-3">{{ store.error }}</p>
    <p v-else-if="notice" class="mb-4 text-sm text-emerald bg-emerald-dim rounded-lg px-4 py-3">{{ notice }}</p>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="glass-panel rounded-xl p-6 space-y-4">
        <h2 class="font-display text-xl mb-2">Dados da agência</h2>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Nome</label>
          <input v-model="form.agency" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </div>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">E-mail de contato</label>
          <input v-model="form.email" type="email" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Telefone</label>
            <input v-model="form.phone" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Cidade</label>
            <input v-model="form.city" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
          </div>
        </div>
      </div>

      <div class="glass-panel rounded-xl p-6 space-y-4">
        <h2 class="font-display text-xl mb-2">Preferências</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Moeda</label>
            <select v-model="form.currency" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50">
              <option value="BRL">BRL · Real</option>
              <option value="USD">USD · Dólar</option>
            </select>
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Fuso horário</label>
            <select v-model="form.timezone" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50">
              <option value="America/Campo_Grande">Campo Grande</option>
              <option value="America/Sao_Paulo">São Paulo</option>
            </select>
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Data</label>
            <select v-model="form.date_format" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50">
              <option value="DD/MM/AAAA">DD/MM/AAAA</option>
              <option value="AAAA-MM-DD">AAAA-MM-DD</option>
            </select>
          </div>
        </div>

        <div class="h-px bg-border my-2" />
        <h2 class="font-display text-xl">Notificações</h2>
        <label v-for="t in toggles" :key="t.key" class="flex items-center justify-between gap-4 bg-surface rounded-lg p-4 border border-border cursor-pointer">
          <span>
            <span class="block text-sm font-medium">{{ t.label }}</span>
            <span class="block text-xs text-text-muted mt-1">{{ t.hint }}</span>
          </span>
          <input v-model="form[t.key]" type="checkbox" class="accent-primary w-4 h-4 flex-shrink-0" />
        </label>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      <div class="glass-panel rounded-xl p-6">
        <h2 class="font-display text-xl mb-4">Integrações</h2>
        <div class="flex items-center justify-between gap-3 py-3 border-b border-border/60">
          <span class="text-sm">Supabase</span>
          <span class="text-xs text-emerald">Conectado</span>
        </div>
        <div class="py-3">
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <span class="text-sm">Google Business Profile</span>
            <span class="text-xs" :class="googleTone">{{ googleStateLabel }}</span>
          </div>
          <p class="text-xs text-text-muted mt-2">
            Última sync: {{ googleLastSyncLabel }}
            <span v-if="googleLastSync?.status" class="ml-1" :class="googleLastSyncFailed ? 'text-rose' : 'text-text-muted'">
              ({{ googleLastSyncFailed ? "erro" : "ok" }})
            </span>
          </p>
          <p v-if="googleLastSyncFailed && googleLastSync?.error" class="text-xs text-rose mt-1">
            {{ googleLastSync.error }}
          </p>
          <p v-if="googleError" class="text-xs text-rose mt-2 bg-rose-dim rounded-lg px-3 py-2">{{ googleError }}</p>
          <p v-else-if="googleNotice" class="text-xs text-emerald mt-2 bg-emerald-dim rounded-lg px-3 py-2">{{ googleNotice }}</p>
          <div class="flex items-center gap-3 flex-wrap mt-3">
            <button
              v-if="googleConnected"
              @click="disconnectGoogleIntegration"
              :disabled="googleBusy"
              class="px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:border-rose/50 hover:text-rose disabled:opacity-60"
            >Desconectar</button>
            <button
              v-else
              @click="connectGoogle"
              :disabled="googleBusy || googleLoading"
              class="px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 disabled:opacity-60"
            >Conectar Google</button>
          </div>
        </div>
      </div>

      <div class="glass-panel rounded-xl p-6 flex flex-col justify-between gap-4">
        <div>
          <h2 class="font-display text-xl mb-2">Salvar alterações</h2>
          <p class="text-sm text-text-muted">As preferências ficam gravadas na conta do gestor.</p>
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <button @click="save" :disabled="store.saving" class="px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 disabled:opacity-60">Salvar preferências</button>
        </div>
      </div>
    </div>
  </div>
</template>

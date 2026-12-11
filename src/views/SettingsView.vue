<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { useLocalFlowStore } from "@/stores/localflow";
import { useAuthStore } from "@/stores/auth";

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

const integrations = [
  { name: "Supabase", status: "Conectado", tone: "text-emerald" },
  { name: "Google Business Profile", status: "Não conectado", tone: "text-amber" },
];
</script>

<template>
  <div class="h-full overflow-y-auto custom-scrollbar p-6 animate-fadeIn">
    <div class="mb-6">
      <p class="text-xs uppercase tracking-widest text-gold mb-1">Preferências do painel</p>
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
          <input v-model="form.agency" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
        </div>
        <div>
          <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">E-mail de contato</label>
          <input v-model="form.email" type="email" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Telefone</label>
            <input v-model="form.phone" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Cidade</label>
            <input v-model="form.city" type="text" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
          </div>
        </div>
      </div>

      <div class="glass-panel rounded-xl p-6 space-y-4">
        <h2 class="font-display text-xl mb-2">Preferências</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Moeda</label>
            <select v-model="form.currency" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50">
              <option value="BRL">BRL · Real</option>
              <option value="USD">USD · Dólar</option>
            </select>
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Fuso horário</label>
            <select v-model="form.timezone" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50">
              <option value="America/Campo_Grande">Campo Grande</option>
              <option value="America/Sao_Paulo">São Paulo</option>
            </select>
          </div>
          <div>
            <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Data</label>
            <select v-model="form.date_format" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50">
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
          <input v-model="form[t.key]" type="checkbox" class="accent-gold w-4 h-4 flex-shrink-0" />
        </label>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      <div class="glass-panel rounded-xl p-6">
        <h2 class="font-display text-xl mb-4">Integrações</h2>
        <div v-for="i in integrations" :key="i.name" class="flex items-center justify-between gap-3 py-3 border-b border-border/60 last:border-0">
          <span class="text-sm">{{ i.name }}</span>
          <span class="text-xs" :class="i.tone">{{ i.status }}</span>
        </div>
      </div>

      <div class="glass-panel rounded-xl p-6 flex flex-col justify-between gap-4">
        <div>
          <h2 class="font-display text-xl mb-2">Salvar alterações</h2>
          <p class="text-sm text-text-muted">As preferências ficam gravadas na conta do gestor.</p>
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <button @click="save" :disabled="store.saving" class="px-4 py-2.5 rounded-lg bg-gold text-ink text-sm font-medium hover:bg-gold-soft disabled:opacity-60">Salvar preferências</button>
        </div>
      </div>
    </div>
  </div>
</template>

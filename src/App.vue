<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useLocalFlowStore } from "@/stores/localflow";
import { useAuthStore } from "@/stores/auth";
import { buildAlerts } from "@/utils/insights";

const store = useLocalFlowStore();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
if (auth.loading) auth.init();

// The manager shell (sidebar/header/manager store) exists only for a manager
// on a manager route. Client and public-with-session routes render a bare
// <router-view/> (the portal gets its own layout in Task 6).
const showManagerShell = computed(
  () => auth.role === "manager" && route.matched.some((m) => m.meta.role === "manager"),
);

watch(
  () => [auth.user, auth.role] as const,
  ([user, role]) => {
    if (user && role === "manager") {
      store.load();
      return;
    }
    store.clear();
    if (!user && route.name !== "login") router.push("/login");
  },
  { immediate: true },
);

const alertsOpen = ref(false);
const alerts = computed(() => buildAlerts(store.clientsList, { prefs: store.settings }));

const pendingClientRequests = computed(
  () =>
    store.clientsList.reduce(
      (total, client) =>
        total + client.updateRequests.filter((r) => r.origin === "client" && r.status === "pending").length,
      0,
    ),
);

const openAlert = (alert: { clientId: string; tab: string }) => {
  store.selectClient(alert.clientId);
  alertsOpen.value = false;
  router.push({ path: "/dashboard", query: { client: alert.clientId, tab: alert.tab } });
};

const logout = async () => {
  await auth.signOut();
  router.push("/login");
};
const nav = [
  { name: "dashboard", label: "Dashboard", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 001 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { name: "clients", label: "Clientes", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" },
  { name: "inbox", label: "Solicitações", icon: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" },
  { name: "diagnostic", label: "Diagnóstico", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
  { name: "plans", label: "Planos", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
  { name: "reports", label: "Relatórios", icon: "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
  { name: "settings", label: "Configurações", icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z" },
];
</script>

<template>
  <div v-if="showManagerShell" class="min-h-screen bg-ink flex text-text">
    <!-- Sidebar -->
    <aside v-if="route.name !== 'login'" class="hidden lg:flex w-64 flex-col border-r border-border bg-ink-soft/80 backdrop-blur sticky top-0 h-screen">
      <div class="p-6 flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center shadow-lg shadow-gold/20">
          <svg class="w-5 h-5 text-ink" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        </div>
        <div>
          <p class="font-display text-lg text-text leading-none">LocalFlow</p>
          <p class="text-[10px] text-text-muted tracking-widest uppercase mt-1">Presença Digital</p>
        </div>
      </div>
      <div class="mx-6 h-px bg-gradient-to-r from-gold/40 to-transparent" />
      <nav class="flex-1 p-3 space-y-1 mt-2 overflow-y-auto">
        <RouterLink
          v-for="n in nav"
          :key="n.name"
          :to="{ name: n.name }"
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all"
          :class="route.name === n.name ? 'bg-gold-dim text-gold font-medium' : 'text-text-muted hover:bg-surface hover:text-text'"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" :d="n.icon"/></svg>
          {{ n.label }}
          <span v-if="n.name === 'inbox' && pendingClientRequests > 0" class="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-rose-dim text-rose font-bold">{{ pendingClientRequests }}</span>
        </RouterLink>
      </nav>
      <div class="p-4 border-t border-border">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-full bg-gradient-to-br from-emerald to-blue flex items-center justify-center text-xs font-bold text-ink">{{ (auth.user?.email ?? "AG").slice(0, 2).toUpperCase() }}</div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium truncate">{{ store.settings?.agency ?? "Gestor" }}</p>
            <p class="text-[11px] text-text-muted truncate">{{ auth.user?.email ?? "—" }}</p>
          </div>
          <button @click="logout" title="Sair" class="p-2 rounded-lg text-text-muted hover:bg-surface hover:text-text transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
          </button>
        </div>
      </div>
    </aside>

    <!-- Main -->
    <main class="flex-1 min-w-0 flex flex-col">
      <header class="sticky top-0 z-20 border-b border-border bg-ink/80 backdrop-blur px-6 py-4 flex items-center gap-4">
        <div class="lg:hidden w-10 h-10 rounded-xl bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center">
          <svg class="w-5 h-5 text-ink" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        </div>
        <div class="flex-1">
          <h1 class="font-display text-2xl text-text">LocalFlow</h1>
          <p class="text-xs text-text-muted">Painel de presença digital local</p>
        </div>
        <div v-if="route.name === 'dashboard' || route.name === 'clients'" class="hidden md:flex items-center gap-2 bg-surface border border-border rounded-lg px-3 py-2 w-72">
          <svg class="w-4 h-4 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          <input v-model="store.search" placeholder="Buscar cliente, segmento, responsável..." class="bg-transparent outline-none text-sm flex-1 placeholder:text-text-muted" />
        </div>
        <div v-if="route.name !== 'login'" class="relative">
          <button @click="alertsOpen = !alertsOpen" class="relative p-2 rounded-lg hover:bg-surface transition-colors" title="Notificações">
            <svg class="w-5 h-5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
            <span v-if="alerts.length" class="absolute top-1.5 right-1.5 w-2 h-2 bg-rose rounded-full"></span>
          </button>
          <div v-if="alertsOpen" class="absolute right-0 top-12 z-30 w-80 max-h-96 overflow-y-auto custom-scrollbar glass-panel rounded-xl p-3 space-y-2 shadow-2xl">
            <p class="text-xs uppercase tracking-wider text-text-muted px-1">Pendências críticas ({{ alerts.length }})</p>
            <button v-for="alert in alerts" :key="alert.id" @click="openAlert(alert)" class="w-full text-left bg-surface rounded-lg p-3 border border-border hover:border-gold/40 transition-colors">
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-medium">{{ alert.label }}</p>
                <span class="text-[10px] px-2 py-0.5 rounded-full" :class="alert.severity === 'high' ? 'bg-rose-dim text-rose' : 'bg-amber-dim text-amber'">{{ alert.severity === 'high' ? 'alta' : 'média' }}</span>
              </div>
              <p class="text-xs text-text-muted mt-1">{{ alert.clientName }} · {{ alert.detail }}</p>
            </button>
            <p v-if="alerts.length === 0" class="text-sm text-text-muted px-1 py-2">Nenhuma pendência detectada.</p>
          </div>
        </div>
      </header>

      <nav v-if="route.name !== 'login'" class="lg:hidden flex gap-1 overflow-x-auto custom-scrollbar border-b border-border bg-ink-soft/80 px-4 py-2">
        <RouterLink
          v-for="n in nav"
          :key="n.name"
          :to="{ name: n.name }"
          class="px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors"
          :class="route.name === n.name ? 'bg-gold-dim text-gold font-medium' : 'text-text-muted hover:bg-surface hover:text-text'"
        >{{ n.label }}<span v-if="n.name === 'inbox' && pendingClientRequests > 0" class="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-rose-dim text-rose font-bold">{{ pendingClientRequests }}</span></RouterLink>
      </nav>

      <div class="flex-1 overflow-hidden">
        <router-view />
      </div>
    </main>
  </div>
  <router-view v-else />
</template>

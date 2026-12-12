<script setup lang="ts">
import { computed, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { usePortalStore } from "@/stores/portal";

const auth = useAuthStore();
const portal = usePortalStore();
const route = useRoute();
const router = useRouter();

// O shell do cliente carrega só os dados da própria empresa (nunca o bootstrap
// do gestor) e reage se o vínculo chegar depois da montagem (resolução de papel).
watch(
  () => auth.portalClientId,
  (clientId) => {
    if (clientId && !portal.data && !portal.loading) void portal.load(clientId);
  },
  { immediate: true },
);

const agencyName = computed(() => portal.data?.agency?.agency || "LocalFlow");
const companyName = computed(() => portal.data?.client.name || "Portal do cliente");
const forcedChange = computed(() => auth.mustChangePassword);

const nav = [
  {
    name: "portal-home",
    label: "Início",
    icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 001 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
  },
  { name: "portal-google", label: "Google", icon: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" },
  {
    name: "portal-reviews",
    label: "Avaliações",
    icon: "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.05 10.1c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z",
  },
  {
    name: "portal-requests",
    label: "Pedidos",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4",
  },
  {
    name: "portal-invoices",
    label: "Financeiro",
    icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  },
];

const logout = async () => {
  portal.clear();
  await auth.signOut();
  router.push("/login");
};
</script>

<template>
  <div class="min-h-screen bg-ink text-text flex flex-col">
    <header class="sticky top-0 z-20 border-b border-border bg-ink/90 backdrop-blur">
      <div class="mx-auto w-full max-w-5xl px-4 py-3 flex items-center gap-3 min-h-[56px]">
        <div class="flex-1 min-w-0">
          <p class="font-display text-lg leading-tight truncate">{{ companyName }}</p>
          <p class="text-[11px] text-text-muted truncate">{{ agencyName }}</p>
        </div>
        <RouterLink
          v-if="!forcedChange"
          :to="{ name: 'portal-change-password' }"
          class="min-h-[44px] inline-flex items-center px-3 text-sm text-text-muted hover:text-text rounded-lg"
        >
          Trocar senha
        </RouterLink>
        <button
          type="button"
          @click="logout"
          class="min-h-[44px] inline-flex items-center px-3 text-sm text-text-muted hover:text-text rounded-lg"
        >
          Sair
        </button>
      </div>
      <nav v-if="!forcedChange" class="hidden md:block border-t border-border" aria-label="Portal">
        <div class="mx-auto w-full max-w-5xl px-4 flex gap-1">
          <RouterLink
            v-for="item in nav"
            :key="item.name"
            :to="{ name: item.name }"
            class="min-h-[44px] inline-flex items-center px-3 text-sm rounded-lg transition-colors"
            :class="
              route.name === item.name ? 'text-accent font-medium' : 'text-text-muted hover:text-text'
            "
          >
            {{ item.label }}
          </RouterLink>
        </div>
      </nav>
    </header>

    <main
      class="flex-1 w-full mx-auto max-w-5xl px-4 py-6"
      :class="{ 'pb-24 md:pb-6': !forcedChange }"
    >
      <p
        v-if="portal.error && !portal.data"
        class="mb-4 text-sm text-rose bg-rose-dim rounded-lg px-3 py-2"
        role="alert"
      >
        {{ portal.error }}
      </p>
      <router-view />
    </main>

    <nav
      v-if="!forcedChange"
      class="md:hidden fixed bottom-0 inset-x-0 z-20 border-t border-border bg-ink-soft/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      aria-label="Portal"
    >
      <div class="grid grid-cols-5">
        <RouterLink
          v-for="item in nav"
          :key="item.name"
          :to="{ name: item.name }"
          class="min-h-[56px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] leading-tight"
          :class="route.name === item.name ? 'text-accent font-medium' : 'text-text-muted'"
        >
          <svg
            class="w-5 h-5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.8"
              :d="item.icon"
            />
          </svg>
          <span class="truncate max-w-full">{{ item.label }}</span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>

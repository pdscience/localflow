<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { resolvePostLoginPath } from "@/utils/roles";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const email = ref("");
const password = ref("");
const busy = ref(false);
const resetBusy = ref(false);
const resetMessage = ref("");

const submit = async () => {
  busy.value = true;
  const ok = await auth.signIn(email.value, password.value);
  busy.value = false;
  if (ok) {
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : undefined;
    router.push(resolvePostLoginPath({ role: auth.role, mustChangePassword: auth.mustChangePassword, redirect }));
  }
};

const forgotPassword = async () => {
  resetMessage.value = "";
  if (!email.value.trim()) {
    auth.error = "";
    resetMessage.value = "Digite seu e-mail acima e toque em Esqueci minha senha.";
    return;
  }
  resetBusy.value = true;
  const ok = await auth.requestPasswordReset(email.value.trim());
  resetBusy.value = false;
  // On failure auth.error already shows the generic send-failure message.
  if (ok) resetMessage.value = "Se o e-mail existir, enviamos um link para você redefinir a senha.";
};
</script>

<template>
  <div class="min-h-screen bg-ink flex items-center justify-center p-6">
    <form @submit.prevent="submit" class="w-full max-w-md glass-panel rounded-2xl p-8 space-y-5 animate-fadeIn">
      <div class="text-center">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center shadow-lg shadow-gold/20">
          <svg class="w-7 h-7 text-ink" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        </div>
        <h1 class="font-display text-3xl mt-4">LocalFlow</h1>
        <p class="text-sm text-text-muted mt-1">Acesso ao LocalFlow</p>
      </div>
      <div>
        <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">E-mail</label>
        <input v-model="email" type="email" required autocomplete="username" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
      </div>
      <div>
        <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Senha</label>
        <input v-model="password" type="password" required autocomplete="current-password" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gold/50" />
      </div>
      <p v-if="auth.error" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2">{{ auth.error }}</p>
      <button type="submit" :disabled="busy" class="w-full py-3 rounded-lg bg-gold text-ink font-medium hover:bg-gold-soft transition-colors disabled:opacity-60">
        {{ busy ? "Entrando..." : "Entrar" }}
      </button>
      <p v-if="resetMessage" class="text-sm text-emerald bg-emerald-dim rounded-lg px-3 py-2">{{ resetMessage }}</p>
      <button type="button" @click="forgotPassword" :disabled="busy || resetBusy" class="w-full text-sm text-text-muted hover:text-gold transition-colors disabled:opacity-60">
        {{ resetBusy ? "Enviando..." : "Esqueci minha senha" }}
      </button>
    </form>
  </div>
</template>

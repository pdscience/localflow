<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { resolvePostLoginPath } from "@/utils/roles";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const password = ref("");
const confirmation = ref("");
const busy = ref(false);
const localError = ref("");
const isFirstAccess = computed(() => route.query.first === "1");

const submit = async () => {
  localError.value = "";
  if (password.value.length < 8) {
    localError.value = "A senha precisa ter pelo menos 8 caracteres.";
    return;
  }
  if (password.value !== confirmation.value) {
    localError.value = "As senhas não conferem.";
    return;
  }
  busy.value = true;
  const ok = await auth.updatePassword(password.value);
  busy.value = false;
  if (!ok) {
    localError.value = auth.error || "Não foi possível trocar a senha.";
    return;
  }
  const redirect = typeof route.query.redirect === "string" ? route.query.redirect : undefined;
  router.push(resolvePostLoginPath({ role: auth.role, mustChangePassword: false, redirect }));
};
</script>

<template>
  <div class="min-h-screen bg-ink flex items-center justify-center p-6">
    <form @submit.prevent="submit" class="w-full max-w-md glass-panel rounded-2xl p-8 space-y-5 animate-fadeIn">
      <div class="text-center">
        <h1 class="font-display text-3xl">Redefinir senha</h1>
        <p class="text-sm text-text-muted mt-1">
          {{ isFirstAccess ? "Primeiro acesso: defina uma nova senha para continuar." : "Defina uma nova senha para a sua conta." }}
        </p>
      </div>
      <div>
        <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Nova senha</label>
        <input v-model="password" type="password" required autocomplete="new-password" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
      </div>
      <div>
        <label class="block text-xs uppercase tracking-wider text-text-muted mb-2">Confirmar nova senha</label>
        <input v-model="confirmation" type="password" required autocomplete="new-password" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
      </div>
      <p v-if="localError" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2">{{ localError }}</p>
      <button type="submit" :disabled="busy" class="w-full py-3 rounded-lg bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors disabled:opacity-60">
        {{ busy ? "Salvando..." : "Salvar nova senha" }}
      </button>
    </form>
  </div>
</template>

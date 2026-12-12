<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { changeMyPassword } from "@/api/portal";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const router = useRouter();

const currentPassword = ref("");
const newPassword = ref("");
const confirmation = ref("");
const busy = ref(false);
const localError = ref("");

const submit = async () => {
  localError.value = "";
  if (!currentPassword.value) {
    localError.value = "Informe a senha atual.";
    return;
  }
  if (newPassword.value.length < 8) {
    localError.value = "A senha precisa ter pelo menos 8 caracteres.";
    return;
  }
  if (newPassword.value !== confirmation.value) {
    localError.value = "As senhas não conferem.";
    return;
  }
  busy.value = true;
  try {
    // Servidor: valida a senha atual, troca via admin e zera
    // client_access.must_change_password (Task 6, ruling do controller).
    await changeMyPassword(currentPassword.value, newPassword.value);
  } catch (e) {
    // Erro não limpa os campos digitados.
    localError.value = e instanceof Error ? e.message : "Não foi possível trocar a senha.";
    busy.value = false;
    return;
  }
  busy.value = false;
  await auth.resolveAccess();
  router.push("/portal");
};
</script>

<template>
  <div class="w-full max-w-md mx-auto">
    <form @submit.prevent="submit" class="glass-panel rounded-2xl p-6 space-y-5">
      <div class="text-center">
        <h1 class="font-display text-2xl">Trocar senha</h1>
        <p class="text-sm text-text-muted mt-1">Informe a senha atual e escolha uma nova senha.</p>
      </div>
      <div>
        <label
          for="portal-current-password"
          class="block text-xs uppercase tracking-wider text-text-muted mb-2"
        >
          Senha atual
        </label>
        <input
          id="portal-current-password"
          name="currentPassword"
          v-model="currentPassword"
          type="password"
          required
          autocomplete="current-password"
          class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 min-h-[44px]"
        />
      </div>
      <div>
        <label
          for="portal-new-password"
          class="block text-xs uppercase tracking-wider text-text-muted mb-2"
        >
          Nova senha
        </label>
        <input
          id="portal-new-password"
          name="newPassword"
          v-model="newPassword"
          type="password"
          required
          autocomplete="new-password"
          class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 min-h-[44px]"
        />
      </div>
      <div>
        <label
          for="portal-confirmation"
          class="block text-xs uppercase tracking-wider text-text-muted mb-2"
        >
          Confirmar nova senha
        </label>
        <input
          id="portal-confirmation"
          name="confirmation"
          v-model="confirmation"
          type="password"
          required
          autocomplete="new-password"
          class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 min-h-[44px]"
        />
      </div>
      <p v-if="localError" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2" role="alert">
        {{ localError }}
      </p>
      <button
        type="submit"
        :disabled="busy"
        class="w-full min-h-[44px] py-3 rounded-lg bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors disabled:opacity-60"
      >
        {{ busy ? "Salvando..." : "Salvar nova senha" }}
      </button>
    </form>
  </div>
</template>

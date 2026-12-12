<script setup lang="ts">
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const router = useRouter();

const logout = async () => {
  await auth.signOut();
  router.push("/login");
};
</script>

<template>
  <div class="min-h-screen bg-ink flex items-center justify-center p-6">
    <div class="w-full max-w-md glass-panel rounded-2xl p-8 space-y-5 text-center animate-fadeIn">
      <h1 class="font-display text-3xl">Acesso não vinculado</h1>
      <p class="text-sm text-text-muted">
        Este login não está vinculado a uma empresa nem à gestão do Pulsar GO. Se você é cliente, peça um novo acesso à agência; se é gestor, verifique o e-mail utilizado.
      </p>
      <button @click="logout" class="w-full py-3 rounded-lg bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors">
        Sair
      </button>
    </div>
  </div>
</template>

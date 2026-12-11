<script setup lang="ts">
// Temporary portal shell/section placeholders (Task 4). Real screens and the
// PortalLayout arrive in Tasks 6-7, which only need to repoint these records.
withDefaults(defineProps<{ layout?: boolean; title?: string }>(), { layout: false, title: "Portal do cliente" });
</script>

<template>
  <div v-if="layout">
    <router-view />
  </div>
  <main v-else class="p-6">
    <h1 class="font-display text-2xl text-text">{{ title }}</h1>
    <p class="text-sm text-text-muted mt-1">Em breve neste espaço.</p>
  </main>
</template>

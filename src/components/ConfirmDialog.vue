<script setup lang="ts">
defineProps<{ message: string }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <div class="fixed inset-0 z-50 bg-ink/80 backdrop-blur-sm flex items-center justify-center p-4" @click.self="emit('cancel')">
    <div class="w-full max-w-md glass-panel rounded-2xl p-6 space-y-5">
      <h2 class="font-display text-xl">Confirmar exclusão</h2>
      <p class="text-sm text-text-muted">{{ message }}</p>
      <div class="flex justify-end gap-3">
        <button @click="emit('cancel')" class="px-4 py-2.5 rounded-lg border border-border text-sm hover:bg-surface">Cancelar</button>
        <button @click="emit('confirm')" class="px-4 py-2.5 rounded-lg bg-rose text-ink text-sm font-medium hover:opacity-90">Excluir</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import type { Client, Plan } from "@/types";
import type { ClientInput } from "@/api/localflow";

const props = defineProps<{ plans: Plan[]; client?: Client | null }>();
const emit = defineEmits<{ submit: [value: { id?: string; data: ClientInput }]; close: [] }>();

const form = reactive({
  name: props.client?.company.name ?? "",
  segment: props.client?.company.segment ?? "",
  city: props.client?.company.city ?? "",
  owner: props.client?.company.owner ?? "",
  phone: props.client?.company.phone ?? "",
  email: props.client?.company.email ?? "",
  plan: props.client?.company.plan ?? props.plans[0]?.id ?? "starter",
  status: props.client?.company.status ?? "onboarding",
  internalNotes: props.client?.company.notes ?? "",
});
const error = ref("");
const saving = ref(false);

const submit = () => {
  error.value = "";
  if (!form.name.trim()) {
    error.value = "Nome obrigatório";
    return;
  }
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    error.value = "E-mail inválido";
    return;
  }
  saving.value = true;
  emit("submit", {
    id: props.client?.company.id,
    data: {
      name: form.name.trim(),
      segment: form.segment.trim(),
      city: form.city.trim(),
      owner: form.owner.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      plan_id: form.plan,
      status: form.status,
      created_at: props.client?.company.createdAt ?? new Date().toISOString().slice(0, 10),
      internalNotes: form.internalNotes.trim() || null,
    },
  });
  saving.value = false;
};
</script>

<template>
  <div class="fixed inset-0 z-50 bg-ink/80 backdrop-blur-sm flex items-center justify-center p-4" @click.self="emit('close')">
    <form @submit.prevent="submit" class="w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar glass-panel rounded-2xl p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="font-display text-2xl">{{ client ? "Editar cliente" : "Novo cliente" }}</h2>
        <button type="button" @click="emit('close')" class="p-2 rounded-lg text-text-muted hover:bg-surface">✕</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Nome *</span>
          <input v-model="form.name" name="name" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">E-mail</span>
          <input v-model="form.email" name="email" type="email" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Segmento</span>
          <input v-model="form.segment" name="segment" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Cidade</span>
          <input v-model="form.city" name="city" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Responsável</span>
          <input v-model="form.owner" name="owner" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Telefone</span>
          <input v-model="form.phone" name="phone" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Plano</span>
          <select v-model="form.plan" name="plan" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50">
            <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Status</span>
          <select v-model="form.status" name="status" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50">
            <option value="active">Ativo</option>
            <option value="onboarding">Onboarding</option>
            <option value="paused">Pausado</option>
            <option value="churned">Cancelado</option>
          </select>
        </label>
      </div>

      <label class="block">
        <span class="block text-xs uppercase tracking-wider text-text-muted mb-2">Anotações internas da agência</span>
        <textarea v-model="form.internalNotes" name="internalNotes" rows="3" class="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50" placeholder="Tipo de anotação — Exemplo:
• Como o cliente foi conquistado: 'Cliente conquistado via indicação do João Silva'
• Observações de pagamento: 'Prefere pagar por Pix até o dia 10 de cada mês'
• Contato alternativo: 'Falar sempre com a secretária, não com o dono'
• Histórico de negociações: 'Desconto de 10% concedido nos primeiros 3 meses'
• Observações técnicas: 'Site hospedado em servidor próprio do cliente'
• Próximas ações: 'Lembrar de renovar o domínio em março/2027'"></textarea>
        <p class="text-[10px] text-text-muted mt-1">Apenas a agência vê estas anotações. O cliente não tem acesso.</p>
      </label>

      <p v-if="error" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2">{{ error }}</p>

      <div class="flex justify-end gap-3 pt-2">
        <button type="button" @click="emit('close')" class="px-4 py-2.5 rounded-lg border border-border text-sm hover:bg-surface">Cancelar</button>
        <button type="submit" :disabled="saving" class="px-4 py-2.5 rounded-lg bg-gradient-btn text-ink text-sm font-medium hover:opacity-90 disabled:opacity-60">
          {{ client ? "Salvar alterações" : "Cadastrar cliente" }}
        </button>
      </div>
    </form>
  </div>
</template>

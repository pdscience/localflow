<script setup lang="ts">
import { computed } from "vue";
import { usePortalStore } from "@/stores/portal";
import type { InvoiceRow } from "@/types/database";

const portal = usePortalStore();
const summary = computed(() => portal.summary);
const invoices = computed(() => portal.data?.invoices ?? []);

const statusLabel: Record<InvoiceRow["status"], string> = {
  paid: "Paga",
  pending: "Pendente",
  overdue: "Vencida",
};

const statusClass: Record<InvoiceRow["status"], string> = {
  paid: "bg-emerald-dim text-emerald",
  pending: "bg-amber-dim text-amber",
  overdue: "bg-rose-dim text-rose",
};

const money = (value: number): string =>
  "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (value: string | null): string => {
  if (!value) return "—";
  const parts = value.slice(0, 10).split("-").map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
};
</script>

<template>
  <div v-if="!summary" class="py-10 text-center text-sm text-text-muted" role="status">
    Carregando seus dados…
  </div>
  <div v-else class="space-y-4">
    <div>
      <h1 class="font-display text-2xl text-text">Financeiro</h1>
      <p class="text-sm text-text-muted mt-1">Suas mensalidades.</p>
    </div>

    <p v-if="invoices.length === 0" class="text-sm text-text-muted glass-panel rounded-2xl p-4">
      Nenhuma fatura encontrada.
    </p>
    <section v-else class="glass-panel rounded-2xl overflow-hidden" aria-label="Faturas">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[520px] text-sm">
          <thead>
            <tr class="border-b border-border text-left">
              <th class="px-4 py-3 text-xs uppercase tracking-wider text-text-muted font-medium">
                Mês
              </th>
              <th class="px-4 py-3 text-xs uppercase tracking-wider text-text-muted font-medium">
                Valor
              </th>
              <th class="px-4 py-3 text-xs uppercase tracking-wider text-text-muted font-medium">
                Status
              </th>
              <th class="px-4 py-3 text-xs uppercase tracking-wider text-text-muted font-medium">
                Pago em
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="invoice in invoices"
              :key="invoice.id"
              class="border-b border-border last:border-0"
            >
              <td class="px-4 py-3 font-medium whitespace-nowrap">{{ invoice.month }}</td>
              <td class="px-4 py-3 whitespace-nowrap">{{ money(invoice.amount) }}</td>
              <td class="px-4 py-3 whitespace-nowrap">
                <span class="px-2 py-0.5 rounded-full text-xs" :class="statusClass[invoice.status]">
                  {{ statusLabel[invoice.status] }}
                </span>
              </td>
              <td class="px-4 py-3 text-text-muted whitespace-nowrap">
                {{ formatDate(invoice.paid_at) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

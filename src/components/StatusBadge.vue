<script setup lang="ts">
import { computed } from "vue";
import type { Company } from "@/types";

const props = defineProps<{ status: Company["status"] }>();

const badges = {
  active: { cls: "bg-emerald-dim text-emerald", label: "Ativo" },
  onboarding: { cls: "bg-blue-dim text-blue", label: "Onboarding" },
  paused: { cls: "bg-amber-dim text-amber", label: "Pausado" },
  churned: { cls: "bg-rose-dim text-rose", label: "Cancelado" },
};

const badge = computed(() => badges[props.status]);
</script>

<template>
  <span class="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap" :class="badge.cls">{{ badge.label }}</span>
</template>

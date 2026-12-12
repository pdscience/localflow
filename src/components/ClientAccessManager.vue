<script setup lang="ts">
import { ref, watch } from "vue";
import { inviteClientUser, listClientAccess, setClientAccessActive } from "@/api/clientAccess";
import type { ClientAccessRow } from "@/types/database";

const props = defineProps<{ clientId: string; clientName: string }>();

const accesses = ref<ClientAccessRow[]>([]);
const loading = ref(false);
const loadError = ref("");
const toggleError = ref("");
const email = ref("");
const formError = ref("");
const submitting = ref(false);
// Senha temporária: só em memória, exibida uma única vez após o convite e
// descartada ao trocar de cliente ou ao confirmar a entrega ao cliente.
const tempPassword = ref("");
const copied = ref(false);
const pendingToggle = ref<{ id: string; active: boolean } | null>(null);
const togglingId = ref("");

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const formatDate = (value: string) => {
  const parts = value.slice(0, 10).split("-");
  return parts.length === 3 ? parts.reverse().join("/") : value;
};

const loadAccesses = async () => {
  loading.value = true;
  loadError.value = "";
  try {
    accesses.value = await listClientAccess(props.clientId);
  } catch (error) {
    loadError.value = errorMessage(error, "Não foi possível carregar os acessos.");
  } finally {
    loading.value = false;
  }
};

watch(
  () => props.clientId,
  () => {
    email.value = "";
    formError.value = "";
    toggleError.value = "";
    tempPassword.value = "";
    copied.value = false;
    pendingToggle.value = null;
    void loadAccesses();
  },
  { immediate: true },
);

const invite = async () => {
  formError.value = "";
  tempPassword.value = "";
  copied.value = false;
  const trimmed = email.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    formError.value = "E-mail inválido.";
    return;
  }
  submitting.value = true;
  try {
    const result = await inviteClientUser(props.clientId, trimmed);
    tempPassword.value = result.tempPassword;
    email.value = "";
    // A lista é recarregada sem apagar a senha temporária recém-exibida.
    await loadAccesses();
  } catch (error) {
    formError.value = errorMessage(error, "Não foi possível criar o acesso do cliente.");
  } finally {
    submitting.value = false;
  }
};

const copyTempPassword = async () => {
  if (!tempPassword.value || !navigator.clipboard?.writeText) return;
  try {
    await navigator.clipboard.writeText(tempPassword.value);
    copied.value = true;
  } catch {
    copied.value = false;
  }
};

const dismissTempPassword = () => {
  tempPassword.value = "";
  copied.value = false;
};

const askToggle = (row: ClientAccessRow) => {
  toggleError.value = "";
  pendingToggle.value = { id: row.id, active: !row.active };
};

const confirmToggle = async (row: ClientAccessRow) => {
  if (!pendingToggle.value || pendingToggle.value.id !== row.id) return;
  const target = pendingToggle.value.active;
  togglingId.value = row.id;
  toggleError.value = "";
  try {
    await setClientAccessActive(row.id, target);
    accesses.value = accesses.value.map((item) =>
      item.id === row.id ? { ...item, active: target } : item,
    );
    pendingToggle.value = null;
  } catch (error) {
    toggleError.value = errorMessage(error, "Não foi possível atualizar o acesso.");
    pendingToggle.value = null;
  } finally {
    togglingId.value = "";
  }
};
</script>

<template>
  <div class="space-y-4">
    <p v-if="loading" role="status" class="text-sm text-text-muted">Carregando acessos…</p>
    <p
      v-else-if="loadError"
      role="alert"
      class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2"
    >
      {{ loadError }}
    </p>
    <p v-else-if="accesses.length === 0" class="text-sm text-text-muted">
      Nenhum acesso criado ainda. Convide o cliente abaixo para ele entrar no portal com o próprio
      login.
    </p>
    <ul v-else class="space-y-2">
      <li
        v-for="row in accesses"
        :key="row.id"
        class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm"
      >
        <span
          class="px-2 py-0.5 rounded text-[11px] font-medium"
          :class="row.active ? 'bg-emerald-dim text-emerald' : 'bg-rose-dim text-rose'"
        >
          {{ row.active ? "Ativo" : "Inativo" }}
        </span>
        <span class="text-text-muted">Criado em {{ formatDate(row.created_at) }}</span>
        <span v-if="row.must_change_password" class="text-xs text-amber"
          >Aguardando troca de senha</span
        >
        <span class="ml-auto flex items-center gap-2">
          <button
            v-if="pendingToggle?.id !== row.id"
            type="button"
            :disabled="togglingId === row.id"
            class="text-xs px-2 py-1 rounded-md border transition-colors disabled:opacity-60"
            :class="
              row.active
                ? 'border-border hover:border-rose/40 hover:text-rose'
                : 'border-border hover:border-emerald/40 hover:text-emerald'
            "
            @click="askToggle(row)"
          >
            {{ row.active ? "Desativar" : "Reativar" }}
          </button>
        </span>
        <span
          v-if="pendingToggle?.id === row.id"
          class="w-full flex flex-wrap items-center gap-2 pt-1"
        >
          <span class="text-xs text-text-muted">
            {{
              pendingToggle.active
                ? "Reativar o acesso ao portal deste cliente?"
                : "Desativar o acesso ao portal? O cliente perde o acesso, mas o histórico é mantido."
            }}
          </span>
          <button
            type="button"
            :disabled="togglingId === row.id"
            class="text-xs px-2 py-1 rounded-md font-medium disabled:opacity-60"
            :class="
              pendingToggle.active
                ? 'bg-emerald-dim text-emerald'
                : 'bg-rose text-ink hover:opacity-90'
            "
            @click="confirmToggle(row)"
          >
            {{ pendingToggle.active ? "Sim, reativar" : "Sim, desativar" }}
          </button>
          <button
            type="button"
            :disabled="togglingId === row.id"
            class="text-xs px-2 py-1 rounded-md border border-border hover:bg-surface disabled:opacity-60"
            @click="pendingToggle = null"
          >
            Cancelar
          </button>
        </span>
      </li>
    </ul>

    <p v-if="toggleError" role="alert" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2">
      {{ toggleError }}
    </p>

    <div
      v-if="tempPassword"
      class="rounded-lg border border-amber/40 bg-amber-dim px-4 py-3 space-y-2"
    >
      <p class="text-sm font-medium text-amber">
        Senha temporária para {{ clientName }} — mostrada uma única vez
      </p>
      <p class="text-xs text-text-muted">
        Entregue esta senha ao cliente fora do sistema (ex.: WhatsApp). Ela não será exibida
        novamente.
      </p>
      <p class="flex flex-wrap items-center gap-2">
        <code class="bg-ink/60 rounded px-2 py-1 text-sm break-all select-all">{{
          tempPassword
        }}</code>
        <button
          type="button"
          class="text-xs px-2 py-1 rounded-md border border-border hover:border-primary/40 hover:text-accent transition-colors"
          @click="copyTempPassword"
        >
          {{ copied ? "Copiado" : "Copiar" }}
        </button>
        <button
          type="button"
          class="text-xs px-2 py-1 rounded-md bg-gradient-btn text-ink font-medium hover:opacity-90 transition-colors"
          @click="dismissTempPassword"
        >
          Já entreguei
        </button>
      </p>
      <p v-if="copied" class="text-xs text-emerald">
        Senha copiada. Entregue-a ao cliente fora do sistema.
      </p>
    </div>

    <form @submit.prevent="invite" class="space-y-2">
      <label
        for="client-access-email"
        class="block text-xs uppercase tracking-wider text-text-muted"
      >
        E-mail do cliente
      </label>
      <div class="flex flex-wrap gap-2">
        <input
          id="client-access-email"
          v-model="email"
          name="email"
          type="email"
          :disabled="submitting"
          placeholder="cliente@empresa.com"
          class="flex-1 min-w-[220px] bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-primary/50 disabled:opacity-60"
        />
        <button
          type="submit"
          :disabled="submitting"
          class="px-3 py-2 rounded-lg bg-gradient-btn text-ink text-xs font-medium hover:opacity-90 disabled:opacity-60"
        >
          {{ submitting ? "Criando acesso…" : "Criar acesso" }}
        </button>
      </div>
      <p class="text-[11px] text-text-muted">
        O cliente recebe uma senha temporária para o primeiro acesso e será obrigado a trocá-la.
      </p>
      <p v-if="formError" role="alert" class="text-sm text-rose bg-rose-dim rounded-lg px-3 py-2">
        {{ formError }}
      </p>
    </form>
  </div>
</template>

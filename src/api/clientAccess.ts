import { supabase } from "@/utils/supabase";
import type { ClientAccessRow } from "@/types/database";

export interface InviteClientUserResult {
  userId: string;
  tempPassword: string;
}

const ensure = (result: { error: { message: string } | null }) => {
  if (result.error) throw new Error(result.error.message);
};

export async function listClientAccess(clientId: string): Promise<ClientAccessRow[]> {
  const result = await supabase
    .from("client_access")
    .select("*")
    .eq("client_id", clientId)
    .order("created_at", { ascending: true });
  ensure(result);
  return result.data ?? [];
}

/**
 * Cria o login do cliente via Edge Function invite-client-user e devolve a
 * senha temporária uma única vez (nunca persistida aqui). Erros lançados
 * como Error com a mensagem {error} da função, já em pt-BR; sem corpo de
 * erro legível, cai para uma mensagem genérica em pt-BR em vez do texto
 * do gateway.
 */
export async function inviteClientUser(
  clientId: string,
  email: string,
): Promise<InviteClientUserResult> {
  const { data, error } = await supabase.functions.invoke("invite-client-user", {
    body: { clientId, email },
  });
  if (error) {
    let serverMessage = "";
    const context = (error as { context?: { json?: () => Promise<unknown> } }).context;
    if (typeof context?.json === "function") {
      try {
        const payload = (await context.json()) as { error?: unknown } | null;
        if (payload && typeof payload.error === "string") serverMessage = payload.error;
      } catch {
        // Corpo sem JSON legível: cai para a mensagem genérica abaixo.
      }
    }
    throw new Error(serverMessage || "Não foi possível criar o acesso do cliente.");
  }

  const payload = data as { userId?: unknown; tempPassword?: unknown } | null;
  if (!payload || typeof payload.userId !== "string" || typeof payload.tempPassword !== "string") {
    throw new Error("Não foi possível criar o acesso do cliente.");
  }
  return data as InviteClientUserResult;
}

/**
 * Ativa/desativa o acesso ao portal sem apagar a linha: o histórico do
 * vínculo é mantido e is_client_of passa a negar o portal quando inativo.
 */
export async function setClientAccessActive(id: string, active: boolean): Promise<void> {
  ensure(await supabase.from("client_access").update({ active }).eq("id", id));
}

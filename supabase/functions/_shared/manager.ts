import { createClient } from "jsr:@supabase/supabase-js@2";

export class ManagerAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ManagerAuthError";
    this.status = status;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    throw new ManagerAuthError(500, "Configuração do servidor incompleta.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Valida o Bearer JWT do chamador e exige que ele seja gestor.
 * Gestor = tem linha em settings OU plans OU clients com user_id = auth.uid().
 * Não exige clientId. Lança ManagerAuthError: 401 sem sessão, 403 sem gestão,
 * 500 falha interna. Mesma mensagem 403 sem revelar detalhes.
 */
export async function getManagerUser(req: Request): Promise<{ userId: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new ManagerAuthError(401, "Não autorizado.");
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new ManagerAuthError(401, "Não autorizado.");
  }
  const userId = data.user.id;

  // Posse de gestor: settings/plans/clients com user_id = auth.uid().
  const checks = await Promise.all(
    (["settings", "plans", "clients"] as const).map(async (table) => {
      const { data: row, error: rowError } = await supabase
        .from(table)
        .select("user_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      if (rowError) {
        throw new ManagerAuthError(500, "Erro interno ao validar o gestor.");
      }
      return Boolean(row);
    }),
  );

  if (!checks.some(Boolean)) {
    throw new ManagerAuthError(403, "Acesso negado.");
  }
  return { userId };
}

/**
 * Valida o Bearer JWT do chamador e exige que ele seja o gestor dono do cliente.
 * Lança ManagerAuthError com status HTTP para o handler mapear:
 * 400 clientId inválido, 401 sem sessão válida, 403 sem posse (inclui cliente
 * inexistente, para não revelar existência), 500 falha interna.
 */
export async function requireManagerForClient(
  req: Request,
  clientId: string,
): Promise<{ userId: string }> {
  if (!clientId || !UUID_RE.test(clientId.trim())) {
    throw new ManagerAuthError(400, "clientId inválido.");
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new ManagerAuthError(401, "Não autorizado.");
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new ManagerAuthError(401, "Não autorizado.");
  }
  const userId = data.user.id;

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("user_id")
    .eq("id", clientId.trim())
    .maybeSingle();
  if (clientError) {
    throw new ManagerAuthError(500, "Erro interno ao validar o cliente.");
  }
  if (!client || client.user_id !== userId) {
    throw new ManagerAuthError(403, "Acesso negado a este cliente.");
  }
  return { userId };
}

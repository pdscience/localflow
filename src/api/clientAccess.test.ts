import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  listError: null as { message: string } | null,
  updateError: null as { message: string } | null,
  eqCalls: [] as Array<{ table: string; args: unknown[] }>,
  orderCalls: [] as Array<{ table: string; args: unknown[] }>,
  updateCalls: [] as Array<{ table: string; payload: unknown }>,
  invokeCalls: [] as Array<{ name: string; options: unknown }>,
  invokeResult: { data: null, error: null } as { data: unknown; error: unknown },
}));

vi.mock("@/utils/supabase", () => {
  const builder = (table: string): Record<string, unknown> => {
    const b: Record<string, unknown> = { __update: false };
    b.select = () => b;
    b.eq = (...args: unknown[]) => {
      mocks.eqCalls.push({ table, args });
      return b;
    };
    b.order = (...args: unknown[]) => {
      mocks.orderCalls.push({ table, args });
      return b;
    };
    b.update = (payload: unknown) => {
      mocks.updateCalls.push({ table, payload });
      b.__update = true;
      return b;
    };
    b.then = (resolve: (value: unknown) => void) => {
      if (b.__update) resolve({ data: null, error: mocks.updateError });
      else resolve({ data: mocks.rows, error: mocks.listError });
    };
    return b;
  };

  return {
    supabase: {
      from: (table: string) => builder(table),
      functions: {
        invoke: (name: string, options: unknown) => {
          mocks.invokeCalls.push({ name, options });
          return Promise.resolve(mocks.invokeResult);
        },
      },
    },
  };
});

import { inviteClientUser, listClientAccess, setClientAccessActive } from "./clientAccess";
import type { ClientAccessRow } from "@/types/database";

const rows: ClientAccessRow[] = [
  {
    id: "a1",
    user_id: "u-cliente-1",
    client_id: "c1",
    active: true,
    must_change_password: true,
    created_at: "2026-12-11T10:00:00.000Z",
  },
  {
    id: "a2",
    user_id: "u-cliente-2",
    client_id: "c1",
    active: false,
    must_change_password: false,
    created_at: "2026-12-10T10:00:00.000Z",
  },
];

describe("listClientAccess", () => {
  beforeEach(() => {
    mocks.rows = rows;
    mocks.listError = null;
    mocks.updateError = null;
    mocks.eqCalls = [];
    mocks.orderCalls = [];
    mocks.updateCalls = [];
    mocks.invokeCalls = [];
    mocks.invokeResult = { data: null, error: null };
  });

  it("loads the accesses of the given client ordered by creation", async () => {
    const result = await listClientAccess("c1");

    expect(result).toEqual(rows);
    expect(mocks.eqCalls).toEqual([{ table: "client_access", args: ["client_id", "c1"] }]);
    expect(mocks.orderCalls).toEqual([
      { table: "client_access", args: ["created_at", { ascending: true }] },
    ]);
  });

  it("propagates a query error", async () => {
    mocks.listError = { message: "falha ao ler client_access" };

    await expect(listClientAccess("c1")).rejects.toThrow("falha ao ler client_access");
  });
});

describe("inviteClientUser", () => {
  beforeEach(() => {
    mocks.invokeCalls = [];
    mocks.invokeResult = {
      data: { userId: "u-novo", tempPassword: "Temp!1234567890abcd" },
      error: null,
    };
  });

  it("invokes invite-client-user with the exact body and passes the response through", async () => {
    const result = await inviteClientUser("c1", "cliente@exemplo.com");

    expect(result).toEqual({ userId: "u-novo", tempPassword: "Temp!1234567890abcd" });
    expect(mocks.invokeCalls).toEqual([
      {
        name: "invite-client-user",
        options: { body: { clientId: "c1", email: "cliente@exemplo.com" } },
      },
    ]);
  });

  it("throws the server error message carried in the function response body", async () => {
    mocks.invokeResult = {
      data: null,
      error: {
        message: "Edge Function returned a non-2xx status code",
        context: { json: async () => ({ error: "E-mail já cadastrado." }) },
      },
    };

    await expect(inviteClientUser("c1", "cliente@exemplo.com")).rejects.toThrow(
      "E-mail já cadastrado.",
    );
  });

  it("falls back to a pt-BR message when there is no response body error", async () => {
    mocks.invokeResult = { data: null, error: { message: "falha de rede" } };

    await expect(inviteClientUser("c1", "cliente@exemplo.com")).rejects.toThrow(
      "Não foi possível criar o acesso do cliente.",
    );
  });

  it("falls back to a pt-BR message when the response body has no usable error", async () => {
    mocks.invokeResult = {
      data: null,
      error: {
        message: "Edge Function returned a non-2xx status code",
        context: { json: async () => ({ erro: "detalhe interno" }) },
      },
    };

    await expect(inviteClientUser("c1", "cliente@exemplo.com")).rejects.toThrow(
      "Não foi possível criar o acesso do cliente.",
    );
  });
});

describe("setClientAccessActive", () => {
  beforeEach(() => {
    mocks.rows = [];
    mocks.listError = null;
    mocks.updateError = null;
    mocks.eqCalls = [];
    mocks.updateCalls = [];
  });

  it("updates only the active flag of the given access row", async () => {
    await expect(setClientAccessActive("a1", false)).resolves.toBeUndefined();

    expect(mocks.updateCalls).toEqual([{ table: "client_access", payload: { active: false } }]);
    expect(mocks.eqCalls).toEqual([{ table: "client_access", args: ["id", "a1"] }]);
  });

  it("propagates an update error", async () => {
    mocks.updateError = { message: "RLS negado" };

    await expect(setClientAccessActive("a1", true)).rejects.toThrow("RLS negado");
  });
});

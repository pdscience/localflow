
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tableResults: {} as Record<string, { data: unknown; error: { message: string } | null }>,
  calls: [] as Array<{ table: string; method: string; args: unknown[] }>,
  invokeCalls: [] as Array<{ name: string; options: unknown }>,
  invokeResult: { data: null, error: null } as { data: unknown; error: unknown },
  session: { access_token: "session-jwt" } as { access_token?: string } | null,
  sessionError: null as { message: string } | null,
}));

vi.mock("@/utils/supabase", () => {
  const builder = (table: string): Record<string, unknown> => {
    const b: Record<string, unknown> = {};
    b.select = (...args: unknown[]) => {
      mocks.calls.push({ table, method: "select", args });
      return b;
    };
    b.eq = (...args: unknown[]) => {
      mocks.calls.push({ table, method: "eq", args });
      return b;
    };
    b.order = (...args: unknown[]) => {
      mocks.calls.push({ table, method: "order", args });
      return b;
    };
    b.limit = (...args: unknown[]) => {
      mocks.calls.push({ table, method: "limit", args });
      return b;
    };
    b.maybeSingle = async () => mocks.tableResults[table] ?? { data: null, error: null };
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
      auth: {
        getSession: async () => ({ data: { session: mocks.session }, error: mocks.sessionError }),
      },
    },
  };
});

import {
  disconnectGoogle,
  getGoogleConnection,
  getLastSync,
  getLastSyncError,
  requestGoogleSync,
  startGoogleConnect,
} from "./google";
import type { GoogleConnectionRow, SyncLogRow } from "@/types/database";

const connection: GoogleConnectionRow = {
  id: "g1",
  user_id: "u-gestor",
  google_email: "agencia@example.com",
  status: "connected",
  scopes: ["https://www.googleapis.com/auth/business.manage"],
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-10T10:00:00.000Z",
};

const syncLog: SyncLogRow = {
  id: "s1",
  client_id: "c1",
  source: "google",
  status: "success",
  started_at: "2026-12-10T12:00:00.000Z",
  finished_at: "2026-12-10T12:01:00.000Z",
  records: 3,
  error: null,
  detalhe: {},
};

beforeEach(() => {
  mocks.tableResults = {};
  mocks.calls = [];
  mocks.invokeCalls = [];
  mocks.invokeResult = { data: null, error: null };
  mocks.session = { access_token: "session-jwt" };
  mocks.sessionError = null;
  vi.unstubAllGlobals();
  vi.stubEnv("VITE_SUPABASE_URL", "https://supabase.example");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publishable-key");
});

describe("getGoogleConnection", () => {
  it("returns the caller's own google connection row or null", async () => {
    mocks.tableResults.google_connections = { data: connection, error: null };

    await expect(getGoogleConnection()).resolves.toEqual(connection);

    expect(mocks.calls).toEqual(
      expect.arrayContaining([
        { table: "google_connections", method: "select", args: ["*"] },
      ]),
    );
    // Nunca seleciona tokens.
    expect(JSON.stringify(mocks.calls)).not.toContain("google_tokens");
    expect(JSON.stringify(mocks.calls)).not.toContain("refresh_token");
    expect(JSON.stringify(mocks.calls)).not.toContain("access_token");
  });

  it("returns null when there is no connection", async () => {
    mocks.tableResults.google_connections = { data: null, error: null };

    await expect(getGoogleConnection()).resolves.toBeNull();
  });

  it("propagates query errors", async () => {
    mocks.tableResults.google_connections = { data: null, error: { message: "RLS negado" } };

    await expect(getGoogleConnection()).rejects.toThrow("RLS negado");
  });
});

describe("getLastSync", () => {
  it("returns the most recent google sync log, filtered by client when given", async () => {
    mocks.tableResults.sync_logs = { data: syncLog, error: null };

    const result = await getLastSync("c1");

    expect(result).toEqual(syncLog);
    expect(mocks.calls).toEqual(
      expect.arrayContaining([
        { table: "sync_logs", method: "select", args: ["*"] },
        { table: "sync_logs", method: "eq", args: ["source", "google"] },
        { table: "sync_logs", method: "eq", args: ["client_id", "c1"] },
        { table: "sync_logs", method: "order", args: ["started_at", { ascending: false }] },
        { table: "sync_logs", method: "limit", args: [1] },
      ]),
    );
  });

  it("works without a client filter", async () => {
    mocks.tableResults.sync_logs = { data: syncLog, error: null };

    await getLastSync();

    const eqOnSyncLogs = mocks.calls.filter((c) => c.table === "sync_logs" && c.method === "eq");
    expect(eqOnSyncLogs).toEqual([{ table: "sync_logs", method: "eq", args: ["source", "google"] }]);
  });

  it("returns null when no log exists", async () => {
    mocks.tableResults.sync_logs = { data: null, error: null };

    await expect(getLastSync("c1")).resolves.toBeNull();
  });

  it("propagates query errors", async () => {
    mocks.tableResults.sync_logs = { data: null, error: { message: "falha ao ler sync_logs" } };

    await expect(getLastSync()).rejects.toThrow("falha ao ler sync_logs");
  });
});

describe("startGoogleConnect", () => {
  it("POSTs to google-connect with the session token in the Authorization header and follows the redirect manually", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 302,
      headers: { get: (name: string) => (name.toLowerCase() === "location" ? "https://accounts.google.com/o/oauth2/v2/auth?x=1" : null) },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const assignMock = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { assign: assignMock } });

    await startGoogleConnect("https://prismalocal.pages.dev/settings");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://supabase.example/functions/v1/google-connect");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer session-jwt");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("apikey")).toBe("publishable-key");
    expect(JSON.parse(String(init.body))).toEqual({ returnTo: "https://prismalocal.pages.dev/settings" });

    // token nunca na URL
    expect(url).not.toContain("session-jwt");
    expect(url).not.toContain("access_token");
    expect(String(url)).not.toContain("session-jwt");
    expect(JSON.stringify(init.body)).not.toContain("session-jwt");

    expect(assignMock).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?x=1");
  });

  it("throws when there is no session token", async () => {
    mocks.session = null;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(startGoogleConnect("https://prismalocal.pages.dev/settings")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws the server error message on non-redirect error responses", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: { get: () => null },
      json: async () => ({ error: "Integração Google não configurada no servidor." }),
      text: async () => JSON.stringify({ error: "Integração Google não configurada no servidor." }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(window, "location", { configurable: true, value: { assign: vi.fn() } });

    await expect(startGoogleConnect("https://prismalocal.pages.dev/settings")).rejects.toThrow(
      "Integração Google não configurada no servidor.",
    );
  });


  it("falls back to respondWithJson when browser returns opaqueredirect", async () => {
    const location = "https://accounts.google.com/o/oauth2/v2/auth?x=1";
    const fetchMock = vi
      .fn()
      // Browser cross-origin + redirect:"manual": 302 não expõe Location.
      .mockResolvedValueOnce({ type: "opaqueredirect", ok: false, status: 0, headers: { get: () => null } })
      .mockResolvedValueOnce({
        type: "basic",
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ location }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const assignMock = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { assign: assignMock } });

    await startGoogleConnect("https://prismalocal.pages.dev/settings");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, secondInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    const secondBody = JSON.parse(String(secondInit.body)) as Record<string, unknown>;
    expect(secondBody).toEqual({ returnTo: "https://prismalocal.pages.dev/settings", respondWithJson: true });
    expect(JSON.stringify(secondInit)).not.toContain("session-jwt=");
    expect(assignMock).toHaveBeenCalledWith(location);
  });

  it("throws when the redirect location is missing", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 302, headers: { get: () => null } }));
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(window, "location", { configurable: true, value: { assign: vi.fn() } });

    await expect(startGoogleConnect("https://prismalocal.pages.dev/settings")).rejects.toThrow();
  });
});

describe("requestGoogleSync", () => {
  it("sends only clientId for a plain manual sync", async () => {
    mocks.invokeResult = {
      data: { clients: 1, upsertedReviews: 0, upsertedMetrics: 0, errors: [] },
      error: null,
    };

    const result = await requestGoogleSync({ clientId: "c1" });

    expect(mocks.invokeCalls).toEqual([{ name: "google-sync", options: { body: { clientId: "c1" } } }]);
    expect(result).toEqual({ clients: 1, upsertedReviews: 0, upsertedMetrics: 0, errors: [] });
  });

  it("sends dryRun:true without any other write flags for the reconciliation preview", async () => {
    await requestGoogleSync({ clientId: "c1", dryRun: true });

    expect(mocks.invokeCalls).toEqual([
      { name: "google-sync", options: { body: { clientId: "c1", dryRun: true } } },
    ]);
  });


  it("never sends applyReconciliation together with dryRun", async () => {
    await requestGoogleSync({ clientId: "c1", dryRun: true, applyReconciliation: true });

    expect(mocks.invokeCalls).toEqual([
      { name: "google-sync", options: { body: { clientId: "c1", dryRun: true } } },
    ]);
    expect(JSON.stringify(mocks.invokeCalls)).not.toContain("applyReconciliation");
  });

  it("sends applyReconciliation only when requested", async () => {
    await requestGoogleSync({ clientId: "c1", applyReconciliation: true });

    expect(mocks.invokeCalls).toEqual([
      { name: "google-sync", options: { body: { clientId: "c1", applyReconciliation: true } } },
    ]);
  });

  it("works without a clientId (all connected clients)", async () => {
    await requestGoogleSync();

    expect(mocks.invokeCalls).toEqual([{ name: "google-sync", options: { body: {} } }]);
  });

  it("throws the server error message", async () => {
    mocks.invokeResult = {
      data: null,
      error: { message: "x", context: { json: async () => ({ error: "Acesso negado a este cliente." }) } },
    };

    await expect(requestGoogleSync({ clientId: "c1" })).rejects.toThrow("Acesso negado a este cliente.");
  });
});

describe("disconnectGoogle", () => {
  it("invokes google-sync with disconnect:true", async () => {
    await expect(disconnectGoogle()).resolves.toBeUndefined();

    expect(mocks.invokeCalls).toEqual([{ name: "google-sync", options: { body: { disconnect: true } } }]);
  });

  it("throws the server error message", async () => {
    mocks.invokeResult = {
      data: null,
      error: { message: "x", context: { json: async () => ({ error: "Erro interno ao desconectar." }) } },
    };

    await expect(disconnectGoogle()).rejects.toThrow("Erro interno ao desconectar.");
  });
});


describe("getLastSyncError", () => {
  it("returns true when the latest google sync log for the client has status error", async () => {
    mocks.tableResults.sync_logs = { data: { status: "error" }, error: null };

    await expect(getLastSyncError("c1")).resolves.toBe(true);

    expect(mocks.calls).toEqual(
      expect.arrayContaining([
        { table: "sync_logs", method: "select", args: ["status"] },
        { table: "sync_logs", method: "eq", args: ["client_id", "c1"] },
        { table: "sync_logs", method: "eq", args: ["source", "google"] },
        { table: "sync_logs", method: "order", args: ["started_at", { ascending: false }] },
        { table: "sync_logs", method: "limit", args: [1] },
      ]),
    );
    // Nunca lê raw error; só status.
    expect(JSON.stringify(mocks.calls)).not.toContain("raw error");
    expect(JSON.stringify(mocks.calls)).not.toContain("select\", \"*");
  });

  it("returns false when the latest google sync log has a non-error status", async () => {
    mocks.tableResults.sync_logs = { data: { status: "success" }, error: null };

    await expect(getLastSyncError("c1")).resolves.toBe(false);
  });

  it("returns null when there is no sync log or the query cannot be read", async () => {
    mocks.tableResults.sync_logs = { data: null, error: null };
    await expect(getLastSyncError("c1")).resolves.toBeNull();

    mocks.tableResults.sync_logs = { data: null, error: { message: "secret raw db error" } };
    await expect(getLastSyncError("c1")).resolves.toBeNull();
  });
});

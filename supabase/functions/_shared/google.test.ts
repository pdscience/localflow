import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendGoogleStatus,
  constantTimeEqual,
  corsHeaders,
  ensureAccessToken,
  GoogleAuthError,
  fetchJson,
  signState,
  validateReturnTo,
  verifyState,
} from "./google";

const SECRET = "test-google-state-secret";

let savedSecret: string | undefined;

beforeEach(() => {
  savedSecret = process.env.GOOGLE_STATE_SECRET;
  process.env.GOOGLE_STATE_SECRET = SECRET;
});

afterEach(() => {
  if (savedSecret === undefined) delete process.env.GOOGLE_STATE_SECRET;
  else process.env.GOOGLE_STATE_SECRET = savedSecret;
});

describe("google state (HMAC-SHA256)", () => {
  it("sign + verify roundtrip returns the payload", async () => {
    const exp = Date.now() + 10 * 60 * 1000;
    const state = await signState({
      clientId: "00000000-0000-4000-8000-000000000004",
      returnTo: "http://localhost:5173/portal",
      exp,
    });

    const verified = await verifyState(state);

    expect(verified).toEqual({
      clientId: "00000000-0000-4000-8000-000000000004",
      returnTo: "http://localhost:5173/portal",
      exp,
    });
  });

  it("rejects tampered state", async () => {
    const exp = Date.now() + 10 * 60 * 1000;
    const state = await signState({ clientId: "c1", returnTo: "/", exp });

    const [payloadPart, signaturePart] = state.split(".");
    const decoded = JSON.parse(Buffer.from(payloadPart ?? "", "base64url").toString("utf8"));
    decoded.returnTo = "https://evil.example.com";
    const tamperedPayload = Buffer.from(JSON.stringify(decoded)).toString("base64url");
    const tampered = `${tamperedPayload}.${signaturePart}`;

    await expect(verifyState(tampered)).rejects.toThrow();
    // adulterar a assinatura também rejeita
    await expect(verifyState(`${payloadPart}.${(signaturePart ?? "").slice(0, -1)}x`)).rejects.toThrow();
  });

  it("rejects expired state", async () => {
    const state = await signState({ clientId: "c1", returnTo: "/", exp: Date.now() - 1000 });

    await expect(verifyState(state)).rejects.toThrow();
  });
});

describe("fetchJson (autenticado, GoogleAuthError em 401/403)", () => {
  it("sends Bearer token and returns parsed JSON", async () => {
    let seenAuthorization: string | null = null;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      seenAuthorization = new Headers(init?.headers).get("Authorization");
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const result = await fetchJson<{ ok: boolean }>("https://example.test/resource", {}, "token-123");
      expect(result).toEqual({ ok: true });
      expect(seenAuthorization).toBe("Bearer token-123");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it.each([401, 403])("throws GoogleAuthError('expired') on %i", async (status) => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response("nope", { status })) as typeof fetch;

    try {
      await expect(fetchJson("https://example.test/resource", {}, "token-123")).rejects.toMatchObject({
        name: "GoogleAuthError",
        code: "expired",
      });
      await expect(fetchJson("https://example.test/resource", {}, "token-123")).rejects.toBeInstanceOf(GoogleAuthError);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("returnTo / CORS allowlist", () => {
  let savedFrontendUrl: string | undefined;

  beforeEach(() => {
    savedFrontendUrl = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = "https://localflow.example.com";
  });

  afterEach(() => {
    if (savedFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = savedFrontendUrl;
  });

  it("aceita origem de produção e localhost; rejeita origens externas e caminhos relativos", () => {
    expect(validateReturnTo("https://localflow.example.com/portal?x=1")).toBe(
      "https://localflow.example.com/portal?x=1",
    );
    expect(validateReturnTo("http://localhost:5173/portal")).toBe("http://localhost:5173/portal");
    expect(validateReturnTo("http://127.0.0.1:3000/portal")).toBe("http://127.0.0.1:3000/portal");
    expect(validateReturnTo("https://evil.example.com/portal")).toBe("/");
    expect(validateReturnTo("//evil.example.com")).toBe("/");
    expect(validateReturnTo("javascript:alert(1)")).toBe("/");
    expect(validateReturnTo("/portal")).toBe("/");
    expect(validateReturnTo(undefined)).toBe("/");
  });

  it("appendGoogleStatus mescla query e força google=connected|error", () => {
    expect(appendGoogleStatus("https://localflow.example.com/portal?x=1&google=x", "connected")).toBe(
      "https://localflow.example.com/portal?x=1&google=connected",
    );
    expect(appendGoogleStatus("http://localhost:5173", "error")).toBe("http://localhost:5173/?google=error");
    expect(appendGoogleStatus("https://evil.example.com", "connected")).toBe("/?google=connected");
    expect(appendGoogleStatus("/", "error")).toBe("/?google=error");
  });
});

describe("origem de produção obrigatória + allowlist adversarial", () => {
  const productionOrigin = "https://prismalocal.pages.dev";
  const envNames = ["FRONTEND_URL", "GOOGLE_REDIRECT_BASE", "PRODUCTION_URL", "PUBLIC_SITE_URL"] as const;
  let savedEnv: Record<(typeof envNames)[number], string | undefined>;

  beforeEach(() => {
    savedEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]])) as typeof savedEnv;
    for (const name of envNames) delete process.env[name];
  });

  afterEach(() => {
    for (const name of envNames) {
      const value = savedEnv[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("CORS + returnTo aceitam produção obrigatória e localhost sem env de origem", () => {
    const productionRequest = new Request("https://example.test", { headers: { Origin: productionOrigin } });
    expect(corsHeaders(productionRequest)["Access-Control-Allow-Origin"]).toBe(productionOrigin);
    expect(validateReturnTo(`${productionOrigin}/portal/avaliacoes?x=1`)).toBe(
      `${productionOrigin}/portal/avaliacoes?x=1`,
    );

    for (const origin of ["http://localhost:5173", "https://localhost", "http://127.0.0.1:3000"]) {
      const req = new Request("https://example.test", { headers: { Origin: origin } });
      expect(corsHeaders(req)["Access-Control-Allow-Origin"]).toBe(origin);
      expect(validateReturnTo(`${origin}/portal`)).toBe(`${origin}/portal`);
    }
  });

  it("CORS + returnTo rejeitam sufixo malicioso, hosts externos, schemes perigosos e relativos", () => {
    const rejectedTargets = [
      "https://prismalocal.pages.dev.evil.example",
      "https://evil.example",
      "javascript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
      "//evil.example",
      "/portal",
      "relative/path",
      "https://prismalocal.pages.dev@evil.example",
    ];

    for (const target of rejectedTargets) expect(validateReturnTo(target)).toBe("/");

    for (const origin of [
      "https://prismalocal.pages.dev.evil.example",
      "https://evil.example",
      "https://prismalocal.pages.dev@evil.example",
      "javascript:alert(1)",
      "data:text/plain,x",
    ]) {
      const req = new Request("https://example.test", { headers: { Origin: origin } });
      expect(corsHeaders(req)).not.toHaveProperty("Access-Control-Allow-Origin");
    }
  });
});

describe("ensureAccessToken", () => {
  it("token ainda válido não chama renovação", async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    try {
      const connection = {
        connection_id: "c1",
        refresh_token: "refresh",
        access_token: "valid-access",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      };
      await expect(ensureAccessToken(connection)).resolves.toBe("valid-access");
      expect(called).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("token expirado renova, atualiza conexão e persiste callback", async () => {
    const originalFetch = globalThis.fetch;
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret"; // valor fake só no teste

    let requestBody = "";
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      requestBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ access_token: "new-access", expires_in: 3600, refresh_token: "new-refresh" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const persisted: unknown[] = [];
    try {
      const connection = {
        connection_id: "c1",
        refresh_token: "old-refresh",
        access_token: "old-access",
        expires_at: new Date(Date.now() - 1000).toISOString(),
      };
      await expect(ensureAccessToken(connection, (updated) => { persisted.push({ ...updated }); })).resolves.toBe("new-access");
      expect(connection.access_token).toBe("new-access");
      expect(connection.refresh_token).toBe("new-refresh");
      expect(connection.expires_at).toBeTruthy();
      expect(persisted).toHaveLength(1);
      expect(requestBody).toContain("grant_type=refresh_token");
      expect(requestBody).toContain("refresh_token=old-refresh");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("rejeição de transporte vira erro comum sanitizado, não GoogleAuthError", async () => {
    const originalFetch = globalThis.fetch;
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret"; // valor fake só no teste
    globalThis.fetch = (async () => { throw new Error("network down access_token=abc123"); }) as typeof fetch;

    try {
      const connection = {
        connection_id: "c1",
        refresh_token: "old-refresh",
        access_token: "old-access",
        expires_at: new Date(Date.now() - 1000).toISOString(),
      };
      let caught: unknown;
      try { await ensureAccessToken(connection); } catch (e) { caught = e; }
      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(GoogleAuthError);
      expect((caught as Error).name).not.toBe("GoogleAuthError");
      expect((caught as Error).message).not.toContain("abc123");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("GoogleAuthError só para 401/403; outros !ok são erro comum", async () => {
    const originalFetch = globalThis.fetch;
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";

    try {
      for (const status of [401, 403]) {
        globalThis.fetch = (async () => new Response("no", { status })) as typeof fetch;
        const connection = {
          connection_id: "c1", refresh_token: "r", access_token: "", expires_at: new Date(0).toISOString(),
        };
        await expect(ensureAccessToken(connection)).rejects.toMatchObject({
          name: "GoogleAuthError", code: "expired", status,
        });
      }

      globalThis.fetch = (async () => new Response("server", { status: 500 })) as typeof fetch;
      const connection = { connection_id: "c1", refresh_token: "r", access_token: "", expires_at: new Date(0).toISOString() };
      let caught: unknown;
      try { await ensureAccessToken(connection); } catch (e) { caught = e; }
      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(GoogleAuthError);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("constantTimeEqual", () => {
  it("igualdade exata; rejeita adulteração e tamanhos diferentes", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(true);
    expect(constantTimeEqual("", "x")).toBe(false);
  });
});

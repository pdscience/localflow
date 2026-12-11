import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const db = vi.hoisted(() => ({
  clientAccess: null as { client_id: string; must_change_password: boolean; active: boolean } | null,
  settings: null as { user_id: string } | null,
  clients: [] as Array<{ user_id: string }>,
  plans: [] as Array<{ user_id: string }>,
}));

const makeBuilder = vi.hoisted(() => (result: { data: unknown; error: null }) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn().mockResolvedValue(result),
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
});

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/utils/supabase", () => ({
  supabase: { auth: mocks, from: mocks.from },
}));

import { useAuthStore } from "./auth";

describe("auth store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    db.clientAccess = null;
    db.settings = null;
    db.clients = [];
    db.plans = [];
    mocks.from.mockImplementation((table: string) => {
      if (table === "client_access") return makeBuilder({ data: db.clientAccess, error: null });
      if (table === "settings") return makeBuilder({ data: db.settings, error: null });
      if (table === "clients") return makeBuilder({ data: db.clients, error: null });
      if (table === "plans") return makeBuilder({ data: db.plans, error: null });
      return makeBuilder({ data: null, error: null });
    });
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  });

  it("keeps the user signed out and reports an error when credentials are rejected", async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { user: null }, error: new Error("Invalid login") });
    const auth = useAuthStore();

    const ok = await auth.signIn("gestor@exemplo.com", "errada");

    expect(ok).toBe(false);
    expect(auth.user).toBeNull();
    expect(auth.error).toBe("E-mail ou senha incorretos.");
  });

  it("stores the user when credentials are accepted", async () => {
    const user = { id: "u1", email: "gestor@exemplo.com" };
    mocks.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
    const auth = useAuthStore();

    const ok = await auth.signIn("gestor@exemplo.com", "correta");

    expect(ok).toBe(true);
    expect(auth.user).toEqual(user);
    expect(auth.error).toBe("");
  });

  it("clears the user on sign out", async () => {
    mocks.signOut.mockResolvedValue({ error: null });
    const auth = useAuthStore();
    auth.user = { id: "u1", email: "gestor@exemplo.com" } as never;

    await auth.signOut();

    expect(auth.user).toBeNull();
    expect(mocks.signOut).toHaveBeenCalledOnce();
  });

  it("resolves an active client_access row as client, reading must_change_password from the column", async () => {
    db.clientAccess = { client_id: "c1", must_change_password: true, active: true };
    const auth = useAuthStore();
    auth.user = { id: "u-client" } as never;

    const role = await auth.resolveAccess();

    expect(role).toBe("client");
    expect(auth.role).toBe("client");
    expect(auth.portalClientId).toBe("c1");
    expect(auth.mustChangePassword).toBe(true);
  });

  it("counts an inactive client_access row as no access", async () => {
    db.clientAccess = { client_id: "c1", must_change_password: false, active: false };
    const auth = useAuthStore();
    auth.user = { id: "u-client" } as never;

    const role = await auth.resolveAccess();

    expect(role).toBe("none");
    expect(auth.role).toBe("none");
    expect(auth.portalClientId).toBeNull();
    expect(auth.mustChangePassword).toBe(false);
  });

  it("ignores user_metadata.portal_must_change_password (column is authoritative)", async () => {
    db.clientAccess = { client_id: "c1", must_change_password: false, active: true };
    const auth = useAuthStore();
    auth.user = { id: "u-client", user_metadata: { portal_must_change_password: true } } as never;

    await auth.resolveAccess();

    expect(auth.role).toBe("client");
    expect(auth.mustChangePassword).toBe(false);
  });

  it("resolves a manager via a settings row", async () => {
    db.settings = { user_id: "u1" };
    const auth = useAuthStore();
    auth.user = { id: "u1" } as never;

    expect(await auth.resolveAccess()).toBe("manager");
    expect(auth.role).toBe("manager");
    expect(auth.portalClientId).toBeNull();
  });

  it("resolves a manager via clients.user_id when there is no settings row", async () => {
    db.clients = [{ user_id: "u1" }, { user_id: "u1" }];
    const auth = useAuthStore();
    auth.user = { id: "u1" } as never;

    expect(await auth.resolveAccess()).toBe("manager");
  });

  it("resolves a manager via plans.user_id when there is no settings/clients row", async () => {
    db.plans = [{ user_id: "u1" }];
    const auth = useAuthStore();
    auth.user = { id: "u1" } as never;

    expect(await auth.resolveAccess()).toBe("manager");
  });

  it("resolves none when the user owns nothing and has no client access", async () => {
    const auth = useAuthStore();
    auth.user = { id: "u-orphan" } as never;

    expect(await auth.resolveAccess()).toBe("none");
    expect(auth.role).toBe("none");
    expect(auth.portalClientId).toBeNull();
    expect(auth.mustChangePassword).toBe(false);
  });

  it("resolves access during signIn and during init", async () => {
    db.clientAccess = { client_id: "c9", must_change_password: true, active: true };
    const clientUser = { id: "u-client", email: "cliente@exemplo.com" };
    mocks.signInWithPassword.mockResolvedValue({ data: { user: clientUser }, error: null });
    const auth = useAuthStore();

    expect(await auth.signIn("cliente@exemplo.com", "temporaria")).toBe(true);
    expect(auth.role).toBe("client");
    expect(auth.portalClientId).toBe("c9");
    expect(auth.mustChangePassword).toBe(true);

    setActivePinia(createPinia());
    mocks.getUser.mockResolvedValue({ data: { user: clientUser } });
    const fresh = useAuthStore();
    await fresh.init();
    expect(fresh.role).toBe("client");
    expect(fresh.portalClientId).toBe("c9");
  });

  it("never pairs a newly signed-in user with the previous user's role (manager -> client without signOut)", async () => {
    const auth = useAuthStore();

    // First sign-in: a manager, fully resolved.
    const managerUser = { id: "u-manager", email: "gestor@exemplo.com" };
    db.settings = { user_id: "u-manager" };
    mocks.signInWithPassword.mockResolvedValue({ data: { user: managerUser }, error: null });
    expect(await auth.signIn(managerUser.email, "correta")).toBe(true);
    expect(auth.role).toBe("manager");

    // Second sign-in as a different account, with no signOut in between (the
    // /login route is reachable while authenticated). Hold the client_access
    // lookup open so the state can be observed while resolution is pending.
    db.settings = null;
    db.clientAccess = { client_id: "c2", must_change_password: true, active: true };
    let releaseAccess: (v: { data: unknown; error: null }) => void = () => {};
    const gate = new Promise<{ data: unknown; error: null }>((resolve) => {
      releaseAccess = resolve;
    });
    const gatedBuilder: any = {
      select: () => gatedBuilder,
      eq: () => gatedBuilder,
      maybeSingle: () => gate,
    };
    mocks.from.mockImplementation((table: string) => {
      if (table === "client_access") return gatedBuilder;
      return makeBuilder({ data: table === "settings" ? db.settings : [], error: null });
    });
    const clientUser = { id: "u-client", email: "cliente@exemplo.com" };
    mocks.signInWithPassword.mockResolvedValue({ data: { user: clientUser }, error: null });

    const pending = auth.signIn(clientUser.email, "temporaria");
    await vi.waitFor(() => {
      expect(auth.user?.id).toBe("u-client");
    });

    // Resolution for the client has not finished: the predecessor's manager
    // role must not be observable paired with the new user (App.vue's watch
    // would otherwise bootstrap the manager store for them).
    expect(auth.user?.id).toBe("u-client");
    expect(auth.role).toBe("none");
    expect(auth.portalClientId).toBeNull();
    expect(auth.mustChangePassword).toBe(false);

    releaseAccess({ data: db.clientAccess, error: null });
    expect(await pending).toBe(true);
    expect(auth.role).toBe("client");
    expect(auth.portalClientId).toBe("c2");
    expect(auth.mustChangePassword).toBe(true);
  });

  it("shares one in-flight resolution between concurrent callers", async () => {
    db.settings = { user_id: "u1" };
    const auth = useAuthStore();
    auth.user = { id: "u1" } as never;

    const first = auth.resolveAccess();
    const second = auth.resolveAccess();

    // Promise identity is not preserved through the Pinia proxy, so assert the
    // observable sharing instead: one client_access query for both callers.
    expect(await first).toBe("manager");
    expect(await second).toBe("manager");
    expect(auth.role).toBe("manager");
    expect(mocks.from.mock.calls.filter(([table]) => table === "client_access")).toHaveLength(1);
  });

  it("clears role data on sign out", async () => {
    mocks.signOut.mockResolvedValue({ error: null });
    const auth = useAuthStore();
    auth.user = { id: "u-client" } as never;
    auth.role = "client";
    auth.portalClientId = "c1";
    auth.mustChangePassword = true;

    await auth.signOut();

    expect(auth.role).toBe("none");
    expect(auth.portalClientId).toBeNull();
    expect(auth.mustChangePassword).toBe(false);
  });

  it("requests a password reset e-mail and reports failure honestly", async () => {
    const auth = useAuthStore();

    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    expect(await auth.requestPasswordReset("gestor@exemplo.com")).toBe(true);
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "gestor@exemplo.com",
      expect.objectContaining({ redirectTo: expect.stringContaining("/reset-password") }),
    );

    mocks.resetPasswordForEmail.mockResolvedValue({ error: new Error("boom") });
    expect(await auth.requestPasswordReset("gestor@exemplo.com")).toBe(false);
    expect(auth.error).not.toBe("");
  });

  it("updates the password and clears the local must-change flag only on success", async () => {
    const auth = useAuthStore();
    auth.mustChangePassword = true;

    mocks.updateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    expect(await auth.updatePassword("nova-senha-123")).toBe(true);
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "nova-senha-123" });
    expect(auth.mustChangePassword).toBe(false);

    auth.mustChangePassword = true;
    mocks.updateUser.mockResolvedValue({ data: { user: null }, error: new Error("weak") });
    expect(await auth.updatePassword("fraca")).toBe(false);
    expect(auth.error).not.toBe("");
    expect(auth.mustChangePassword).toBe(true);
  });
});

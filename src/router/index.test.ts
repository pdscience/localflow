import { beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  user: null as { id: string } | null,
  role: "none" as "manager" | "client" | "none",
  mustChangePassword: false,
  loading: false,
  init: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/stores/auth", () => ({
  useAuthStore: () => authState,
}));

import router from "./index";

const go = async (path: string) => {
  await router.push("/login");
  await router.push(path);
};

describe("menu routes", () => {
  beforeEach(() => {
    authState.user = null;
    authState.role = "none";
    authState.mustChangePassword = false;
  });

  it("registers one route for each sidebar section plus portal, inbox and public-with-session routes", () => {
    // "/portal" appears twice: the layout record and its empty-path home child.
    expect(router.getRoutes().filter((r) => !r.aliasOf).map((r) => r.path).sort()).toEqual([
      "/",
      "/clients",
      "/diagnostic",
      "/inbox",
      "/login",
      "/plans",
      "/portal",
      "/portal",
      "/portal/avaliacoes",
      "/portal/financeiro",
      "/portal/google",
      "/portal/solicitacoes",
      "/portal/trocar-senha",
      "/reports",
      "/reset-password",
      "/sem-acesso",
      "/settings",
    ]);
  });

  it("resolves the dashboard link target used by the clients page", () => {
    const resolved = router.resolve("/dashboard");

    expect(resolved.matched.length).toBe(1);
    expect(resolved.name).toBe("dashboard");
  });

  it("redirects to login with a redirect query when there is no session", async () => {
    await router.push("/clients");
    await router.isReady();

    expect(router.currentRoute.value.path).toBe("/login");
    expect(router.currentRoute.value.query.redirect).toBe("/clients");
  });

  it("redirects an unauthenticated portal visit to login keeping the deep link", async () => {
    await go("/portal/avaliacoes");

    expect(router.currentRoute.value.path).toBe("/login");
    expect(router.currentRoute.value.query.redirect).toBe("/portal/avaliacoes");
  });

  it("blocks a client from manager routes, sending them to the portal home", async () => {
    authState.user = { id: "u-client" };
    authState.role = "client";

    await go("/clients");
    expect(router.currentRoute.value.path).toBe("/portal");

    await go("/inbox");
    expect(router.currentRoute.value.path).toBe("/portal");
  });

  it("blocks a manager from portal children (inherited client protection from the layout record)", async () => {
    authState.user = { id: "u-manager" };
    authState.role = "manager";

    await go("/portal/avaliacoes");
    expect(router.currentRoute.value.path).toBe("/");

    await go("/portal/trocar-senha");
    expect(router.currentRoute.value.path).toBe("/");
  });

  it("sends a user without any link to /sem-acesso from protected routes", async () => {
    authState.user = { id: "u-orphan" };
    authState.role = "none";

    await go("/clients");
    expect(router.currentRoute.value.path).toBe("/sem-acesso");

    await go("/portal");
    expect(router.currentRoute.value.path).toBe("/sem-acesso");
  });

  it("lets the matching role through to manager and portal routes", async () => {
    authState.user = { id: "u-manager" };
    authState.role = "manager";
    await go("/clients");
    expect(router.currentRoute.value.path).toBe("/clients");

    authState.user = { id: "u-client" };
    authState.role = "client";
    await go("/portal/google");
    expect(router.currentRoute.value.path).toBe("/portal/google");
  });

  it("forces a client who must change password to only reach /portal/trocar-senha", async () => {
    authState.user = { id: "u-client" };
    authState.role = "client";
    authState.mustChangePassword = true;

    await go("/portal");
    expect(router.currentRoute.value.path).toBe("/portal/trocar-senha");

    await go("/");
    expect(router.currentRoute.value.path).toBe("/portal/trocar-senha");

    await go("/portal/trocar-senha");
    expect(router.currentRoute.value.path).toBe("/portal/trocar-senha");
  });

  it("forces a manager who must change password to only reach /reset-password?first=1", async () => {
    authState.user = { id: "u-manager" };
    authState.role = "manager";
    authState.mustChangePassword = true;

    await go("/");
    expect(router.currentRoute.value.path).toBe("/reset-password");
    expect(router.currentRoute.value.query.first).toBe("1");

    await go("/portal");
    expect(router.currentRoute.value.path).toBe("/reset-password");

    await go("/reset-password?first=1");
    expect(router.currentRoute.value.path).toBe("/reset-password");
  });

  it("treats /reset-password and /sem-acesso as public-with-session routes", async () => {
    authState.user = { id: "u-manager" };
    authState.role = "manager";
    await go("/reset-password");
    expect(router.currentRoute.value.path).toBe("/reset-password");

    authState.user = { id: "u-orphan" };
    authState.role = "none";
    await go("/sem-acesso");
    expect(router.currentRoute.value.path).toBe("/sem-acesso");

    authState.user = null;
    authState.role = "none";
    await go("/sem-acesso");
    expect(router.currentRoute.value.path).toBe("/login");
    expect(router.currentRoute.value.query.redirect).toBe("/sem-acesso");
  });
});

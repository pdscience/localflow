import { describe, expect, it } from "vitest";
import { resolvePostLoginPath } from "./roles";

describe("resolvePostLoginPath", () => {
  it("sends a manager without forced password change to the manager home", () => {
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false })).toBe("/");
    expect(resolvePostLoginPath({ role: "manager" })).toBe("/");
  });

  it("sends a client without forced password change to the portal home", () => {
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false })).toBe("/portal");
    expect(resolvePostLoginPath({ role: "client" })).toBe("/portal");
  });

  it("sends a client who must change the password to the portal password route", () => {
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: true })).toBe("/portal/trocar-senha");
  });

  it("sends a manager who must change the password to the reset route flagged as first access", () => {
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: true })).toBe("/reset-password?first=1");
  });

  it("sends an unlinked user to the unlinked access screen", () => {
    expect(resolvePostLoginPath({ role: "none", mustChangePassword: false })).toBe("/sem-acesso");
    expect(resolvePostLoginPath({ role: "none", mustChangePassword: true })).toBe("/sem-acesso");
    expect(resolvePostLoginPath({ role: "none" })).toBe("/sem-acesso");
  });

  it("ignores a cross-role redirect (client asking for the manager home)", () => {
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/" })).toBe("/portal");
  });

  it("ignores cross-role redirects in both directions", () => {
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/portal" })).toBe("/");
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/portal/avaliacoes" })).toBe("/");
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/settings" })).toBe("/portal");
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/clients" })).toBe("/portal");
  });

  it("preserves a same-role redirect", () => {
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/clients" })).toBe("/clients");
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/inbox" })).toBe("/inbox");
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/portal/avaliacoes" })).toBe(
      "/portal/avaliacoes",
    );
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/portal" })).toBe("/portal");
  });

  it("forced password change wins over any redirect", () => {
    expect(
      resolvePostLoginPath({ role: "client", mustChangePassword: true, redirect: "/portal/avaliacoes" }),
    ).toBe("/portal/trocar-senha");
    expect(
      resolvePostLoginPath({ role: "manager", mustChangePassword: true, redirect: "/clients" }),
    ).toBe("/reset-password?first=1");
  });

  it("ignores redirects that are not same-role app paths", () => {
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/login" })).toBe("/");
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "/sem-acesso" })).toBe("/");
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "/reset-password" })).toBe("/portal");
    expect(resolvePostLoginPath({ role: "manager", mustChangePassword: false, redirect: "https://example.com/clients" })).toBe("/");
    expect(resolvePostLoginPath({ role: "client", mustChangePassword: false, redirect: "//example.com/portal" })).toBe("/portal");
    expect(resolvePostLoginPath({ role: "none", mustChangePassword: false, redirect: "/portal" })).toBe("/sem-acesso");
  });
});

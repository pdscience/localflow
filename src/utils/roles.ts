export type AccessRole = "manager" | "client" | "none";

export type RouteRole = "manager" | "client" | "public";

export interface PostLoginPathInput {
  role: AccessRole;
  mustChangePassword?: boolean;
  redirect?: string | null;
}

const HOME_BY_ROLE: Record<AccessRole, string> = {
  manager: "/",
  client: "/portal",
  none: "/sem-acesso",
};

const MUST_CHANGE_BY_ROLE: Partial<Record<AccessRole, string>> = {
  manager: "/reset-password?first=1",
  client: "/portal/trocar-senha",
};

const MANAGER_PATHS = new Set([
  "/",
  "/dashboard",
  "/clients",
  "/diagnostic",
  "/plans",
  "/reports",
  "/settings",
  "/inbox",
]);

const PUBLIC_PATHS = new Set(["/login", "/reset-password", "/sem-acesso"]);

/** Classifies an app path (query/hash ignored) by the role that owns it. */
export function roleForPath(path: string): RouteRole | null {
  const pathname = path.split(/[?#]/)[0] ?? "";
  if (pathname === "/portal" || pathname.startsWith("/portal/")) return "client";
  if (MANAGER_PATHS.has(pathname)) return "manager";
  if (PUBLIC_PATHS.has(pathname)) return "public";
  return null;
}

/**
 * Where a user lands after login:
 * - a forced password change wins over every redirect, and only the change
 *   route of the user's own role is reachable;
 * - otherwise a redirect is honoured only when it belongs to the same role;
 * - an unlinked user (role "none") always lands on "/sem-acesso".
 */
export function resolvePostLoginPath({ role, mustChangePassword = false, redirect }: PostLoginPathInput): string {
  if (mustChangePassword && role !== "none") {
    return MUST_CHANGE_BY_ROLE[role] ?? HOME_BY_ROLE[role];
  }
  if (role === "none") return HOME_BY_ROLE.none;
  if (redirect && redirect.startsWith("/") && !redirect.startsWith("//") && roleForPath(redirect) === role) {
    return redirect;
  }
  return HOME_BY_ROLE[role];
}

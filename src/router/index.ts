import { createRouter, createWebHistory, type RouteLocationNormalized } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import type { RouteRole } from "@/utils/roles";

declare module "vue-router" {
  interface RouteMeta {
    role?: RouteRole;
    title?: string;
  }
}

const MANAGER = { role: "manager" } as const;
const PUBLIC = { role: "public" } as const;
const CLIENT_CHANGE_PATH = "/portal/trocar-senha";
const MANAGER_CHANGE_PATH = "/reset-password";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/login", name: "login", component: () => import("@/views/LoginView.vue"), meta: PUBLIC },
    { path: "/reset-password", name: "reset-password", component: () => import("@/views/ResetPasswordView.vue"), meta: PUBLIC },
    { path: "/sem-acesso", name: "unlinked-access", component: () => import("@/views/UnlinkedAccessView.vue"), meta: PUBLIC },
    { path: "/", name: "dashboard", alias: "/dashboard", component: () => import("@/views/DashboardView.vue"), meta: MANAGER },
    { path: "/clients", name: "clients", component: () => import("@/views/ClientsView.vue"), meta: MANAGER },
    { path: "/diagnostic", name: "diagnostic", component: () => import("@/views/DiagnosticView.vue"), meta: MANAGER },
    { path: "/plans", name: "plans", component: () => import("@/views/PlansView.vue"), meta: MANAGER },
    { path: "/reports", name: "reports", component: () => import("@/views/ReportsView.vue"), meta: MANAGER },
    { path: "/inbox", name: "inbox", component: () => import("@/views/InboxView.vue"), meta: MANAGER },
    { path: "/settings", name: "settings", component: () => import("@/views/SettingsView.vue"), meta: MANAGER },
    {
      path: "/portal",
      name: "portal",
      // Children deliberately carry only a title: the client protection is
      // inherited from this record (guard checks to.matched).
      component: () => import("@/components/portal/PortalLayout.vue"),
      meta: { role: "client" },
      children: [
        { path: "", name: "portal-home", component: () => import("@/views/portal/PortalHomeView.vue"), meta: { title: "Meu negócio" } },
        { path: "google", name: "portal-google", component: () => import("@/views/portal/PortalGoogleView.vue"), meta: { title: "Perfil do Google" } },
        { path: "avaliacoes", name: "portal-reviews", component: () => import("@/views/portal/PortalReviewsView.vue"), meta: { title: "Avaliações" } },
        { path: "solicitacoes", name: "portal-requests", component: () => import("@/views/portal/PortalRequestsView.vue"), meta: { title: "Solicitações" } },
        { path: "financeiro", name: "portal-invoices", component: () => import("@/views/portal/PortalInvoicesView.vue"), meta: { title: "Financeiro" } },
        { path: "trocar-senha", name: "portal-change-password", component: () => import("@/views/portal/PortalChangePasswordView.vue"), meta: { title: "Trocar senha" } },
      ],
    },
  ],
});

const requiredRole = (to: RouteLocationNormalized): RouteRole | undefined => {
  if (to.matched.some((m) => m.meta.role === "manager")) return "manager";
  if (to.matched.some((m) => m.meta.role === "client")) return "client";
  if (to.matched.some((m) => m.meta.role === "public")) return "public";
  return undefined;
};

router.beforeEach(async (to) => {
  if (to.name === "login") return true;
  const auth = useAuthStore();
  await auth.init();
  if (!auth.user) return { name: "login", query: { redirect: to.fullPath } };

  // A forced password change may only proceed to that role's own change route.
  if (auth.mustChangePassword && auth.role !== "none") {
    const changePath = auth.role === "client" ? CLIENT_CHANGE_PATH : MANAGER_CHANGE_PATH;
    if (to.path === changePath) return true;
    return auth.role === "client" ? CLIENT_CHANGE_PATH : MANAGER_CHANGE_PATH + "?first=1";
  }

  // "public" here means public-with-session: any authenticated role may enter
  // (/reset-password, /sem-acesso); /login above is the only sessionless route.
  const required = requiredRole(to);
  if (!required || required === "public") return true;
  if (auth.role === "none") return "/sem-acesso";
  if (required === "manager" && auth.role !== "manager") return "/portal";
  if (required === "client" && auth.role !== "client") return "/";
  return true;
});

export default router;

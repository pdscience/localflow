import type { Client } from "@/types";

export function resolveRouteSelection(
  query: Record<string, unknown>,
  clients: Client[],
  current: { selectedId: string; activeTab: string },
) {
  const requestedClient = typeof query.client === "string" ? query.client : "";
  const selectedId = clients.some((c) => c.company.id === requestedClient) ? requestedClient : current.selectedId;
  const activeTab = typeof query.tab === "string" && query.tab ? query.tab : current.activeTab;
  return { selectedId, activeTab };
}

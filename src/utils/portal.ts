import type { PortalData } from "@/api/portal";
import type { InvoiceRow } from "@/types/database";

export type { PortalData } from "@/api/portal";

export interface PortalSummary {
  rating: number;
  count: number;
  distribution: number[];
  lastReviewDate: string;
  lastReviewReplied: boolean | null;
  googleCompleteness: number;
  hasSite: boolean;
  openRequests: number;
  currentInvoice: InvoiceRow | null;
  /** Última sincronização com o Google (google_profiles.last_synced_at); null = nunca. */
  lastSyncedAt: string | null;
  /** Sem sync ou última sync há mais de 48h. */
  isStale: boolean;
  /** Latest source='google' sync_logs status === 'error' for this client; no raw error text. */
  recentGoogleSyncError: boolean;
}

export const GOOGLE_FRESHNESS_MS = 48 * 60 * 60 * 1000; // 48h

export function buildPortalSummary(data: PortalData, now: Date = new Date()): PortalSummary {
  const reviews = data.reviews;
  const lastSyncedAt = data.google?.last_synced_at ?? null;
  const lastSyncedMs = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
  const isStale =
    lastSyncedAt === null ||
    !Number.isFinite(lastSyncedMs) ||
    now.getTime() - lastSyncedMs > GOOGLE_FRESHNESS_MS;
  const lastReview = reviews.reduce<(typeof reviews)[number] | null>((latest, review) => {
    if (!latest || review.date > latest.date) return review;
    return latest;
  }, null);

  return {
    rating: reviews.length
      ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
      : 0,
    count: reviews.length,
    distribution: [5, 4, 3, 2, 1].map(
      (star) => reviews.filter((r) => Math.round(r.rating) === star).length,
    ),
    lastReviewDate: lastReview?.date ?? "",
    lastReviewReplied: lastReview ? lastReview.replied : null,
    googleCompleteness: data.google?.completeness ?? 0,
    hasSite: !!data.site?.url?.trim(),
    openRequests: data.requests.filter((r) => r.status !== "done").length,
    currentInvoice:
      data.invoices.find((i) => i.status === "overdue") ??
      data.invoices.find((i) => i.status === "pending") ??
      null,
    lastSyncedAt,
    isStale,
    recentGoogleSyncError: data.recentGoogleSyncError === true,
  };
}


/** dd/mm/aaaa hh:mm em horário local (formato de exibição, não altera ISO no banco). */
export function formatGoogleSyncDateTime(value: string): string {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return "";
  const pad = (n: number): string => String(n).padStart(2, "0");
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = String(date.getFullYear()).padStart(4, "0");
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return day + "/" + month + "/" + year + " " + hours + ":" + minutes;
}

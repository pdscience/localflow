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
}

export function buildPortalSummary(data: PortalData): PortalSummary {
  const reviews = data.reviews;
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
  };
}

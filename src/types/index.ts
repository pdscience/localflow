export type PlanId = "starter" | "pro" | "owner" | "presence" | "maintenance" | "localpro";

export interface Plan {
  id: PlanId;
  name: string;
  price: string;
  priceMonthly: number | null;
  period: string;
  description: string;
  features: string[];
  highlight?: boolean;
}

export interface Company {
  id: string;
  name: string;
  segment: string;
  city: string;
  owner: string;
  phone: string;
  email: string;
  plan: PlanId;
  planPriceMonthly: number;
  status: "active" | "onboarding" | "paused" | "churned";
  createdAt: string;
  /** Reconciliação da primeira sync Google concluída (clients.google_reconciled_at). */
  googleReconciledAt?: string | null;
  notes?: string;
}

export interface SiteInfo {
  url: string;
  domain: string;
  domainExpiry: string;
  ssl: boolean;
  uptime: number;
  lastDeploy: string;
  pages: number;
  seoScore: number;
}

export interface GoogleProfile {
  name: string;
  category: string;
  address: string;
  phone: string;
  hours: string;
  photos: number;
  posts: number;
  completeness: number;
  verified: boolean;
}

export interface Review {
  id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
  replied: boolean;
}

export interface ReviewsSummary {
  rating: number;
  count: number;
  lastDate: string;
  trend: "up" | "down" | "flat";
  distribution: number[];
}

export interface UpdateRequest {
  id: string;
  title: string;
  description: string;
  status: "pending" | "in_progress" | "done";
  createdAt: string;
  priority: "low" | "medium" | "high";
  origin: "manager" | "client" | "system";
  requestedBy: string | null;
}

export interface ServiceEntry {
  id: string;
  date: string;
  type: string;
  description: string;
  responsible: string;
  status: "done" | "scheduled";
}

export interface Invoice {
  id: string;
  month: string;
  amount: string;
  status: "paid" | "pending" | "overdue";
  paidAt?: string;
  method?: string;
}

export interface PerformanceMetric {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
}

export interface RecommendedAction {
  id: string;
  title: string;
  description: string;
  impact: "high" | "medium" | "low";
  done: boolean;
}

export interface Client {
  company: Company;
  site: SiteInfo;
  google: GoogleProfile;
  reviews: ReviewsSummary;
  latestReviews: Review[];
  updateRequests: UpdateRequest[];
  history: ServiceEntry[];
  invoices: Invoice[];
  metrics: PerformanceMetric[];
  actions: RecommendedAction[];
}

type Table<T, I = Partial<T>, U = Partial<T>> = {
  Row: T & Record<string, unknown>;
  Insert: I & Record<string, unknown>;
  Update: U & Record<string, unknown>;
  Relationships: [];
};

export interface PlanRow {
  id: string;
  name: string;
  price: string;
  price_monthly: number | null;
  period: string;
  description: string;
  features: string[];
  highlight: boolean;
  user_id: string;
}

export interface ClientRow {
  id: string;
  user_id: string;
  name: string;
  segment: string;
  city: string;
  owner: string;
  phone: string;
  email: string;
  plan_id: string;
  status: "active" | "onboarding" | "paused" | "churned";
  created_at: string;
  google_location_id: string | null;
  google_place_id: string | null;
  google_reconciled_at: string | null;
}

export interface InternalNoteRow {
  client_id: string;
  notes: string;
  updated_at: string;
}

export interface ClientAccessRow {
  id: string;
  user_id: string;
  client_id: string;
  active: boolean;
  must_change_password: boolean;
  created_at: string;
}

export interface SiteRow {
  client_id: string;
  url: string;
  domain: string;
  domain_expiry: string;
  ssl: boolean;
  uptime: number;
  last_deploy: string;
  pages: number;
  seo_score: number;
}

export interface GoogleRow {
  client_id: string;
  name: string;
  category: string;
  address: string;
  phone: string;
  hours: string;
  photos: number;
  posts: number;
  completeness: number;
  verified: boolean;
  profile_url: string | null;
  last_synced_at: string | null;
}

export interface ReviewRow {
  id: string;
  client_id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
  replied: boolean;
  google_review_id: string | null;
}

export interface GoogleConnectionRow {
  id: string;
  user_id: string;
  google_email: string;
  status: "pending" | "connected" | "expired" | "error";
  scopes: string[];
  created_at: string;
  updated_at: string;
}

export interface GoogleTokenRow {
  connection_id: string;
  refresh_token: string;
  access_token: string;
  expires_at: string;
}

export interface SyncLogRow {
  id: string;
  client_id: string;
  source: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  records: number;
  error: string | null;
  detalhe: Record<string, unknown>;
}

export interface PreGoogleBackupRow {
  id: string;
  client_id: string;
  origem: string;
  payload: Record<string, unknown>;
  criado_em: string;
}

export interface RequestRow {
  id: string;
  client_id: string;
  title: string;
  description: string;
  status: "pending" | "in_progress" | "done";
  priority: "low" | "medium" | "high";
  created_at: string;
  origin: "manager" | "client" | "system";
  requested_by: string | null;
}

export interface HistoryRow {
  id: string;
  client_id: string;
  date: string;
  type: string;
  description: string;
  responsible: string;
  status: "done" | "scheduled";
}

export interface InvoiceRow {
  id: string;
  client_id: string;
  month: string;
  amount: number;
  status: "paid" | "pending" | "overdue";
  paid_at: string | null;
  method: string | null;
}

export interface MetricRow {
  id: string;
  client_id: string;
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
  period: string;
}

export interface ActionRow {
  id: string;
  client_id: string;
  title: string;
  description: string;
  impact: "high" | "medium" | "low";
  done: boolean;
}

export interface SettingsRow {
  user_id: string;
  agency: string;
  email: string;
  phone: string;
  city: string;
  currency: string;
  timezone: string;
  date_format: string;
  notify_requests: boolean;
  notify_reviews: boolean;
  notify_domains: boolean;
  notify_invoices: boolean;
}

export interface Database {
  __InternalSupabase: { PostgrestVersion: "12.0.1" };
  public: {
    Tables: {
      plans: Table<PlanRow, Omit<PlanRow, "user_id"> & { user_id?: string }>;
      clients: Table<
        ClientRow,
        Omit<ClientRow, "id" | "user_id" | "segment" | "city" | "owner" | "phone" | "email" | "status" | "created_at"> & {
          id?: string;
          user_id?: string;
          segment?: string;
          city?: string;
          owner?: string;
          phone?: string;
          email?: string;
          status?: ClientRow["status"];
          created_at?: string;
        }
      >;
      client_internal_notes: Table<
        InternalNoteRow,
        Omit<InternalNoteRow, "updated_at"> & { updated_at?: string }
      >;
      client_access: Table<
        ClientAccessRow,
        Omit<ClientAccessRow, "id" | "active" | "must_change_password" | "created_at"> & {
          id?: string;
          active?: boolean;
          must_change_password?: boolean;
          created_at?: string;
        }
      >;
      client_sites: Table<SiteRow, SiteRow>;
      google_profiles: Table<GoogleRow, GoogleRow>;
      google_connections: Table<
        GoogleConnectionRow,
        Omit<GoogleConnectionRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      google_tokens: Table<
        GoogleTokenRow,
        Omit<GoogleTokenRow, "connection_id"> & { connection_id?: string }
      >;
      sync_logs: Table<
        SyncLogRow,
        Omit<SyncLogRow, "id" | "started_at" | "finished_at" | "records" | "error" | "detalhe"> & {
          id?: string;
          started_at?: string;
          finished_at?: string | null;
          records?: number;
          error?: string | null;
          detalhe?: Record<string, unknown>;
        }
      >;
      pre_google_backup: Table<
        PreGoogleBackupRow,
        Omit<PreGoogleBackupRow, "id" | "criado_em"> & {
          id?: string;
          criado_em?: string;
        }
      >;
      reviews: Table<
        ReviewRow,
        Omit<ReviewRow, "id" | "replied"> & { id?: string; replied?: boolean }
      >;
      update_requests: Table<
        RequestRow,
        Omit<
          RequestRow,
          "id" | "status" | "priority" | "created_at" | "origin" | "requested_by"
        > & {
          id?: string;
          status?: RequestRow["status"];
          priority?: RequestRow["priority"];
          created_at?: string;
          origin?: RequestRow["origin"];
          requested_by?: string | null;
        }
      >;
      service_entries: Table<HistoryRow, Omit<HistoryRow, "id"> & { id?: string }>;
      invoices: Table<
        InvoiceRow,
        Omit<InvoiceRow, "id" | "status" | "paid_at" | "method"> & {
          id?: string;
          status?: InvoiceRow["status"];
          paid_at?: string | null;
          method?: string | null;
        }
      >;
      performance_metrics: Table<MetricRow, MetricRow>;
      recommended_actions: Table<
        ActionRow,
        Omit<ActionRow, "id" | "done"> & { id?: string; done?: boolean }
      >;
      settings: Table<SettingsRow, Omit<SettingsRow, "user_id"> & { user_id?: string }>;
    };
    Views: Record<string, never>;
    Functions: {
      get_my_agency_contact: {
        Args: Record<string, never>;
        Returns: { agency: string; phone: string; email: string } | null;
      };
      is_client_of: { Args: { p_client_id: string }; Returns: boolean };
      can_access_client: { Args: { p_client_id: string }; Returns: boolean };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

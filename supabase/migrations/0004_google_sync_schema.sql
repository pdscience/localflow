-- Sincronização Google (Fase 2, somente leitura): conexão da agência,
-- tokens (acesso restrito ao service_role), logs de sync e backup pré-sync;
-- colunas novas em clients, google_profiles e reviews; uniques parciais/inteiras.
-- Nenhuma das tabelas novas expõe dados para o front além do que as policies
-- abaixo permitem (SELECT apenas para o gestor dono do cliente).

create table if not exists public.google_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  google_email text not null,
  status text not null check (status in ('pending', 'connected', 'expired', 'error')) default 'pending',
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.google_tokens (
  connection_id uuid primary key references public.google_connections(id) on delete cascade,
  refresh_token text not null,
  access_token text not null,
  expires_at timestamptz not null
);

create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  source text not null,
  status text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  records integer not null default 0,
  error text,
  detalhe jsonb not null default '{}'::jsonb
);

create table if not exists public.pre_google_backup (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  origem text not null,
  payload jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

alter table public.google_profiles
  add column if not exists profile_url text,
  add column if not exists last_synced_at timestamptz;

alter table public.clients
  add column if not exists google_location_id text,
  add column if not exists google_place_id text,
  add column if not exists google_reconciled_at timestamptz;

alter table public.reviews
  add column if not exists google_review_id text;

-- UNIQUE parcial em reviews: só obriga unicidade quando google_review_id não é nulo.
-- Avaliações manuais (google_review_id NULL) continuam aceitando múltiplas linhas NULL.
create unique index if not exists reviews_client_id_google_review_id_uniq
  on public.reviews(client_id, google_review_id)
  where (google_review_id is not null);

-- UNIQUE (inteira) em performance_metrics para upsert por rótulo + período.
create unique index if not exists performance_metrics_client_id_label_period_uniq
  on public.performance_metrics(client_id, label, period);

-- Índices úteis para consulta dos logs/backups por cliente.
create index if not exists sync_logs_client_id_started_at_idx
  on public.sync_logs(client_id, started_at desc);
create index if not exists pre_google_backup_client_id_idx
  on public.pre_google_backup(client_id);

-- RLS ligada em todas as quatro tabelas novas.
alter table public.google_connections enable row level security;
alter table public.google_tokens enable row level security;
alter table public.sync_logs enable row level security;
alter table public.pre_google_backup enable row level security;

-- Grants mínimos: authenticated só lê, e apenas o que as policies permitem.
-- google_tokens NÃO recebe grant para authenticated nem para anon:
-- acesso somente do service_role (Edge Functions); o front nunca lê tokens.
grant select on public.google_connections to authenticated;
revoke insert, update, delete, truncate, references on public.google_connections from authenticated;
revoke insert, update, delete, truncate, references on public.google_connections from anon;
revoke insert, update, delete, truncate, references on public.sync_logs from authenticated;
revoke insert, update, delete, truncate, references on public.sync_logs from anon;
revoke insert, update, delete, truncate, references on public.pre_google_backup from authenticated;
revoke insert, update, delete, truncate, references on public.pre_google_backup from anon;
revoke all on public.google_tokens from authenticated;
revoke all on public.google_tokens from anon;
grant select on public.sync_logs to authenticated;
grant select on public.pre_google_backup to authenticated;

-- Policies: SELECT só do próprio gestor (google_connections por user_id = auth.uid();
-- sync_logs e pre_google_backup por owns_client(client_id)); nenhuma escrita de authenticated.
drop policy if exists "google connections select own" on public.google_connections;
create policy "google connections select own" on public.google_connections
  for select to authenticated
  using (user_id = auth.uid());

-- google_tokens: RLS ligada e NENHUMA policy (intencional) — service_role só
-- via Edge Functions; authenticated/anon não lê nem escreve.

drop policy if exists "sync logs select own" on public.sync_logs;
create policy "sync logs select own" on public.sync_logs
  for select to authenticated
  using (public.owns_client(client_id));

drop policy if exists "pre google backup select own" on public.pre_google_backup;
create policy "pre google backup select own" on public.pre_google_backup
  for select to authenticated
  using (public.owns_client(client_id));

create extension if not exists pgcrypto;

create table if not exists public.plans (
  id text primary key,
  name text not null,
  price text not null,
  period text not null,
  description text not null,
  features text[] not null default '{}',
  highlight boolean not null default false,
  user_id uuid not null references auth.users(id) on delete cascade
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  segment text not null default '',
  city text not null default '',
  owner text not null default '',
  phone text not null default '',
  email text not null default '',
  plan_id text not null references public.plans(id),
  status text not null check (status in ('active', 'onboarding', 'paused', 'churned')),
  created_at date not null default current_date,
  notes text
);

create table if not exists public.client_sites (
  client_id uuid primary key references public.clients(id) on delete cascade,
  url text not null default '',
  domain text not null default '',
  domain_expiry date not null,
  ssl boolean not null default false,
  uptime numeric(5,2) not null default 0,
  last_deploy date not null,
  pages integer not null default 0,
  seo_score integer not null default 0
);

create table if not exists public.google_profiles (
  client_id uuid primary key references public.clients(id) on delete cascade,
  name text not null default '',
  category text not null default '',
  address text not null default '',
  phone text not null default '',
  hours text not null default '',
  photos integer not null default 0,
  posts integer not null default 0,
  completeness integer not null default 0,
  verified boolean not null default false
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  author text not null,
  rating numeric(2,1) not null check (rating between 0 and 5),
  text text not null default '',
  date date not null,
  replied boolean not null default false
);

create table if not exists public.update_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null check (status in ('pending', 'in_progress', 'done')),
  priority text not null check (priority in ('low', 'medium', 'high')),
  created_at date not null default current_date
);

create table if not exists public.service_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  date date not null,
  type text not null,
  description text not null default '',
  responsible text not null default '',
  status text not null check (status in ('done', 'scheduled'))
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  month text not null,
  amount numeric(12,2) not null default 0,
  status text not null check (status in ('paid', 'pending', 'overdue')),
  paid_at date,
  method text
);

create table if not exists public.performance_metrics (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  label text not null,
  value text not null default '',
  delta text not null default '',
  trend text not null check (trend in ('up', 'down', 'flat')),
  period text not null default to_char(current_date, 'YYYY-MM')
);

create table if not exists public.recommended_actions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  description text not null default '',
  impact text not null check (impact in ('high', 'medium', 'low')),
  done boolean not null default false
);

create table if not exists public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  agency text not null default 'Agência Local',
  email text not null default 'admin@localflow.com',
  phone text not null default '',
  city text not null default '',
  currency text not null default 'BRL',
  timezone text not null default 'America/Campo_Grande',
  date_format text not null default 'DD/MM/AAAA',
  notify_requests boolean not null default true,
  notify_reviews boolean not null default true,
  notify_domains boolean not null default true,
  notify_invoices boolean not null default false
);

create index if not exists reviews_client_id_idx on public.reviews(client_id);
create index if not exists update_requests_client_id_idx on public.update_requests(client_id);
create index if not exists service_entries_client_id_idx on public.service_entries(client_id);
create index if not exists invoices_client_id_idx on public.invoices(client_id);
create index if not exists performance_metrics_client_id_idx on public.performance_metrics(client_id);
create index if not exists recommended_actions_client_id_idx on public.recommended_actions(client_id);

create or replace function public.owns_client(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.clients
    where id = p_client_id and user_id = auth.uid()
  );
$$;

revoke all on function public.owns_client(uuid) from public;
grant execute on function public.owns_client(uuid) to authenticated;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.plans enable row level security;
alter table public.clients enable row level security;
alter table public.client_sites enable row level security;
alter table public.google_profiles enable row level security;
alter table public.reviews enable row level security;
alter table public.update_requests enable row level security;
alter table public.service_entries enable row level security;
alter table public.invoices enable row level security;
alter table public.performance_metrics enable row level security;
alter table public.recommended_actions enable row level security;
alter table public.settings enable row level security;

create policy "own plans" on public.plans for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own clients" on public.clients for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own settings" on public.settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own client sites" on public.client_sites for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own google profiles" on public.google_profiles for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own reviews" on public.reviews for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own update requests" on public.update_requests for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own service entries" on public.service_entries for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own invoices" on public.invoices for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own performance metrics" on public.performance_metrics for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

create policy "own recommended actions" on public.recommended_actions for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

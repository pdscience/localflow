-- Portal do cliente: vínculo client_access, funções de acesso e RLS aditiva (spec §6.1–§6.3).
-- Nenhuma policy existente do gestor é removida ou afrouxada: as policies novas
-- são SELECT-only do cliente (mais o INSERT de solicitação pendente), então a
-- escrita continua exclusiva do gestor via owns_client (0001).

create table if not exists public.client_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists client_access_client_id_idx
  on public.client_access(client_id);

grant select, insert, update, delete on public.client_access to authenticated;
grant select, insert, update, delete on public.client_access to service_role;

alter table public.client_access enable row level security;

-- cliente SELECT só da própria linha; gestor CRUD nas linhas dos próprios clientes
drop policy if exists "select own client access" on public.client_access;
create policy "select own client access" on public.client_access for select to authenticated
  using (public.owns_client(client_id) or user_id = auth.uid());

drop policy if exists "insert own client access" on public.client_access;
create policy "insert own client access" on public.client_access for insert to authenticated
  with check (public.owns_client(client_id));

drop policy if exists "update own client access" on public.client_access;
create policy "update own client access" on public.client_access for update to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

drop policy if exists "delete own client access" on public.client_access;
create policy "delete own client access" on public.client_access for delete to authenticated
  using (public.owns_client(client_id));

create or replace function public.is_client_of(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.client_access
    where user_id = auth.uid() and client_id = p_client_id and active
  );
$$;

revoke all on function public.is_client_of(uuid) from public;
grant execute on function public.is_client_of(uuid) to authenticated;

create or replace function public.can_access_client(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.owns_client(p_client_id) or public.is_client_of(p_client_id);
$$;

revoke all on function public.can_access_client(uuid) from public;
grant execute on function public.can_access_client(uuid) to authenticated;

-- Contato da agência (dono da empresa do chamador) sem expor a linha inteira de
-- settings ao cliente: settings segue sem policy de cliente e a leitura direta
-- pelo portal continua proibida; só agency/phone/email voltam, ou null.
create or replace function public.get_my_agency_contact()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('agency', s.agency, 'phone', s.phone, 'email', s.email)
  from public.client_access ca
  join public.clients c on c.id = ca.client_id
  join public.settings s on s.user_id = c.user_id
  where ca.user_id = auth.uid() and ca.active
  limit 1;
$$;

revoke all on function public.get_my_agency_contact() from public;
grant execute on function public.get_my_agency_contact() to authenticated;

-- SELECT do cliente via vínculo ativo (gestor continua coberto pelas policies de 0001)
drop policy if exists "client select own client" on public.clients;
create policy "client select own client" on public.clients for select to authenticated
  using (public.is_client_of(id));

drop policy if exists "client select own site" on public.client_sites;
create policy "client select own site" on public.client_sites for select to authenticated
  using (public.is_client_of(client_id));

drop policy if exists "client select own google profile" on public.google_profiles;
create policy "client select own google profile" on public.google_profiles for select to authenticated
  using (public.is_client_of(client_id));

drop policy if exists "client select own reviews" on public.reviews;
create policy "client select own reviews" on public.reviews for select to authenticated
  using (public.is_client_of(client_id));

drop policy if exists "client select own invoices" on public.invoices;
create policy "client select own invoices" on public.invoices for select to authenticated
  using (public.is_client_of(client_id));

-- Solicitações: cliente lê as suas e só insere pendente, da própria empresa,
-- declarada como do cliente (sem forjar outro requested_by).
drop policy if exists "client select own requests" on public.update_requests;
create policy "client select own requests" on public.update_requests for select to authenticated
  using (public.is_client_of(client_id));

drop policy if exists "client insert own pending requests" on public.update_requests;
create policy "client insert own pending requests" on public.update_requests for insert to authenticated
  with check (
    public.is_client_of(client_id)
    and status = 'pending'
    and origin = 'client'
    and (requested_by is null or requested_by = auth.uid())
  );

-- Planos: leitura para authenticated (nome do próprio plano no portal);
-- escrita continua só do gestor pela policy de 0001.
drop policy if exists "authenticated select plans" on public.plans;
create policy "authenticated select plans" on public.plans for select to authenticated
  using (true);

-- Sem policy de cliente (intencional): service_entries, performance_metrics,
-- recommended_actions e client_internal_notes seguem só do gestor.

alter table public.plans add column if not exists price_monthly numeric;

update public.plans set price_monthly = case id
  when 'starter' then 197
  when 'pro' then 497
  when 'presence' then 297
  when 'maintenance' then 249
  when 'localpro' then 297
  else null
end;

create table if not exists public.client_internal_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.client_internal_notes (client_id, notes)
select id, notes from public.clients where notes is not null
on conflict (client_id) do nothing;

alter table public.clients drop column if exists notes;

grant select, insert, update, delete on public.client_internal_notes to authenticated;

alter table public.client_internal_notes enable row level security;

create policy "own client internal notes" on public.client_internal_notes for all to authenticated
  using (public.owns_client(client_id)) with check (public.owns_client(client_id));

alter table public.update_requests
  add column if not exists origin text not null default 'manager' check (origin in ('manager', 'client', 'system')),
  add column if not exists requested_by uuid references auth.users(id) on delete set null;

update public.update_requests set origin = 'manager' where origin is null;

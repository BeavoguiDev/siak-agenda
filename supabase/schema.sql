-- SIAK Agenda : exécuter une fois dans le SQL Editor du projet Supabase.
-- Aucune donnée de démonstration n'est ajoutée à l'agenda partagé.
begin;
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;

create table if not exists public.team_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 150),
  can_edit boolean not null default false
);
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('person', 'equipment')),
  name text not null check (length(trim(name)) between 1 and 150),
  detail text not null default '' check (length(detail) <= 250),
  active boolean not null default true
);
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 150),
  location text not null check (length(trim(location)) between 1 and 250),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  category text not null check (category in ('conference', 'formation', 'reunion', 'ceremonie', 'autre')),
  status text not null default 'confirmed' check (status in ('confirmed', 'draft', 'cancelled')),
  -- Montant total facturé au client pour l'événement (clé cost conservée).
  cost numeric(15, 2) not null default 0 check (cost >= 0 and cost <= 999999999999 and cost = trunc(cost)),
  people_ids uuid[] not null default '{}',
  equipment_ids uuid[] not null default '{}',
  notes text not null default '' check (length(notes) <= 5000),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint valid_interval check (isfinite(starts_at) and isfinite(ends_at) and ends_at > starts_at),
  constraint full_days check (not all_day or ((starts_at at time zone 'UTC')::time = time '00:00' and (ends_at at time zone 'UTC')::time = time '00:00'))
);
create index if not exists events_starts_at_idx on public.events(starts_at);

-- Les réservations sont maintenues par un déclencheur transactionnel.
-- La contrainte EXCLUDE protège aussi contre deux réservations simultanées.
create table if not exists public.bookings (
  event_id uuid not null references public.events(id) on delete cascade,
  resource_id uuid not null references public.resources(id),
  period tstzrange not null,
  primary key (event_id, resource_id),
  constraint no_double_booking exclude using gist (resource_id with =, period with &&)
);

create or replace function public.is_team_member()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.team_members where user_id = (select auth.uid())); $$;
create or replace function public.can_edit_agenda()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.team_members where user_id = (select auth.uid()) and can_edit); $$;
revoke all on function public.is_team_member() from public, anon;
revoke all on function public.can_edit_agenda() from public, anon;
grant execute on function public.is_team_member(), public.can_edit_agenda() to authenticated;

create or replace function public.stamp_event()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  else
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;
create or replace function public.sync_event_bookings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare previous_people uuid[] := '{}'; previous_equipment uuid[] := '{}';
begin
  if tg_op = 'UPDATE' then
    previous_people := old.people_ids;
    previous_equipment := old.equipment_ids;
  end if;
  if cardinality(new.people_ids) <> (select count(distinct t.id) from unnest(new.people_ids) as t(id))
     or cardinality(new.equipment_ids) <> (select count(distinct t.id) from unnest(new.equipment_ids) as t(id)) then
    raise exception 'Les ressources doivent être uniques et non nulles.';
  end if;
  if exists (
    select 1 from unnest(new.people_ids) as t(id)
    where not exists (select 1 from public.resources r where r.id = t.id and r.kind = 'person' and (r.active or r.id = any(previous_people)))
  ) or exists (
    select 1 from unnest(new.equipment_ids) as t(id)
    where not exists (select 1 from public.resources r where r.id = t.id and r.kind = 'equipment' and (r.active or r.id = any(previous_equipment)))
  ) then
    raise exception 'Une ressource n’existe plus, est archivée ou a un type incorrect.';
  end if;
  delete from public.bookings where event_id = new.id;
  if new.status = 'confirmed' then
    insert into public.bookings(event_id, resource_id, period)
    select new.id, t.id,, tstzrange(new.starts_at, new.ends_at, '[)')
    from unnest(new.people_ids || new.equipment_ids) as t(id)
    order by t.id;
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_event(), public.sync_event_bookings() from public, anon, authenticated;
drop trigger if exists stamp_event_trigger on public.events;
create trigger stamp_event_trigger before insert or update on public.events for each row execute function public.stamp_event();
drop trigger if exists sync_event_bookings_trigger on public.events;
create trigger sync_event_bookings_trigger after insert or update on public.events for each row execute function public.sync_event_bookings();

alter table public.team_members enable row level security;
alter table public.events enable row level security;
alter table public.resources enable row level security;
alter table public.bookings enable row level security;

revoke all on public.team_members, public.events, public.resources, public.bookings from anon, authenticated;
grant select on public.team_members to authenticated;
grant select, delete on public.events to authenticated;
grant insert (id, name, location, starts_at, ends_at, all_day, category, status, cost, people_ids, equipment_ids, notes) on public.events to authenticated;
grant update (name, location, starts_at, ends_at, all_day, category, status, cost, people_ids, equipment_ids, notes) on public.events to authenticated;
grant select, insert, update on public.resources to authenticated;

drop policy if exists member_self on public.team_members;
create policy member_self on public.team_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated using ((select public.is_team_member()));
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated with check ((select public.can_edit_agenda()));
drop policy if exists events_update on public.events;
create policy events_update on public.events for update to authenticated using ((select public.can_edit_agenda())) with check ((select public.can_edit_agenda()));
drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated using ((select public.can_edit_agenda()));
drop policy if exists resources_read on public.resources;
create policy resources_read on public.resources for select to authenticated using ((select public.is_team_member()));
drop policy if exists resources_insert on public.resources;
create policy resources_insert on public.resources for insert to authenticated with check ((select public.can_edit_agenda()));
drop policy if exists resources_update on public.resources;
create policy resources_update on public.resources for update to authenticated using ((select public.can_edit_agenda())) with check ((select public.can_edit_agenda()));
-- Aucun accès direct aux réservations ni aucun droit client pour créer des membres.
commit;

-- APRÈS avoir créé un compte dans Authentication > Users > Add user :
-- Décommenter, adapter l'e-mail et exécuter séparément :
-- insert into public.team_members (user_id, display_name, can_edit)
-- select id, 'Votre prénom et nom', true from auth.users where lower(email) = lower('vous@exemple.com')
-- on conflict (user_id) do update set display_name = excluded.display_name, can_edit = excluded.can_edit;
-- true = gestion ; false = consultation.

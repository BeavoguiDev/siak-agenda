-- Migration sans suppression des événements, ressources ou comptes existants.
begin;
alter table public.team_members add column if not exists is_admin boolean not null default false;
alter table public.team_members add column if not exists active boolean not null default true;
alter table public.team_members add column if not exists updated_at timestamptz not null default clock_timestamp();

create or replace function public.is_team_member() returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.team_members where user_id = (select auth.uid()) and active); $$;
create or replace function public.can_edit_agenda() returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.team_members where user_id = (select auth.uid()) and active and can_edit); $$;
create or replace function public.is_agenda_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.team_members where user_id = (select auth.uid()) and active and is_admin); $$;
revoke all on function public.is_agenda_admin() from public, anon;
grant execute on function public.is_agenda_admin() to authenticated;

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'SIAK Agenda' check (length(trim(app_name)) between 1 and 80),
  organization text not null default 'SIAK Multi Services' check (length(trim(organization)) between 1 and 150),
  currency text not null default 'GNF' check (currency in ('GNF','XOF','EUR','USD')),
  refresh_seconds integer not null default 30 check (refresh_seconds in (30,60,120)),
  updated_at timestamptz not null default clock_timestamp()
);
insert into public.app_settings(id) values(true) on conflict do nothing;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to authenticated using ((select public.is_team_member()));

create or replace function public.save_agenda_settings(p_name text, p_organization text, p_currency text, p_refresh integer, p_version timestamptz)
returns public.app_settings language plpgsql security definer set search_path = '' as $$
declare result public.app_settings;
begin
  if not public.is_agenda_admin() then raise exception 'Action réservée aux administrateurs.' using errcode='42501'; end if;
  update public.app_settings set app_name=trim(p_name), organization=trim(p_organization), currency=p_currency,
    refresh_seconds=p_refresh, updated_at=clock_timestamp() where id and updated_at=p_version returning * into result;
  if not found then raise exception 'Les paramètres ont changé. Rechargez la fenêtre.'; end if;
  return result;
end; $$;

create or replace function public.list_agenda_users()
returns table(user_id uuid, display_name text, email text, can_edit boolean, is_admin boolean, active boolean, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_agenda_admin() then raise exception 'Action réservée aux administrateurs.' using errcode='42501'; end if;
  return query select m.user_id,m.display_name,u.email::text,m.can_edit,m.is_admin,m.active,m.updated_at
    from public.team_members m join auth.users u on u.id=m.user_id order by lower(m.display_name);
end; $$;

create or replace function public.save_agenda_user(p_id uuid, p_name text, p_role text, p_active boolean, p_version timestamptz default null)
returns public.team_members language plpgsql security definer set search_path = '' as $$
declare previous public.team_members; result public.team_members;
begin
  -- Sérialise les changements et empêche deux administrateurs de retirer simultanément le dernier accès.
  lock table public.team_members in share row exclusive mode;
  if not public.is_agenda_admin() then raise exception 'Action réservée aux administrateurs.' using errcode='42501'; end if;
  if p_role not in ('admin','editor','viewer') or p_active is null or length(trim(p_name)) not between 1 and 150 then
    raise exception 'Vérifiez le nom et le rôle.';
  end if;
  select * into previous from public.team_members where user_id=p_id;
  if found then
    if p_version is distinct from previous.updated_at then raise exception 'Ce compte a changé. Rechargez la liste.'; end if;
    if previous.is_admin and previous.active and (p_role <> 'admin' or not p_active)
      and (select count(*) from public.team_members where active and is_admin) <= 1 then
      raise exception 'Conservez au moins un administrateur actif.';
    end if;
  elsif p_version is not null then raise exception 'Compte introuvable.';
  end if;
  insert into public.team_members(user_id,display_name,can_edit,is_admin,active,updated_at)
    values(p_id,trim(p_name),p_role<>'viewer',p_role='admin',p_active,clock_timestamp())
    on conflict(user_id) do update set display_name=excluded.display_name,can_edit=excluded.can_edit,
      is_admin=excluded.is_admin,active=excluded.active,updated_at=excluded.updated_at returning * into result;
  return result;
end; $$;

create or replace function public.save_my_agenda_profile(p_name text)
returns public.team_members language plpgsql security definer set search_path = '' as $$
declare result public.team_members;
begin
  if not public.is_team_member() then raise exception 'Accès refusé.' using errcode='42501'; end if;
  if length(trim(p_name)) not between 1 and 150 then raise exception 'Nom invalide.'; end if;
  update public.team_members set display_name=trim(p_name),updated_at=clock_timestamp()
    where user_id=(select auth.uid()) returning * into result;
  return result;
end; $$;

revoke all on function public.save_agenda_settings(text,text,text,integer,timestamptz), public.list_agenda_users(),
  public.save_agenda_user(uuid,text,text,boolean,timestamptz),public.save_my_agenda_profile(text) from public, anon;
grant execute on function public.save_agenda_settings(text,text,text,integer,timestamptz), public.list_agenda_users(),
  public.save_agenda_user(uuid,text,text,boolean,timestamptz),public.save_my_agenda_profile(text) to authenticated;
-- Les clients ne reçoivent aucun droit d’écriture directe sur team_members.
commit;

-- Première activation : après validation du propriétaire, utiliser l’e-mail EXACT du compte existant.
-- update public.team_members set is_admin=true,can_edit=true,active=true,updated_at=clock_timestamp()
-- where user_id=(select id from auth.users where lower(email)=lower('EMAIL_ADMIN_A_REMPLACER'));

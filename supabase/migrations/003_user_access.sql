-- Supprime uniquement l’accès à l’équipe. Le compte Auth et les événements sont conservés.
begin;
create or replace function public.delete_agenda_user(p_id uuid, p_version timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.team_members;
begin
  lock table public.team_members in share row exclusive mode;
  if not public.is_agenda_admin() then raise exception 'Action réservée aux administrateurs.' using errcode='42501'; end if;
  select * into previous from public.team_members where user_id=p_id;
  if not found then raise exception 'Compte introuvable. Rechargez la liste.'; end if;
  if p_version is distinct from previous.updated_at then raise exception 'Ce compte a changé. Rechargez la liste.'; end if;
  if previous.is_admin and previous.active and (select count(*) from public.team_members where active and is_admin) <= 1 then
    raise exception 'Conservez au moins un administrateur actif.';
  end if;
  if p_id=(select auth.uid()) then raise exception 'Vous ne pouvez pas supprimer votre propre accès.'; end if;
  delete from public.team_members where user_id=p_id;
end; $$;
revoke all on function public.delete_agenda_user(uuid,timestamptz) from public, anon;
grant execute on function public.delete_agenda_user(uuid,timestamptz) to authenticated;
commit;

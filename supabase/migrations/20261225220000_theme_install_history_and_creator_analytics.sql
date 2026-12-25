-- Seller theme install history, safe restore and privacy-preserving creator analytics.
-- Staged only: this migration is not applied to any live Supabase project.

create table if not exists public.seller_store_theme_install_history (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 theme_id uuid,
 theme_version_id uuid,
 theme_title text not null default 'Marketplace theme',
 version_label text not null default '',
 action text not null check(action in ('installed','updated','removed')),
 actor_user_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_theme_history_recent
 on public.seller_store_theme_install_history(store_id,created_at desc);
alter table public.seller_store_theme_install_history enable row level security;
revoke all on public.seller_store_theme_install_history from public,anon,authenticated;
grant select on public.seller_store_theme_install_history to authenticated;
grant all on public.seller_store_theme_install_history to service_role;
create policy "Store members read theme install history"
 on public.seller_store_theme_install_history for select to authenticated
 using((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

create or replace function public.capture_seller_store_theme_install_history()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 v_store_id uuid;
 v_theme_id uuid;
 v_version_id uuid;
 v_actor uuid:=auth.uid();
 v_action text;
 v_title text:='Marketplace theme';
 v_version text:='';
begin
 if TG_OP='DELETE' then
  v_store_id:=old.store_id; v_theme_id:=old.theme_id; v_version_id:=old.theme_version_id;
  v_action:='removed';
 elsif TG_OP='UPDATE' then
  if old.theme_id is not distinct from new.theme_id and old.theme_version_id is not distinct from new.theme_version_id then
   return new;
  end if;
  -- Preserve the state being replaced so it can be restored later.
  v_store_id:=old.store_id; v_theme_id:=old.theme_id; v_version_id:=old.theme_version_id;
  v_action:='updated';
 else
  v_store_id:=new.store_id; v_theme_id:=new.theme_id; v_version_id:=new.theme_version_id;
  v_action:='installed';
 end if;
 -- Store deletion cascades must not attempt to write a history row back to the deleted parent.
 if not exists(select 1 from public.seller_stores s where s.id=v_store_id) then
  if TG_OP='DELETE' then return old; end if;
  return new;
 end if;
 select t.title,v.version into v_title,v_version
 from public.marketplace_themes t
 join public.marketplace_theme_versions v on v.theme_id=t.id
 where t.id=v_theme_id and v.id=v_version_id;
 insert into public.seller_store_theme_install_history(store_id,theme_id,theme_version_id,theme_title,version_label,action,actor_user_id)
 values(v_store_id,v_theme_id,v_version_id,coalesce(v_title,'Marketplace theme'),coalesce(v_version,''),v_action,v_actor);
 if TG_OP='DELETE' then return old; end if;
 return new;
end; $$;

drop trigger if exists seller_store_theme_install_history_capture on public.seller_store_theme_installs;
create trigger seller_store_theme_install_history_capture
 after insert or update or delete on public.seller_store_theme_installs
 for each row execute function public.capture_seller_store_theme_install_history();

create or replace function public.restore_seller_store_theme_install(p_history_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();
 v_backup public.seller_store_theme_install_history%rowtype;
 v_result jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_history_id is null then raise exception 'A theme backup is required' using errcode='22023'; end if;
 select h.* into v_backup
 from public.seller_store_theme_install_history h
 join public.seller_store_memberships m on m.store_id=h.store_id
 where h.id=p_history_id and m.user_id=v_actor and m.is_active
 and m.role in('owner','manager','designer')
 for update of h;
 if not found then raise exception 'Theme backup not found or design access is unavailable' using errcode='42501'; end if;
 if v_backup.theme_id is null or v_backup.theme_version_id is null then
  raise exception 'This history entry records a removal and cannot be restored as a theme' using errcode='22023';
 end if;
 v_result:=public.install_seller_store_theme(v_backup.store_id,v_backup.theme_id,v_backup.theme_version_id);
 return jsonb_build_object('success',true,'store_id',v_backup.store_id,'theme_id',v_backup.theme_id,
  'version_id',v_backup.theme_version_id,'restored_from',p_history_id);
end; $$;

create or replace function public.get_my_marketplace_theme_analytics()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_themes jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'theme_id',t.id,
  'title',t.title,
  'slug',t.slug,
  'status',t.status,
  'submissions_total',(select count(*) from public.marketplace_theme_submissions s where s.theme_id=t.id and s.creator_user_id=v_actor),
  'submissions_pending',(select count(*) from public.marketplace_theme_submissions s where s.theme_id=t.id and s.creator_user_id=v_actor and s.status='pending'),
  'submissions_approved',(select count(*) from public.marketplace_theme_submissions s where s.theme_id=t.id and s.creator_user_id=v_actor and s.status='approved'),
  'submissions_rejected',(select count(*) from public.marketplace_theme_submissions s where s.theme_id=t.id and s.creator_user_id=v_actor and s.status='rejected'),
  'published_releases',(select count(*) from public.marketplace_theme_versions v where v.theme_id=t.id and v.status='published'),
  'active_installs',(select count(*) from public.seller_store_theme_installs i where i.theme_id=t.id),
  'install_events',(select count(*) from public.seller_store_theme_install_history h where h.theme_id=t.id and h.action in('installed','updated'))
 )),'[]'::jsonb) into v_themes
 from public.marketplace_themes t where t.publisher_user_id=v_actor;
 return jsonb_build_object('generated_at',now(),'themes',v_themes);
end; $$;

revoke all on function public.capture_seller_store_theme_install_history() from public,anon,authenticated;
revoke all on function public.restore_seller_store_theme_install(uuid) from public,anon;
revoke all on function public.get_my_marketplace_theme_analytics() from public,anon;
grant execute on function public.restore_seller_store_theme_install(uuid) to authenticated;
grant execute on function public.get_my_marketplace_theme_analytics() to authenticated;
comment on table public.seller_store_theme_install_history is 'Store-scoped theme installation snapshots for audit and owner-controlled restore.';
comment on function public.get_my_marketplace_theme_analytics() is 'Returns aggregate-only analytics for the authenticated theme creator; no store or customer identifiers.';

-- Curated theme catalogue and tenant-safe installation foundation.
-- No theme assets or paid listings are seeded; this migration is staged only.
create table if not exists public.marketplace_themes (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique,
 title text not null,
 description text not null default '',
 category text not null,
 publisher_user_id uuid references auth.users(id) on delete set null,
 status text not null default 'draft' check(status in ('draft','published','archived')),
 current_version_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(char_length(title) between 2 and 100),
 check(char_length(slug) between 3 and 80),
 check(char_length(description)<=2000)
);
create table if not exists public.marketplace_theme_versions (
 id uuid primary key default gen_random_uuid(),
 theme_id uuid not null references public.marketplace_themes(id) on delete cascade,
 version text not null,
 manifest jsonb not null,
 changelog text not null default '',
 compatibility_min integer not null default 1,
 compatibility_max integer not null default 1,
 status text not null default 'draft' check(status in ('draft','published','rejected','archived')),
 checksum text,
 created_at timestamptz not null default now(),
 unique(theme_id,version),
 check(compatibility_min>=1 and compatibility_max>=compatibility_min),
 check(octet_length(manifest::text)<=65536),
 check(char_length(changelog)<=4000)
);
alter table public.marketplace_themes add constraint marketplace_themes_current_version_fk
 foreign key(current_version_id) references public.marketplace_theme_versions(id) on delete set null;
create table if not exists public.seller_store_theme_installs (
 store_id uuid primary key references public.seller_stores(id) on delete cascade,
 theme_id uuid not null references public.marketplace_themes(id) on delete restrict,
 theme_version_id uuid not null references public.marketplace_theme_versions(id) on delete restrict,
 settings jsonb not null default '{}'::jsonb,
 installed_by uuid not null references auth.users(id) on delete restrict,
 installed_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(octet_length(settings::text)<=8192)
);
alter table public.marketplace_themes enable row level security;
alter table public.marketplace_theme_versions enable row level security;
alter table public.seller_store_theme_installs enable row level security;
revoke all on public.marketplace_themes,public.marketplace_theme_versions,public.seller_store_theme_installs from public,anon,authenticated;
grant select on public.marketplace_themes,public.marketplace_theme_versions to anon,authenticated;
grant select on public.seller_store_theme_installs to authenticated;
grant all on public.marketplace_themes,public.marketplace_theme_versions,public.seller_store_theme_installs to service_role;
create policy "Public reads published themes" on public.marketplace_themes for select to anon,authenticated using(status='published');
create policy "Public reads published theme versions" on public.marketplace_theme_versions for select to anon,authenticated using(status='published' and exists(select 1 from public.marketplace_themes t where t.id=theme_id and t.status='published'));
create policy "Store members read installed theme" on public.seller_store_theme_installs for select to authenticated using((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));
create or replace function public.install_seller_store_theme(p_store_id uuid,p_theme_id uuid,p_version_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_manifest jsonb; v_theme_status text; v_version_status text; v_min integer; v_max integer; v_title text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null or p_theme_id is null or p_version_id is null then raise exception 'Store, theme and version are required' using errcode='22023'; end if;
 if not exists(select 1 from public.seller_stores s where s.id=p_store_id and s.status not in('suspended','archived')) then raise exception 'Store is unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in('owner','manager','designer')) then raise exception 'Active owner, manager or designer access is required' using errcode='42501'; end if;
 select t.status,t.title,v.status,v.manifest,v.compatibility_min,v.compatibility_max
 into v_theme_status,v_title,v_version_status,v_manifest,v_min,v_max
 from public.marketplace_themes t join public.marketplace_theme_versions v on v.theme_id=t.id
 where t.id=p_theme_id and v.id=p_version_id;
 if not found or v_theme_status<>'published' or v_version_status<>'published' then raise exception 'Only published themes and versions can be installed' using errcode='55000'; end if;
 if v_min>1 or v_max<1 then raise exception 'Theme version is not compatible with the current storefront engine' using errcode='22023'; end if;
 if pg_catalog.jsonb_typeof(v_manifest)<>'object' or coalesce(v_manifest->>'schema_version','')<>'1'
   or pg_catalog.jsonb_typeof(v_manifest->'sections')<>'array'
   or pg_catalog.jsonb_array_length(v_manifest->'sections')>40 then
   raise exception 'Theme manifest is invalid' using errcode='22023';
 end if;
 if exists(select 1 from pg_catalog.jsonb_array_elements(v_manifest->'sections') as section(value)
   where coalesce(value->>'kind','') not in('hero','text','products','banner')
   or coalesce(value->>'title','')='' or pg_catalog.char_length(value->>'title')>100
   or pg_catalog.char_length(coalesce(value->>'body',''))>500
   or value ? 'script' or value ? 'html' or value ? 'sql') then
   raise exception 'Theme contains unsupported or executable content' using errcode='22023';
 end if;
 insert into public.seller_store_theme_installs(store_id,theme_id,theme_version_id,installed_by)
 values(p_store_id,p_theme_id,p_version_id,v_actor)
 on conflict(store_id) do update set theme_id=excluded.theme_id,theme_version_id=excluded.theme_version_id,
 installed_by=excluded.installed_by,installed_at=now(),updated_at=now(),settings='{}'::jsonb;
 insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
 values(p_store_id,v_actor,'theme_installed',jsonb_build_object('theme_id',p_theme_id,'version_id',p_version_id,'title',v_title));
 return jsonb_build_object('success',true,'store_id',p_store_id,'theme_id',p_theme_id,'version_id',p_version_id);
end; $$;
create or replace function public.remove_seller_store_theme(p_store_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in('owner','manager','designer')) then raise exception 'Active store design access is required' using errcode='42501'; end if;
 delete from public.seller_store_theme_installs where store_id=p_store_id;
 insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata) values(p_store_id,v_actor,'theme_removed','{}'::jsonb);
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
alter table public.seller_store_events drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events add constraint seller_store_events_event_type_check check(event_type in(
 'store_created','store_status_changed','member_invited','invitation_accepted','invitation_revoked','member_revoked',
 'member_role_changed','ownership_transferred','slug_changed','storefront_draft_saved','storefront_published',
 'storefront_version_restored','product_draft_saved','product_published','collection_draft_saved','collection_published',
 'theme_installed','theme_removed'
));
revoke all on function public.install_seller_store_theme(uuid,uuid,uuid) from public,anon;
revoke all on function public.remove_seller_store_theme(uuid) from public,anon;
grant execute on function public.install_seller_store_theme(uuid,uuid,uuid) to authenticated;
grant execute on function public.remove_seller_store_theme(uuid) to authenticated;
comment on table public.marketplace_themes is 'Curated declarative themes; executable theme code is never stored or run.';
comment on table public.seller_store_theme_installs is 'One active theme installation per seller store, scoped by store membership.';

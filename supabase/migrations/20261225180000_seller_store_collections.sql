-- Seller product collections with isolated draft and published snapshots.
-- Staged only; not applied to the live Supabase project.
create table if not exists public.seller_store_collections (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 title text not null,
 slug text not null,
 description text not null default '',
 product_ids uuid[] not null default '{}',
 published_title text,
 published_slug text,
 published_description text,
 published_product_ids uuid[] not null default '{}',
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 check(char_length(title) between 2 and 80),
 check(char_length(slug) between 3 and 80),
 check(char_length(description)<=1000),
 check(cardinality(product_ids)<=250),
 check(cardinality(published_product_ids)<=250)
);
create unique index if not exists seller_store_collections_slug_uidx
 on public.seller_store_collections(store_id,lower(slug)) where status<>'archived';
create index if not exists seller_store_collections_public_idx
 on public.seller_store_collections(store_id,status,updated_at desc);
alter table public.seller_store_collections enable row level security;
revoke all on public.seller_store_collections from public,anon,authenticated;
grant select on public.seller_store_collections to authenticated;
grant select(id,store_id,published_title,published_slug,published_description,published_product_ids,published_at)
 on public.seller_store_collections to anon;
grant all on public.seller_store_collections to service_role;
create policy "Store members read their collections" on public.seller_store_collections
 for select to authenticated using((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));
create policy "Visitors read published seller collections" on public.seller_store_collections
 for select to anon,authenticated using(status='published' and exists(
  select 1 from public.seller_stores s where s.id=store_id and s.status='published'
 ));
alter table public.seller_store_events
 drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
 add constraint seller_store_events_event_type_check check(event_type in(
  'store_created','store_status_changed','member_invited','invitation_accepted',
  'invitation_revoked','member_revoked','member_role_changed','ownership_transferred',
  'slug_changed','storefront_draft_saved','storefront_published','storefront_version_restored',
  'product_draft_saved','product_published','collection_draft_saved','collection_published'
 ));
create or replace function public.save_seller_store_collection(
 p_store_id uuid,p_collection_id uuid,p_title text,p_slug text,p_description text,p_product_ids uuid[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_title text:=btrim(coalesce(p_title,'')); v_slug text:=lower(btrim(coalesce(p_slug,''))); v_description text:=coalesce(p_description,''); v_ids uuid[]:=coalesce(p_product_ids,'{}'::uuid[]);
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null or char_length(v_title) not between 2 and 80 or char_length(v_slug) not between 3 and 80 or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_description)>1000 or cardinality(v_ids)>250 then raise exception 'Collection details are invalid' using errcode='22023'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in('owner','manager','catalog_editor')) then raise exception 'Active catalogue editor access is required' using errcode='42501'; end if;
 if exists(select 1 from unnest(v_ids) x where not exists(select 1 from public.seller_store_products p where p.id=x and p.store_id=p_store_id and p.status<>'archived')) then raise exception 'Every selected product must belong to this store and not be archived' using errcode='22023'; end if;
 if p_collection_id is null then
  insert into public.seller_store_collections(store_id,title,slug,description,product_ids,created_by) values(p_store_id,v_title,v_slug,v_description,v_ids,v_actor) returning id into v_id;
 else
  update public.seller_store_collections set title=v_title,slug=v_slug,description=v_description,product_ids=v_ids,updated_at=now()
  where id=p_collection_id and store_id=p_store_id and status<>'archived' returning id into v_id;
  if v_id is null then raise exception 'Collection not found or archived' using errcode='P0002'; end if;
 end if;
 insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata) values(p_store_id,v_actor,'collection_draft_saved',jsonb_build_object('collection_id',v_id));
 return jsonb_build_object('success',true,'collection_id',v_id);
exception when unique_violation then raise exception 'This collection URL is already used in this store' using errcode='23505';
end; $$;
create or replace function public.publish_seller_store_collection(p_store_id uuid,p_collection_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if not exists(select 1 from public.seller_stores s where s.id=p_store_id and s.status='published') then raise exception 'Store approval is required before publishing collections' using errcode='55000'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in('owner','manager')) then raise exception 'Only the active owner or manager can publish collections' using errcode='42501'; end if;
 update public.seller_store_collections c set published_title=c.title,published_slug=c.slug,published_description=c.description,
 published_product_ids=coalesce((select array_agg(p.id) from public.seller_store_products p where p.store_id=p_store_id and p.status='published' and p.id=any(c.product_ids)),'{}'::uuid[]),
 status='published',published_at=now(),updated_at=now()
 where c.id=p_collection_id and c.store_id=p_store_id and c.status<>'archived';
 if not found then raise exception 'Collection not found or archived' using errcode='P0002'; end if;
 insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata) values(p_store_id,v_actor,'collection_published',jsonb_build_object('collection_id',p_collection_id));
 return jsonb_build_object('success',true,'collection_id',p_collection_id,'status','published');
end; $$;
revoke all on function public.save_seller_store_collection(uuid,uuid,text,text,text,uuid[]) from public,anon;
revoke all on function public.publish_seller_store_collection(uuid,uuid) from public,anon;
grant execute on function public.save_seller_store_collection(uuid,uuid,text,text,text,uuid[]) to authenticated;
grant execute on function public.publish_seller_store_collection(uuid,uuid) to authenticated;
comment on table public.seller_store_collections is 'Seller-owned collections with separate draft and published product snapshots.';

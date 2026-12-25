-- Multi-page seller storefront foundation. Pages publish independently from the home storefront.
create table if not exists public.seller_storefront_pages(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 slug text not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 64),
 title text not null check(char_length(btrim(title)) between 2 and 100),
 meta_description text not null default '' check(char_length(meta_description)<=160),
 content jsonb not null default '{"sections":[]}'::jsonb,
 status text not null default 'draft' check(status in('draft','published','archived')),
 sort_order integer not null default 0 check(sort_order between 0 and 10000),
 created_by uuid not null references auth.users(id) on delete restrict,
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 unique(store_id,slug),
 check(octet_length(content::text)<=32768)
);
create index if not exists seller_storefront_pages_public_idx on public.seller_storefront_pages(store_id,status,sort_order,slug);
alter table public.seller_storefront_pages enable row level security;
revoke all on public.seller_storefront_pages from public,anon,authenticated;
grant select on public.seller_storefront_pages to authenticated;
grant select on public.seller_storefront_pages to anon;
grant all on public.seller_storefront_pages to service_role;
create policy "Public can read published seller pages" on public.seller_storefront_pages
 for select to anon,authenticated using(status='published' and exists(select 1 from public.seller_stores s where s.id=store_id and s.status='published'));
create policy "Store team can read own seller pages" on public.seller_storefront_pages
 for select to authenticated using((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));
create or replace function public.save_seller_storefront_page(p_store_id uuid,p_page_id uuid,p_slug text,p_title text,p_description text,p_content jsonb,p_sort_order integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;v_section jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) not between 2 and 64
 or char_length(btrim(coalesce(p_title,''))) not between 2 and 100 or char_length(coalesce(p_description,''))>160
 or p_sort_order is null or p_sort_order not between 0 and 10000 or coalesce(pg_catalog.jsonb_typeof(p_content),'')<>'object'
 or coalesce(pg_catalog.jsonb_typeof(p_content->'sections'),'')<>'array'
 or coalesce(pg_catalog.jsonb_array_length(p_content->'sections'),0) not between 1 and 20
 or octet_length(p_content::text)>32768 then raise exception 'Page fields or content are invalid' using errcode='22023';end if;
 for v_section in select value from pg_catalog.jsonb_array_elements(p_content->'sections') as x(value) loop
  if pg_catalog.jsonb_typeof(v_section)<>'object' or coalesce(v_section->>'kind','') not in('text','hero','faq','banner')
  or char_length(btrim(coalesce(v_section->>'title',''))) not between 1 and 100
  or char_length(coalesce(v_section->>'body',''))>3000
  or v_section?'html' or v_section?'script' or v_section?'sql' then raise exception 'A page section contains unsupported or unsafe content' using errcode='22023';end if;
 end loop;
 if not exists(select 1 from public.seller_store_memberships m join public.seller_stores s on s.id=m.store_id
  where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in('owner','manager','designer') and s.status not in('suspended','archived')) then
  raise exception 'Active store editor access is required' using errcode='42501';end if;
 if p_page_id is null then
  insert into public.seller_storefront_pages(store_id,slug,title,meta_description,content,sort_order,created_by)
  values(p_store_id,p_slug,p_title,p_description,p_content,p_sort_order,v_actor) returning id into v_id;
 else
  update public.seller_storefront_pages set slug=p_slug,title=p_title,meta_description=p_description,content=p_content,sort_order=p_sort_order,status='draft',published_at=null,updated_at=now()
  where id=p_page_id and store_id=p_store_id returning id into v_id;
  if not found then raise exception 'Store page not found' using errcode='P0002';end if;
 end if;
 return jsonb_build_object('success',true,'page_id',v_id,'status','draft');
end;$$;
create or replace function public.publish_seller_storefront_page(p_store_id uuid,p_page_id uuid,p_publish boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Active owner or manager access is required to publish pages' using errcode='42501';end if;
 update public.seller_storefront_pages set status=case when p_publish then 'published' else 'draft' end,
 published_at=case when p_publish then now() else null end,updated_at=now()
 where id=p_page_id and store_id=p_store_id and status<>'archived' returning status into v_status;
 if not found then raise exception 'Store page not found or archived' using errcode='P0002';end if;
 return jsonb_build_object('success',true,'page_id',p_page_id,'status',v_status);
end;$$;
revoke all on function public.save_seller_storefront_page(uuid,uuid,text,text,text,jsonb,integer) from public,anon;
revoke all on function public.publish_seller_storefront_page(uuid,uuid,boolean) from public,anon;
grant execute on function public.save_seller_storefront_page(uuid,uuid,text,text,text,jsonb,integer) to authenticated;
grant execute on function public.publish_seller_storefront_page(uuid,uuid,boolean) to authenticated;

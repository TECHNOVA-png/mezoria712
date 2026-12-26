-- Store-scoped customer notes and tags. Writes are restricted to owners and managers.
create table if not exists public.seller_store_customer_profiles(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 customer_email_key text not null check(char_length(customer_email_key) between 3 and 254),
 currency text not null check(currency in('PKR','USD')),
 notes text not null default '' check(char_length(notes)<=2000),
 tags text[] not null default '{}' check(cardinality(tags)<=10),
 updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(store_id,customer_email_key,currency)
);
create index if not exists seller_store_customer_profiles_store_idx
 on public.seller_store_customer_profiles(store_id,updated_at desc);
alter table public.seller_store_customer_profiles enable row level security;
revoke all on public.seller_store_customer_profiles from public,anon,authenticated;
grant select on public.seller_store_customer_profiles to authenticated;
grant all on public.seller_store_customer_profiles to service_role;
create policy "Authorized store team reads customer profiles"
 on public.seller_store_customer_profiles for select to authenticated using(
  exists(select 1 from public.seller_store_memberships m
   where m.store_id=seller_store_customer_profiles.store_id and m.user_id=(select auth.uid())
    and m.is_active=true and m.role in('owner','manager','support_readonly','analyst'))
 );
create or replace function public.save_seller_store_customer_profile(
 p_store_id uuid,p_customer_email text,p_currency text,p_notes text,p_tags text[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_email text:=lower(btrim(coalesce(p_customer_email,'')));v_tags text[];v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or v_email!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  or p_currency not in('PKR','USD') or p_notes is null or char_length(p_notes)>2000
  or coalesce(cardinality(p_tags),0)>10 then
  raise exception 'Invalid customer notes or tags' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
  and m.user_id=auth.uid() and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Owner or manager access is required to edit customer profiles' using errcode='42501';end if;
 select coalesce(array_agg(tag order by tag),'{}'::text[]) into v_tags from(
  select distinct btrim(x) as tag from unnest(coalesce(p_tags,'{}'::text[])) x
  where btrim(x)<>'' and char_length(btrim(x))<=32
 ) cleaned;
 if cardinality(v_tags)>10 or exists(select 1 from unnest(coalesce(p_tags,'{}'::text[])) x where char_length(btrim(x))>32) then
  raise exception 'Use up to 10 tags, each no longer than 32 characters' using errcode='22023';end if;
 insert into public.seller_store_customer_profiles(store_id,customer_email_key,currency,notes,tags,updated_by)
 values(p_store_id,v_email,p_currency,btrim(p_notes),v_tags,auth.uid())
 on conflict(store_id,customer_email_key,currency) do update
 set notes=excluded.notes,tags=excluded.tags,updated_by=excluded.updated_by,updated_at=now()
 returning id into v_id;
 return jsonb_build_object('success',true,'profile_id',v_id);
end;$$;
revoke all on function public.save_seller_store_customer_profile(uuid,text,text,text,text[]) from public,anon;
grant execute on function public.save_seller_store_customer_profile(uuid,text,text,text,text[]) to authenticated;

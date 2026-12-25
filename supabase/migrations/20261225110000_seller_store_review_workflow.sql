-- Seller store submission and admin review workflow. Staged only; not applied to production.
alter table public.seller_stores
  add column if not exists review_note text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null;

alter table public.seller_stores
  drop constraint if exists seller_stores_review_note_length_check;
alter table public.seller_stores
  add constraint seller_stores_review_note_length_check
  check (review_note is null or char_length(review_note) <= 500);

create or replace function public.submit_seller_store_for_review(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_store_id is null then
    raise exception 'Store ID is required' using errcode = '22023';
  end if;

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s
  where s.id = p_store_id
  for update;
  if not found then
    raise exception 'Store not found' using errcode = 'P0002';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active store owner can submit this store' using errcode = '42501';
  end if;
  if v_status <> 'draft' then
    raise exception 'Only draft stores can be submitted for review' using errcode = '55000';
  end if;

  update public.seller_stores
  set status = 'in_review', review_note = null, reviewed_at = null,
      reviewed_by = null, updated_at = pg_catalog.now()
  where id = p_store_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object('from_status',v_status,'to_status','in_review'));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'status','in_review');
end;
$$;

create or replace function public.review_seller_store(
  p_store_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old_status text;
  v_new_status text;
  v_note text := nullif(btrim(coalesce(p_note,'')),'');
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not coalesce((select private.is_admin()),false) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_store_id is null or p_decision is null or p_decision not in ('approve','reject','suspend') then
    raise exception 'Valid store and review decision are required' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Review note must be 500 characters or fewer' using errcode = '22023';
  end if;

  select s.status into v_old_status
  from public.seller_stores s
  where s.id = p_store_id
  for update;
  if not found then
    raise exception 'Store not found' using errcode = 'P0002';
  end if;

  if p_decision = 'approve' then
    if v_old_status <> 'in_review' then
      raise exception 'Only stores awaiting review can be approved' using errcode = '55000';
    end if;
    v_new_status := 'published';
  elsif p_decision = 'reject' then
    if v_old_status <> 'in_review' then
      raise exception 'Only stores awaiting review can be rejected' using errcode = '55000';
    end if;
    v_new_status := 'draft';
  else
    if v_old_status <> 'published' then
      raise exception 'Only published stores can be suspended' using errcode = '55000';
    end if;
    v_new_status := 'suspended';
  end if;

  update public.seller_stores
  set status = v_new_status, review_note = v_note,
      reviewed_at = pg_catalog.now(), reviewed_by = v_actor,
      updated_at = pg_catalog.now()
  where id = p_store_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object(
      'from_status',v_old_status,'to_status',v_new_status,
      'decision',p_decision,'note',v_note
    ));
  return pg_catalog.jsonb_build_object(
    'success',true,'store_id',p_store_id,'status',v_new_status,
    'reviewed_at',pg_catalog.now()
  );
end;
$$;

revoke all on function public.submit_seller_store_for_review(uuid) from public,anon;
revoke all on function public.review_seller_store(uuid,text,text) from public,anon;
grant execute on function public.submit_seller_store_for_review(uuid) to authenticated;
grant execute on function public.review_seller_store(uuid,text,text) to authenticated;

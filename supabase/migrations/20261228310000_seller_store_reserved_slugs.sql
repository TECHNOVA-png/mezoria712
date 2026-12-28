-- Prevent seller-created storefront slugs from shadowing MÉZORIA application routes.
-- Existing slugs are not rewritten; new store creation is checked atomically by the RPC.
create or replace function public.create_seller_store(
  p_name text,
  p_slug text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_store_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Store name must be between 2 and 80 characters' using errcode = '22023';
  end if;

  if char_length(v_slug) < 3 or char_length(v_slug) > 48
     or v_slug !~ '^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])

  insert into public.seller_stores (owner_user_id, name, slug, status)
  values (v_user_id, v_name, v_slug, 'draft')
  returning id into v_store_id;

  insert into public.seller_store_memberships
    (store_id, user_id, role, is_active, joined_at)
  values (v_store_id, v_user_id, 'owner', true, pg_catalog.now());

  insert into public.seller_store_events
    (store_id, actor_user_id, event_type, target_user_id, metadata)
  values (
    v_store_id,
    v_user_id,
    'store_created',
    v_user_id,
    pg_catalog.jsonb_build_object('status', 'draft', 'slug', v_slug)
  );

  return pg_catalog.jsonb_build_object(
    'success', true,
    'store', pg_catalog.jsonb_build_object(
      'id', v_store_id,
      'name', v_name,
      'slug', v_slug,
      'status', 'draft'
    )
  );
exception
  when unique_violation then
    raise exception 'This store slug is already in use' using errcode = '23505';
end;
$$;
 then
    raise exception 'Store slug must be 3-48 lowercase letters, numbers or hyphens and cannot start or end with a hyphen' using errcode = '22023';
  end if;

  if v_slug = any(array[
    'admin','api','auth','login','logout','register','forgot-password','reset-password',
    'shop','product','store','s','seller-dashboard','seller-studio','seller-onboarding-preview',
    'website-builder','studio-editor','theme-creator','themes','theme-marketplace',
    'academy','affiliate','blog','services','contact','community','work-with-us',
    'cart','checkout','orders','my-store-orders','downloads','membership','notifications',
    'dashboard','profile','settings','support','shipping','privacy','terms','refund','cookies',
    'privacy-request','certificate','projects','instructor','admin-privacy-requests'
  ]::text[]) then
    raise exception 'This store URL is reserved by MÉZORIA. Choose another slug.' using errcode = '22023';
  end if;

  insert into public.seller_stores (owner_user_id, name, slug, status)
  values (v_user_id, v_name, v_slug, 'draft')
  returning id into v_store_id;

  insert into public.seller_store_memberships
    (store_id, user_id, role, is_active, joined_at)
  values (v_store_id, v_user_id, 'owner', true, pg_catalog.now());

  insert into public.seller_store_events
    (store_id, actor_user_id, event_type, target_user_id, metadata)
  values (
    v_store_id,
    v_user_id,
    'store_created',
    v_user_id,
    pg_catalog.jsonb_build_object('status', 'draft', 'slug', v_slug)
  );

  return pg_catalog.jsonb_build_object(
    'success', true,
    'store', pg_catalog.jsonb_build_object(
      'id', v_store_id,
      'name', v_name,
      'slug', v_slug,
      'status', 'draft'
    )
  );
exception
  when unique_violation then
    raise exception 'This store slug is already in use' using errcode = '23505';
end;
$$;


revoke all on function public.create_seller_store(text,text) from public,anon;
grant execute on function public.create_seller_store(text,text) to authenticated;

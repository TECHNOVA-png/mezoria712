-- Validate seller storefront navigation links at the database boundary.
-- Staged only; do not apply to production without explicit approval.
create or replace function private.validate_seller_storefront_navigation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_navigation jsonb;
  v_item jsonb;
  v_sections jsonb;
begin
  v_navigation := new.draft_config -> 'navigation';
  if v_navigation is null then
    return new;
  end if;
  if pg_catalog.jsonb_typeof(v_navigation) <> 'array'
     or pg_catalog.jsonb_array_length(v_navigation) > 8 then
    raise exception 'Store navigation must be an array with no more than 8 links'
      using errcode = '22023';
  end if;

  v_sections := new.draft_config -> 'sections';
  if (select pg_catalog.count(distinct value ->> 'id')
      from pg_catalog.jsonb_array_elements(v_navigation) as nav_rows(value))
      <> pg_catalog.jsonb_array_length(v_navigation) then
    raise exception 'Every navigation link must have a unique ID'
      using errcode = '22023';
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(v_navigation)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item ->> 'id','') !~ '^[a-zA-Z0-9_-]{1,80}$'
       or pg_catalog.char_length(pg_catalog.btrim(coalesce(v_item ->> 'label',''))) not between 1 and 24
       or coalesce(v_item ->> 'target','') !~ '^[a-zA-Z0-9_-]{1,80}$'
       or not exists (
         select 1 from pg_catalog.jsonb_array_elements(v_sections) as section_rows(value)
         where section_rows.value ->> 'id' = v_item ->> 'target'
       ) then
      raise exception 'A navigation link has an invalid label or section target'
        using errcode = '22023';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists seller_storefront_navigation_validate on public.seller_storefront_configs;
create trigger seller_storefront_navigation_validate
before insert or update of draft_config on public.seller_storefront_configs
for each row execute function private.validate_seller_storefront_navigation();

revoke all on function private.validate_seller_storefront_navigation() from public, anon, authenticated;
comment on function private.validate_seller_storefront_navigation() is
  'Validates seller storefront menu links against the current section IDs before saving drafts.';

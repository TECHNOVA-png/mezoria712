-- Allow only the supported reusable seller storefront section layouts.
-- Staged only; do not apply to production without explicit approval.
create or replace function private.validate_seller_storefront_section_layouts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_section jsonb;
  v_layout text;
begin
  for v_section in
    select value from pg_catalog.jsonb_array_elements(new.draft_config -> 'sections')
  loop
    v_layout := coalesce(v_section ->> 'layout','standard');
    if v_layout not in ('standard','about','faq','contact') then
      raise exception 'Unsupported storefront section layout'
        using errcode = '22023';
    end if;
    if pg_catalog.char_length(coalesce(v_section ->> 'body','')) > 500 then
      raise exception 'Storefront section content exceeds 500 characters'
        using errcode = '22023';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists seller_storefront_section_layouts_validate on public.seller_storefront_configs;
create trigger seller_storefront_section_layouts_validate
before insert or update of draft_config on public.seller_storefront_configs
for each row execute function private.validate_seller_storefront_section_layouts();

revoke all on function private.validate_seller_storefront_section_layouts() from public, anon, authenticated;
comment on function private.validate_seller_storefront_section_layouts() is
  'Restricts seller storefront section layouts to the supported reusable templates.';

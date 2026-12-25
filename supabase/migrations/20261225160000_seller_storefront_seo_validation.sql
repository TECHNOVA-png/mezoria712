-- Server-side SEO metadata validation for seller storefront drafts.
-- Staged only; apply to a live database only after explicit approval.
create or replace function private.validate_seller_storefront_seo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seo jsonb;
begin
  v_seo := new.draft_config -> 'seo';
  if v_seo is null then return new; end if;
  if pg_catalog.jsonb_typeof(v_seo) <> 'object'
     or pg_catalog.char_length(coalesce(v_seo ->> 'title','')) > 60
     or pg_catalog.char_length(coalesce(v_seo ->> 'description','')) > 160
     or (v_seo ? 'title' and pg_catalog.jsonb_typeof(v_seo -> 'title') <> 'string')
     or (v_seo ? 'description' and pg_catalog.jsonb_typeof(v_seo -> 'description') <> 'string') then
    raise exception 'Storefront SEO title must be 60 characters or fewer and description 160 characters or fewer'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists seller_storefront_seo_validate on public.seller_storefront_configs;
create trigger seller_storefront_seo_validate
before insert or update of draft_config on public.seller_storefront_configs
for each row execute function private.validate_seller_storefront_seo();

revoke all on function private.validate_seller_storefront_seo() from public, anon, authenticated;
comment on function private.validate_seller_storefront_seo() is
  'Validates seller storefront SEO metadata length and JSON types before saving drafts.';

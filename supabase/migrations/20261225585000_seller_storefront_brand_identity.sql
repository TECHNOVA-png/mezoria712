-- Validate seller-controlled logo and tagline fields in storefront snapshots.
-- Existing configs remain valid when brand fields are absent.
create or replace function private.validate_seller_storefront_brand_identity()
returns trigger language plpgsql set search_path = ''
as $$
declare v_config jsonb;
declare v_brand jsonb;
declare v_logo text;
declare v_tagline text;
begin
  v_config:=case when tg_op='INSERT' then new.draft_config else new.draft_config end;
  v_brand:=v_config->'brand';
  if v_brand is not null and pg_catalog.jsonb_typeof(v_brand)<>'object' then
    raise exception 'Storefront brand settings must be an object' using errcode='22023';
  end if;
  v_logo:=coalesce(v_brand->>'logoUrl','');
  v_tagline:=coalesce(v_brand->>'tagline','');
  if pg_catalog.char_length(v_logo)>2048 or
     (v_logo<>'' and (v_logo !~ '^https://[^/[:space:]]+([/?#][^[:space:]]*)?$'
       or pg_catalog.substring(v_logo from '^https://[^/]*@') is not null)) then
    raise exception 'Brand logo must be a valid HTTPS URL without embedded credentials' using errcode='22023';
  end if;
  if pg_catalog.char_length(v_tagline)>120 then
    raise exception 'Brand tagline cannot exceed 120 characters' using errcode='22023';
  end if;
  return new;
end;
$$;
drop trigger if exists seller_storefront_brand_identity_validate on public.seller_storefront_configs;
create trigger seller_storefront_brand_identity_validate
before insert or update of draft_config on public.seller_storefront_configs
for each row execute function private.validate_seller_storefront_brand_identity();
revoke all on function private.validate_seller_storefront_brand_identity() from public,anon,authenticated;
comment on function private.validate_seller_storefront_brand_identity() is
  'Validates optional seller storefront logo URL and tagline before a draft is stored.';

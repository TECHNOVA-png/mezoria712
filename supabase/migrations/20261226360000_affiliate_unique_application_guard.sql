-- Prevent concurrent duplicate applications for the same authenticated account.
-- Existing duplicates intentionally stop this migration so an admin can reconcile them first.
do $$
begin
  if exists (
    select 1
    from public.affiliates
    group by user_id
    having count(*) > 1
  ) then
    raise exception 'Duplicate affiliate user_id rows exist; reconcile them before creating the unique application guard.';
  end if;
end $$;

create unique index if not exists affiliates_user_id_unique_idx
  on public.affiliates (user_id);

-- Verified seller reviews for installed marketplace themes. No payment or purchase entitlement is implied.
-- Staged only; this migration is not applied to any live Supabase project.
create table if not exists public.marketplace_theme_reviews (
 id uuid primary key default gen_random_uuid(),
 theme_id uuid not null references public.marketplace_themes(id) on delete cascade,
 theme_version_id uuid not null references public.marketplace_theme_versions(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 reviewer_user_id uuid not null references auth.users(id) on delete restrict,
 rating integer not null check(rating between 1 and 5),
 review_title text not null check(char_length(review_title) between 3 and 100),
 review_body text not null check(char_length(review_body) between 20 and 2000),
 status text not null default 'pending' check(status in('pending','approved','rejected','hidden')),
 moderation_note text not null default '' check(char_length(moderation_note)<=1000),
 moderated_by uuid references auth.users(id) on delete set null,
 moderated_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(theme_id,store_id,reviewer_user_id),
 check(octet_length(review_title||review_body)<=9000)
);
create index if not exists marketplace_theme_reviews_public_recent
 on public.marketplace_theme_reviews(theme_id,status,created_at desc);
create index if not exists marketplace_theme_reviews_moderation_queue
 on public.marketplace_theme_reviews(status,created_at) where status='pending';
alter table public.marketplace_theme_reviews enable row level security;
revoke all on public.marketplace_theme_reviews from public,anon,authenticated;
grant select on public.marketplace_theme_reviews to anon,authenticated;
grant all on public.marketplace_theme_reviews to service_role;
create policy "Public reads approved reviews for published themes"
 on public.marketplace_theme_reviews for select to anon,authenticated
 using(status='approved' and exists(select 1 from public.marketplace_themes t where t.id=theme_id and t.status='published'));
create policy "Reviewers read their own reviews"
 on public.marketplace_theme_reviews for select to authenticated using(reviewer_user_id=auth.uid());
create policy "Admins read all theme reviews"
 on public.marketplace_theme_reviews for select to authenticated using((select private.is_admin()));

create or replace function public.submit_marketplace_theme_review(
 p_theme_id uuid,p_store_id uuid,p_rating integer,p_title text,p_body text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_version uuid; v_review uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_theme_id is null or p_store_id is null or p_rating is null or p_rating not between 1 and 5
  or char_length(btrim(coalesce(p_title,''))) not between 3 and 100
  or char_length(btrim(coalesce(p_body,''))) not between 20 and 2000 then
  raise exception 'Review details are invalid' using errcode='22023';
 end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
   and m.user_id=v_actor and m.is_active and m.role in('owner','manager')) then
  raise exception 'Active store owner or manager access is required' using errcode='42501';
 end if;
 select i.theme_version_id into v_version from public.seller_store_theme_installs i
 join public.marketplace_themes t on t.id=i.theme_id
 join public.marketplace_theme_versions v on v.id=i.theme_version_id and v.theme_id=t.id
 where i.store_id=p_store_id and i.theme_id=p_theme_id and t.status='published' and v.status='published';
 if not found then raise exception 'A currently installed published theme is required to review it' using errcode='42501'; end if;
 insert into public.marketplace_theme_reviews(theme_id,theme_version_id,store_id,reviewer_user_id,rating,review_title,review_body)
 values(p_theme_id,v_version,p_store_id,v_actor,p_rating,btrim(p_title),btrim(p_body))
 returning id into v_review;
 return jsonb_build_object('success',true,'review_id',v_review,'status','pending');
end; $$;

create or replace function public.moderate_marketplace_theme_review(
 p_review_id uuid,p_decision text,p_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_status text;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_decision not in('approve','reject','hide') or char_length(coalesce(p_note,''))>1000 then
  raise exception 'Moderation decision or note is invalid' using errcode='22023';
 end if;
 v_status:=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'hidden' end;
 update public.marketplace_theme_reviews set status=v_status,moderation_note=coalesce(p_note,''),moderated_by=v_actor,moderated_at=now(),updated_at=now()
 where id=p_review_id;
 if not found then raise exception 'Theme review not found' using errcode='P0002'; end if;
 return jsonb_build_object('success',true,'review_id',p_review_id,'status',v_status);
end; $$;

revoke all on function public.submit_marketplace_theme_review(uuid,uuid,integer,text,text) from public,anon;
revoke all on function public.moderate_marketplace_theme_review(uuid,text,text) from public,anon;
grant execute on function public.submit_marketplace_theme_review(uuid,uuid,integer,text,text) to authenticated;
grant execute on function public.moderate_marketplace_theme_review(uuid,text,text) to authenticated;
comment on table public.marketplace_theme_reviews is 'Moderated seller reviews tied to an active installation; not a paid-purchase verification.';

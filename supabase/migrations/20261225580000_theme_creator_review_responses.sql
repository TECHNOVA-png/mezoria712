-- Creator responses to approved seller theme reviews.
-- No payment integration or theme purchase entitlement is created here.
alter table public.marketplace_theme_reviews
 add column if not exists creator_response text not null default '' check(char_length(creator_response)<=1000),
 add column if not exists creator_responded_at timestamptz,
 add column if not exists creator_response_by uuid references auth.users(id) on delete set null;
create or replace function public.respond_to_marketplace_theme_review(
 p_review_id uuid,p_response text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_theme uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_review_id is null or char_length(btrim(coalesce(p_response,''))) not between 10 and 1000 then
  raise exception 'Response must be between 10 and 1000 characters' using errcode='22023';
 end if;
 select r.theme_id into v_theme
 from public.marketplace_theme_reviews r
 join public.marketplace_themes t on t.id=r.theme_id
 where r.id=p_review_id and r.status='approved' and t.publisher_user_id=v_actor;
 if not found then raise exception 'Only the creator of a published theme can respond to its approved reviews' using errcode='42501'; end if;
 update public.marketplace_theme_reviews
 set creator_response=btrim(p_response),creator_responded_at=now(),creator_response_by=v_actor,updated_at=now()
 where id=p_review_id;
 return jsonb_build_object('success',true,'review_id',p_review_id);
end; $$;
revoke all on function public.respond_to_marketplace_theme_review(uuid,text) from public,anon;
grant execute on function public.respond_to_marketplace_theme_review(uuid,text) to authenticated;
comment on column public.marketplace_theme_reviews.creator_response is 'Optional public response by the verified theme publisher; edited through a scoped security-definer RPC.';

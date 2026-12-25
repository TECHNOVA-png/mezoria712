-- Theme creator onboarding, version submissions and admin moderation.
-- No themes are seeded and no marketplace payments/licence sales are activated.

create table if not exists public.marketplace_theme_submissions (
 id uuid primary key default gen_random_uuid(),
 theme_id uuid not null references public.marketplace_themes(id) on delete cascade,
 version_id uuid not null references public.marketplace_theme_versions(id) on delete cascade,
 creator_user_id uuid not null references auth.users(id) on delete restrict,
 submission_type text not null default 'initial' check(submission_type in ('initial','update')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
 rights_confirmed boolean not null default false,
 licence_type text not null check(licence_type in ('personal','commercial','extended_commercial')),
 licence_terms_version text not null,
 creator_notes text not null default '',
 reviewer_user_id uuid references auth.users(id) on delete set null,
 review_note text not null default '',
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 check(rights_confirmed),
 check(char_length(licence_terms_version) between 1 and 40),
 check(char_length(creator_notes)<=2000),
 check(char_length(review_note)<=2000)
);
create unique index if not exists marketplace_theme_one_pending_submission
 on public.marketplace_theme_submissions(theme_id) where status='pending';
create index if not exists marketplace_theme_submissions_creator_recent
 on public.marketplace_theme_submissions(creator_user_id,created_at desc);
create table if not exists public.marketplace_theme_licence_records (
 id uuid primary key default gen_random_uuid(),
 theme_id uuid not null references public.marketplace_themes(id) on delete restrict,
 version_id uuid not null references public.marketplace_theme_versions(id) on delete restrict,
 creator_user_id uuid not null references auth.users(id) on delete restrict,
 licence_type text not null check(licence_type in ('personal','commercial','extended_commercial')),
 terms_version text not null,
 rights_confirmed_at timestamptz not null default now(),
 submission_id uuid not null unique references public.marketplace_theme_submissions(id) on delete restrict,
 created_at timestamptz not null default now()
);
create table if not exists public.marketplace_theme_review_events (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.marketplace_theme_submissions(id) on delete restrict,
 theme_id uuid not null references public.marketplace_themes(id) on delete restrict,
 actor_user_id uuid not null references auth.users(id) on delete restrict,
 action text not null check(action in ('submitted','approved','rejected','withdrawn')),
 note text not null default '',
 created_at timestamptz not null default now(),
 check(char_length(note)<=2000)
);

alter table public.marketplace_theme_submissions enable row level security;
alter table public.marketplace_theme_licence_records enable row level security;
alter table public.marketplace_theme_review_events enable row level security;
revoke all on public.marketplace_theme_submissions,public.marketplace_theme_licence_records,public.marketplace_theme_review_events from public,anon,authenticated;
grant select on public.marketplace_theme_submissions,public.marketplace_theme_licence_records to authenticated;
grant select on public.marketplace_theme_review_events to authenticated;
grant all on public.marketplace_theme_submissions,public.marketplace_theme_licence_records,public.marketplace_theme_review_events to service_role;
create policy "Creators and admins read theme submissions" on public.marketplace_theme_submissions
 for select to authenticated using(creator_user_id=auth.uid() or (select private.is_admin()));
create policy "Creators and admins read theme licence records" on public.marketplace_theme_licence_records
 for select to authenticated using(creator_user_id=auth.uid() or (select private.is_admin()));
create policy "Admins read theme review events" on public.marketplace_theme_review_events
 for select to authenticated using((select private.is_admin()));
create policy "Admins read all marketplace themes" on public.marketplace_themes
 for select to authenticated using((select private.is_admin()));
create policy "Admins read all marketplace theme versions" on public.marketplace_theme_versions
 for select to authenticated using((select private.is_admin()));
create policy "Creators read their own draft themes" on public.marketplace_themes
 for select to authenticated using(publisher_user_id=auth.uid());
create policy "Creators read their own theme versions" on public.marketplace_theme_versions
 for select to authenticated using(exists(select 1 from public.marketplace_themes t where t.id=theme_id and t.publisher_user_id=auth.uid()));

create or replace function public.create_marketplace_theme_draft(
 p_slug text,p_title text,p_description text,p_category text,p_version text,p_manifest jsonb,p_changelog text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_theme uuid; v_version uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) not between 3 and 80
  or char_length(coalesce(p_title,'')) not between 2 and 100
  or char_length(coalesce(p_description,''))>2000
  or char_length(coalesce(p_category,'')) not between 2 and 60
  or p_version !~ '^[0-9]+[.][0-9]+[.][0-9]+$'
  or pg_catalog.jsonb_typeof(p_manifest)<>'object'
  or coalesce(p_manifest->>'schema_version','')<>'1'
  or pg_catalog.jsonb_typeof(p_manifest->'sections')<>'array'
  or pg_catalog.jsonb_array_length(p_manifest->'sections') not between 1 and 40
  or exists(select 1 from pg_catalog.jsonb_array_elements(p_manifest->'sections') as item(value)
    where coalesce(value->>'kind','') not in('hero','text','products','banner')
      or coalesce(value->>'title','')=''
      or pg_catalog.char_length(value->>'title')>100
      or pg_catalog.char_length(coalesce(value->>'body',''))>500
      or value ? 'script' or value ? 'html' or value ? 'sql')
  or octet_length(p_manifest::text)>65536
  or char_length(coalesce(p_changelog,''))>4000 then
  raise exception 'Theme details, semantic version or manifest are invalid' using errcode='22023';
 end if;
 if exists(select 1 from public.marketplace_themes where slug=p_slug) then raise exception 'This theme slug is already in use' using errcode='23505'; end if;
 insert into public.marketplace_themes(slug,title,description,category,publisher_user_id,status)
 values(p_slug,p_title,p_description,p_category,v_actor,'draft') returning id into v_theme;
 insert into public.marketplace_theme_versions(theme_id,version,manifest,changelog,status)
 values(v_theme,p_version,p_manifest,p_changelog,'draft') returning id into v_version;
 return jsonb_build_object('theme_id',v_theme,'version_id',v_version,'status','draft');
end; $$;

create or replace function public.create_marketplace_theme_version_draft(
 p_theme_id uuid,p_version text,p_manifest jsonb,p_changelog text default ''
) returns jsonb language plpgsql security definer set search_path='' as $
declare v_actor uuid:=auth.uid(); v_version_id uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_version is null or p_version !~ '^[0-9]+[.][0-9]+[.][0-9]+
 p_theme_id uuid,p_version_id uuid,p_rights_confirmed boolean,p_licence_type text,
 p_terms_version text,p_creator_notes text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_submission uuid; v_type text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_rights_confirmed is distinct from true then raise exception 'Confirm that you own or are authorised to license all submitted theme assets' using errcode='22023'; end if;
 if p_licence_type not in('personal','commercial','extended_commercial')
  or char_length(coalesce(p_terms_version,'')) not between 1 and 40
  or char_length(coalesce(p_creator_notes,''))>2000 then raise exception 'Licence selection or submission notes are invalid' using errcode='22023'; end if;
 if not exists(select 1 from public.marketplace_themes t join public.marketplace_theme_versions v on v.theme_id=t.id
  where t.id=p_theme_id and v.id=p_version_id and t.publisher_user_id=v_actor
   and t.status in('draft','published') and v.status='draft') then
  raise exception 'Only your own draft theme version can be submitted' using errcode='42501';
 end if;
 v_type:=case when exists(select 1 from public.marketplace_theme_submissions s where s.theme_id=p_theme_id and s.status='approved') then 'update' else 'initial' end;
 insert into public.marketplace_theme_submissions(theme_id,version_id,creator_user_id,submission_type,rights_confirmed,licence_type,licence_terms_version,creator_notes)
 values(p_theme_id,p_version_id,v_actor,v_type,true,p_licence_type,p_terms_version,coalesce(p_creator_notes,'')) returning id into v_submission;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(v_submission,p_theme_id,v_actor,'submitted','Creator submitted theme/version for review.');
 return jsonb_build_object('submission_id',v_submission,'status','pending');
end; $$;

create or replace function public.review_marketplace_theme_submission(
 p_submission_id uuid,p_decision text,p_review_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_submission public.marketplace_theme_submissions%rowtype;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_decision not in('approve','reject') or char_length(coalesce(p_review_note,''))>2000 then
  raise exception 'Review decision or note is invalid' using errcode='22023'; end if;
 select * into v_submission from public.marketplace_theme_submissions where id=p_submission_id for update;
 if not found or v_submission.status<>'pending' then raise exception 'Pending theme submission not found' using errcode='P0002'; end if;
 if p_decision='approve' then
  update public.marketplace_theme_versions set status='published' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  if not found then raise exception 'Submitted theme version is no longer a draft' using errcode='55000'; end if;
  update public.marketplace_themes set status='published',current_version_id=v_submission.version_id,updated_at=now()
   where id=v_submission.theme_id and publisher_user_id=v_submission.creator_user_id;
  if not found then raise exception 'Theme creator ownership could not be verified' using errcode='42501'; end if;
  insert into public.marketplace_theme_licence_records(theme_id,version_id,creator_user_id,licence_type,terms_version,submission_id)
  values(v_submission.theme_id,v_submission.version_id,v_submission.creator_user_id,v_submission.licence_type,v_submission.licence_terms_version,v_submission.id);
  update public.marketplace_theme_submissions set status='approved',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 else
  update public.marketplace_theme_versions set status='rejected' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  update public.marketplace_theme_submissions set status='rejected',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 end if;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(p_submission_id,v_submission.theme_id,v_actor,case when p_decision='approve' then 'approved' else 'rejected' end,coalesce(p_review_note,''));
 return jsonb_build_object('success',true,'submission_id',p_submission_id,'decision',p_decision);
end; $$;

revoke all on function public.create_marketplace_theme_draft(text,text,text,text,text,jsonb,text) from public,anon;
revoke all on function public.create_marketplace_theme_version_draft(uuid,text,jsonb,text) from public,anon;
revoke all on function public.submit_marketplace_theme(uuid,uuid,boolean,text,text,text) from public,anon;
revoke all on function public.review_marketplace_theme_submission(uuid,text,text) from public,anon,authenticated;
grant execute on function public.create_marketplace_theme_draft(text,text,text,text,text,jsonb,text) to authenticated;
grant execute on function public.create_marketplace_theme_version_draft(uuid,text,jsonb,text) to authenticated;
grant execute on function public.submit_marketplace_theme(uuid,uuid,boolean,text,text,text) to authenticated;
grant execute on function public.review_marketplace_theme_submission(uuid,text,text) to authenticated;
comment on table public.marketplace_theme_licence_records is 'Immutable record of creator rights declaration and licence terms accepted for an approved theme release.';

  or pg_catalog.jsonb_typeof(p_manifest)<>'object'
  or coalesce(p_manifest->>'schema_version','')<>'1'
  or pg_catalog.jsonb_typeof(p_manifest->'sections')<>'array'
  or pg_catalog.jsonb_array_length(p_manifest->'sections') not between 1 and 40
  or exists(select 1 from pg_catalog.jsonb_array_elements(p_manifest->'sections') as item(value)
    where coalesce(value->>'kind','') not in('hero','text','products','banner')
      or coalesce(value->>'title','')=''
      or pg_catalog.char_length(value->>'title')>100
      or pg_catalog.char_length(coalesce(value->>'body',''))>500
      or value ? 'script' or value ? 'html' or value ? 'sql')
  or octet_length(p_manifest::text)>65536
  or char_length(coalesce(p_changelog,''))>4000 then
  raise exception 'Theme version, changelog or manifest is invalid' using errcode='22023';
 end if;
 if not exists(select 1 from public.marketplace_themes where id=p_theme_id and publisher_user_id=v_actor and status in('draft','published')) then
  raise exception 'Only your own active theme can receive a new version' using errcode='42501';
 end if;
 insert into public.marketplace_theme_versions(theme_id,version,manifest,changelog,status)
 values(p_theme_id,p_version,p_manifest,coalesce(p_changelog,''),'draft') returning id into v_version_id;
 return jsonb_build_object('theme_id',p_theme_id,'version_id',v_version_id,'status','draft');
end; $;

create or replace function public.submit_marketplace_theme(
 p_theme_id uuid,p_version_id uuid,p_rights_confirmed boolean,p_licence_type text,
 p_terms_version text,p_creator_notes text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_submission uuid; v_type text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_rights_confirmed is distinct from true then raise exception 'Confirm that you own or are authorised to license all submitted theme assets' using errcode='22023'; end if;
 if p_licence_type not in('personal','commercial','extended_commercial')
  or char_length(coalesce(p_terms_version,'')) not between 1 and 40
  or char_length(coalesce(p_creator_notes,''))>2000 then raise exception 'Licence selection or submission notes are invalid' using errcode='22023'; end if;
 if not exists(select 1 from public.marketplace_themes t join public.marketplace_theme_versions v on v.theme_id=t.id
  where t.id=p_theme_id and v.id=p_version_id and t.publisher_user_id=v_actor
   and t.status in('draft','published') and v.status='draft') then
  raise exception 'Only your own draft theme version can be submitted' using errcode='42501';
 end if;
 v_type:=case when exists(select 1 from public.marketplace_theme_submissions s where s.theme_id=p_theme_id and s.status='approved') then 'update' else 'initial' end;
 insert into public.marketplace_theme_submissions(theme_id,version_id,creator_user_id,submission_type,rights_confirmed,licence_type,licence_terms_version,creator_notes)
 values(p_theme_id,p_version_id,v_actor,v_type,true,p_licence_type,p_terms_version,coalesce(p_creator_notes,'')) returning id into v_submission;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(v_submission,p_theme_id,v_actor,'submitted','Creator submitted theme/version for review.');
 return jsonb_build_object('submission_id',v_submission,'status','pending');
end; $$;

create or replace function public.review_marketplace_theme_submission(
 p_submission_id uuid,p_decision text,p_review_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_submission public.marketplace_theme_submissions%rowtype;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_decision not in('approve','reject') or char_length(coalesce(p_review_note,''))>2000 then
  raise exception 'Review decision or note is invalid' using errcode='22023'; end if;
 select * into v_submission from public.marketplace_theme_submissions where id=p_submission_id for update;
 if not found or v_submission.status<>'pending' then raise exception 'Pending theme submission not found' using errcode='P0002'; end if;
 if p_decision='approve' then
  update public.marketplace_theme_versions set status='published' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  if not found then raise exception 'Submitted theme version is no longer a draft' using errcode='55000'; end if;
  update public.marketplace_themes set status='published',current_version_id=v_submission.version_id,updated_at=now()
   where id=v_submission.theme_id and publisher_user_id=v_submission.creator_user_id;
  if not found then raise exception 'Theme creator ownership could not be verified' using errcode='42501'; end if;
  insert into public.marketplace_theme_licence_records(theme_id,version_id,creator_user_id,licence_type,terms_version,submission_id)
  values(v_submission.theme_id,v_submission.version_id,v_submission.creator_user_id,v_submission.licence_type,v_submission.licence_terms_version,v_submission.id);
  update public.marketplace_theme_submissions set status='approved',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 else
  update public.marketplace_theme_versions set status='rejected' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  update public.marketplace_theme_submissions set status='rejected',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 end if;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(p_submission_id,v_submission.theme_id,v_actor,case when p_decision='approve' then 'approved' else 'rejected' end,coalesce(p_review_note,''));
 return jsonb_build_object('success',true,'submission_id',p_submission_id,'decision',p_decision);
end; $$;

revoke all on function public.create_marketplace_theme_draft(text,text,text,text,text,jsonb,text) from public,anon;
revoke all on function public.submit_marketplace_theme(uuid,uuid,boolean,text,text,text) from public,anon;
revoke all on function public.review_marketplace_theme_submission(uuid,text,text) from public,anon,authenticated;
grant execute on function public.create_marketplace_theme_draft(text,text,text,text,text,jsonb,text) to authenticated;
grant execute on function public.submit_marketplace_theme(uuid,uuid,boolean,text,text,text) to authenticated;
grant execute on function public.review_marketplace_theme_submission(uuid,text,text) to authenticated;
comment on table public.marketplace_theme_licence_records is 'Immutable record of creator rights declaration and licence terms accepted for an approved theme release.';

-- Release history, safe rollback drafts and immutable creator licence records.
create or replace function public.create_marketplace_theme_rollback_draft(
 p_theme_id uuid,p_source_version_id uuid,p_new_version text,p_changelog text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_source public.marketplace_theme_versions%rowtype; v_new uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_new_version is null or p_new_version !~ '^[0-9]+[.][0-9]+[.][0-9]+$'
  or char_length(coalesce(p_changelog,''))>4000 then raise exception 'Version or changelog is invalid' using errcode='22023'; end if;
 if not exists(select 1 from public.marketplace_themes where id=p_theme_id and publisher_user_id=v_actor and status='published') then
  raise exception 'Only your own published theme can create a rollback draft' using errcode='42501'; end if;
 select * into v_source from public.marketplace_theme_versions
  where id=p_source_version_id and theme_id=p_theme_id and status='published';
 if not found then raise exception 'Rollback source must be a previously published release of this theme' using errcode='22023'; end if;
 insert into public.marketplace_theme_versions(theme_id,version,manifest,changelog,compatibility_min,compatibility_max,status)
 values(p_theme_id,p_new_version,v_source.manifest,'Rollback from release '||v_source.version||'. '||coalesce(p_changelog,''),
  v_source.compatibility_min,v_source.compatibility_max,'draft') returning id into v_new;
 return jsonb_build_object('theme_id',p_theme_id,'version_id',v_new,'source_version_id',p_source_version_id,'status','draft');
end; $$;

create or replace function public.withdraw_marketplace_theme_submission(p_submission_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_row public.marketplace_theme_submissions%rowtype;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into v_row from public.marketplace_theme_submissions where id=p_submission_id for update;
 if not found or v_row.creator_user_id<>v_actor or v_row.status<>'pending' then
  raise exception 'Only your own pending submission can be withdrawn' using errcode='42501'; end if;
 update public.marketplace_theme_submissions set status='withdrawn' where id=p_submission_id;
 update public.marketplace_theme_versions set status='draft' where id=v_row.version_id and status='draft';
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(p_submission_id,v_row.theme_id,v_actor,'withdrawn','Creator withdrew pending review.');
 return jsonb_build_object('success',true,'status','withdrawn');
end; $$;

create or replace function public.archive_marketplace_theme(p_theme_id uuid,p_reason text default '')
 returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_title text;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if char_length(coalesce(p_reason,''))>2000 then raise exception 'Archive reason is too long' using errcode='22023'; end if;
 update public.marketplace_themes set status='archived',updated_at=now()
  where id=p_theme_id and status in('published','draft') returning title into v_title;
 if not found then raise exception 'Active marketplace theme not found' using errcode='P0002'; end if;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(null,p_theme_id,v_actor,'archived',coalesce(p_reason,'Admin delisted theme.'));
 return jsonb_build_object('success',true,'theme_id',p_theme_id,'title',v_title);
end; $$;

create or replace function public.prevent_marketplace_licence_record_mutation()
 returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Approved creator licence records are immutable audit evidence' using errcode='55000'; end; $$;
drop trigger if exists marketplace_theme_licence_record_immutable on public.marketplace_theme_licence_records;
create trigger marketplace_theme_licence_record_immutable
 before update or delete on public.marketplace_theme_licence_records
 for each row execute function public.prevent_marketplace_licence_record_mutation();

revoke all on function public.create_marketplace_theme_rollback_draft(uuid,uuid,text,text) from public,anon;
revoke all on function public.withdraw_marketplace_theme_submission(uuid) from public,anon;
revoke all on function public.archive_marketplace_theme(uuid,text) from public,anon,authenticated;
grant execute on function public.create_marketplace_theme_rollback_draft(uuid,uuid,text,text) to authenticated;
grant execute on function public.withdraw_marketplace_theme_submission(uuid) to authenticated;
grant execute on function public.archive_marketplace_theme(uuid,text) to authenticated;

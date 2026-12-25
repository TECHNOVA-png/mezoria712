-- Transactional seller team invitations. Staged only; not applied to production.
-- Trusted delivery must generate a cryptographically random token, send raw token only
-- to invitee, and pass its SHA-256 hex digest here. Raw tokens are never stored.
create or replace function public.create_seller_store_invitation(p_store_id uuid,p_email text,p_role text,p_token_hash text,p_expires_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actor_role text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_invitation_id uuid;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(v_email) > 254 then
    raise exception 'Valid store and email are required' using errcode = '22023';
  end if;
  if p_role is null or p_role not in ('manager','catalog_editor','designer','analyst','support_readonly') then
    raise exception 'Invitation role is not allowed' using errcode = '22023';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'A SHA-256 token hash is required' using errcode = '22023';
  end if;
  if p_expires_at is null or p_expires_at <= pg_catalog.now() + interval '1 minute'
     or p_expires_at > pg_catalog.now() + interval '7 days' then
    raise exception 'Invitation expiry must be within the next 7 days' using errcode = '22023';
  end if;
  select m.role into v_actor_role
  from public.seller_store_memberships m join public.seller_stores s on s.id=m.store_id
  where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true
    and s.status not in ('suspended','archived') for update of m;
  if v_actor_role is null or v_actor_role not in ('owner','manager') then
    raise exception 'You cannot invite members to this store' using errcode = '42501';
  end if;
  if v_actor_role='manager' and p_role='manager' then
    raise exception 'Only the store owner can invite managers' using errcode = '42501';
  end if;
  update public.seller_store_invitations set status='expired'
  where store_id=p_store_id and lower(email)=v_email and status='pending' and expires_at<=pg_catalog.now();
  if exists (select 1 from auth.users u join public.seller_store_memberships m on m.user_id=u.id
    where m.store_id=p_store_id and m.is_active=true and lower(u.email)=v_email) then
    raise exception 'This user is already an active store member' using errcode = '23505';
  end if;
  insert into public.seller_store_invitations(store_id,email,role,token_hash,expires_at,created_by)
  values(p_store_id,v_email,p_role,p_token_hash,p_expires_at,v_actor) returning id into v_invitation_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'member_invited',pg_catalog.jsonb_build_object('invitation_id',v_invitation_id,'email',v_email,'role',p_role));
  return pg_catalog.jsonb_build_object('success',true,'invitation_id',v_invitation_id,'expires_at',p_expires_at);
exception when unique_violation then
  raise exception 'A pending invitation already exists for this email' using errcode = '23505';
end; $$;

create or replace function public.accept_seller_store_invitation(p_invitation_id uuid,p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_email_confirmed_at timestamptz;
  v_store_status text;
  v_invitation public.seller_store_invitations%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_invitation_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid invitation details' using errcode = '22023';
  end if;
  select lower(u.email), u.email_confirmed_at into v_user_email, v_email_confirmed_at
  from auth.users u where u.id=v_user_id;
  if v_user_email is null or v_email_confirmed_at is null then
    raise exception 'A verified account email is required' using errcode = '28000';
  end if;
  select * into v_invitation from public.seller_store_invitations i where i.id=p_invitation_id for update;
  if not found or v_invitation.token_hash<>p_token_hash then raise exception 'Invitation is invalid' using errcode = '22023'; end if;
  if v_invitation.status<>'pending' then raise exception 'Invitation is no longer pending' using errcode = '55000'; end if;
  if v_invitation.expires_at<=pg_catalog.now() then
    update public.seller_store_invitations set status='expired' where id=p_invitation_id;
    return pg_catalog.jsonb_build_object('success',false,'error','invitation_expired');
  end if;
  if v_invitation.email<>v_user_email then raise exception 'Sign in with the invited email address' using errcode = '42501'; end if;
  select s.status into v_store_status from public.seller_stores s where s.id=v_invitation.store_id for update;
  if v_store_status is null or v_store_status in ('suspended','archived') then
    raise exception 'This store is not accepting invitations' using errcode = '55000';
  end if;
  if exists(select 1 from public.seller_store_memberships m where m.store_id=v_invitation.store_id and m.user_id=v_user_id) then
    raise exception 'You already have a membership record for this store' using errcode = '23505';
  end if;
  insert into public.seller_store_memberships(store_id,user_id,role,is_active,joined_at)
  values(v_invitation.store_id,v_user_id,v_invitation.role,true,pg_catalog.now());
  update public.seller_store_invitations set status='accepted',accepted_by=v_user_id,accepted_at=pg_catalog.now()
  where id=p_invitation_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,target_user_id,metadata)
  values(v_invitation.store_id,v_user_id,'invitation_accepted',v_user_id,
    pg_catalog.jsonb_build_object('invitation_id',p_invitation_id,'role',v_invitation.role));
  return pg_catalog.jsonb_build_object('success',true,'store_id',v_invitation.store_id,'role',v_invitation.role);
end; $$;

create or replace function public.revoke_seller_store_invitation(p_invitation_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_invitation public.seller_store_invitations%rowtype;
  v_actor_role text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_invitation_id is null then raise exception 'Invitation ID is required' using errcode = '22023'; end if;
  select * into v_invitation from public.seller_store_invitations i where i.id=p_invitation_id for update;
  if not found then raise exception 'Invitation not found' using errcode = 'P0002'; end if;
  if v_invitation.status<>'pending' then raise exception 'Only pending invitations can be revoked' using errcode = '55000'; end if;
  select m.role into v_actor_role from public.seller_store_memberships m
  where m.store_id=v_invitation.store_id and m.user_id=v_actor and m.is_active=true;
  if v_actor_role='owner' then null;
  elsif v_actor_role='manager' and v_invitation.created_by=v_actor and v_invitation.role<>'manager' then null;
  else raise exception 'You cannot revoke this invitation' using errcode = '42501'; end if;
  update public.seller_store_invitations set status='revoked' where id=p_invitation_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(v_invitation.store_id,v_actor,'invitation_revoked',pg_catalog.jsonb_build_object('invitation_id',p_invitation_id));
  return pg_catalog.jsonb_build_object('success',true,'invitation_id',p_invitation_id,'status','revoked');
end; $$;

revoke all on function public.create_seller_store_invitation(uuid,text,text,text,timestamptz) from public,anon;
revoke all on function public.accept_seller_store_invitation(uuid,text) from public,anon;
revoke all on function public.revoke_seller_store_invitation(uuid) from public,anon;
grant execute on function public.create_seller_store_invitation(uuid,text,text,text,timestamptz) to authenticated;
grant execute on function public.accept_seller_store_invitation(uuid,text) to authenticated;
grant execute on function public.revoke_seller_store_invitation(uuid) to authenticated;

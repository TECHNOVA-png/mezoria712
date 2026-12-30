-- Reject NULL review/status inputs explicitly; SQL NOT IN returns NULL for NULL input.
create or replace function public.answer_course_question(
  p_question_id uuid,
  p_answer_body text,
  p_status text default 'answered'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_course_id uuid;
  v_question public.course_questions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_question_id is null
    or p_answer_body is null
    or char_length(btrim(p_answer_body)) not between 10 and 4000
    or p_status is null
    or p_status not in ('answered','closed') then
    raise exception 'A valid answer and answered/closed status are required' using errcode = '22023';
  end if;

  select q.course_id into v_course_id
  from public.course_questions q
  where q.id = p_question_id;
  if v_course_id is null then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;
  if not (select private.is_admin()) and not (select private.is_course_instructor(v_course_id)) then
    raise exception 'Not authorised to answer this course question' using errcode = '42501';
  end if;

  update public.course_questions
  set answer_body = btrim(p_answer_body),
      answered_by = (select auth.uid()),
      answered_at = now(),
      status = p_status,
      updated_at = now()
  where id = p_question_id
  returning * into v_question;

  return jsonb_build_object(
    'question_id', v_question.id,
    'status', v_question.status,
    'answered_at', v_question.answered_at
  );
end;
$function$;

revoke all on function public.answer_course_question(uuid,text,text) from public,anon;
grant execute on function public.answer_course_question(uuid,text,text) to authenticated;

create or replace function public.review_seller_store_payout_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_request public.seller_store_payout_requests%rowtype;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not coalesce((select private.is_admin()),false) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve','reject')
     or (p_note is not null and char_length(p_note)>500)
     or (p_decision='reject' and char_length(btrim(coalesce(p_note,'')))<3) then
    raise exception 'Choose approve or reject; rejection requires a reason under 500 characters' using errcode='22023';
  end if;
  select * into v_request
  from public.seller_store_payout_requests
  where id=p_request_id
  for update;
  if not found or v_request.status not in ('requested','under_review') then
    raise exception 'Payout request is not awaiting review' using errcode='55000';
  end if;
  if p_decision='approve' then
    update public.seller_store_payout_requests
      set status='approved',review_note=nullif(btrim(coalesce(p_note,'')),''),
          reviewed_by=v_actor,reviewed_at=now(),updated_at=now()
      where id=p_request_id;
  else
    update public.seller_store_payout_requests
      set status='rejected',review_note=nullif(btrim(coalesce(p_note,'')),''),
          reviewed_by=v_actor,reviewed_at=now(),updated_at=now()
      where id=p_request_id;
    insert into public.seller_store_ledger_entries(store_id,payout_request_id,entry_type,amount,currency,idempotency_key,metadata)
    values(v_request.store_id,v_request.id,'payout_release',v_request.amount,v_request.currency,
      'payout-release:'||v_request.id::text,jsonb_build_object('reason','admin_rejected'));
  end if;
  return jsonb_build_object('success',true,'payout_request_id',p_request_id,'status',
    case when p_decision='approve' then 'approved' else 'rejected' end);
end;
$function$;

revoke all on function public.review_seller_store_payout_request(uuid,text,text) from public,anon;
grant execute on function public.review_seller_store_payout_request(uuid,text,text) to authenticated;

-- Secure learner progress writes through an authenticated, enrollment-aware RPC.
create or replace function public.save_lesson_progress(
  p_lesson_id uuid,
  p_last_position_seconds integer default 0,
  p_mark_completed boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_course_id uuid;
  v_duration_minutes integer;
  v_progress public.lesson_progress%rowtype;
  v_position integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_lesson_id is null then
    raise exception 'Lesson is required';
  end if;

  if p_last_position_seconds is null or p_last_position_seconds < 0 then
    raise exception 'Playback position must be zero or greater';
  end if;

  select l.course_id, l.duration_minutes
    into v_course_id, v_duration_minutes
  from public.lessons l
  where l.id = p_lesson_id;

  if not found then
    raise exception 'Lesson not found';
  end if;

  if not exists (
    select 1 from public.enrollments e
    where e.user_id = v_user_id
      and e.course_id = v_course_id
      and e.status = 'active'
  ) then
    raise exception 'Active course enrolment required';
  end if;

  -- Keep stored playback offsets bounded and avoid integer overflow on malformed durations.
  v_position := case
    when v_duration_minutes is not null and v_duration_minutes > 0
      then least(p_last_position_seconds, least(v_duration_minutes, 1440) * 60)
    else least(p_last_position_seconds, 86400)
  end;

  insert into public.lesson_progress (
    user_id, course_id, lesson_id, is_completed,
    last_position_seconds, completed_at, created_at, updated_at
  )
  values (
    v_user_id, v_course_id, p_lesson_id, coalesce(p_mark_completed, false),
    v_position,
    case when coalesce(p_mark_completed, false) then now() else null end,
    now(), now()
  )
  on conflict (user_id, lesson_id)
  do update set
    course_id = excluded.course_id,
    is_completed = public.lesson_progress.is_completed or excluded.is_completed,
    -- Seeking backwards is valid; persist the latest player position.
    -- Completion remains monotonic independently of playback position.
    last_position_seconds = excluded.last_position_seconds,
    completed_at = case
      when public.lesson_progress.is_completed or excluded.is_completed
        then coalesce(public.lesson_progress.completed_at, excluded.completed_at, now())
      else null
    end,
    updated_at = now()
  returning * into v_progress;

  return jsonb_build_object(
    'lesson_id', v_progress.lesson_id,
    'course_id', v_progress.course_id,
    'is_completed', v_progress.is_completed,
    'last_position_seconds', v_progress.last_position_seconds,
    'completed_at', v_progress.completed_at,
    'updated_at', v_progress.updated_at
  );
end;
$function$;

revoke all on function public.save_lesson_progress(uuid, integer, boolean) from public, anon;
grant execute on function public.save_lesson_progress(uuid, integer, boolean) to authenticated;

create index if not exists lesson_progress_user_course_completed_idx
  on public.lesson_progress (user_id, course_id)
  where is_completed;

comment on function public.save_lesson_progress(uuid, integer, boolean) is
  'Persists learner playback progress only for the authenticated user with an active course enrolment; completion is monotonic.';

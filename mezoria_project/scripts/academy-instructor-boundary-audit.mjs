import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const assignment=readFileSync(new URL('supabase/migrations/20261225290000_academy_instructor_assignments.sql',root),'utf8');
const scope=readFileSync(new URL('supabase/migrations/20261225300000_academy_course_scoped_instructor_permissions.sql',root),'utf8');
const attendance=readFileSync(new URL('supabase/migrations/20261225330000_guard_instructor_attendance_attribution.sql',root),'utf8');
const checks=[
 ['assignment identity is unique per course and instructor',/unique\(course_id,instructor_user_id\)/.test(assignment)],
 ['assignment registry is protected by RLS',/alter table public\.course_instructors enable row level security/.test(assignment)],
 ['only admins can create, update or revoke assignments',/Admins manage course instructors[\s\S]*?for all to authenticated[\s\S]*?using\(\(select private\.is_admin\(\)\)\)[\s\S]*?with check\(\(select private\.is_admin\(\)\)\)/.test(assignment)],
 ['instructors can read only their own assignment rows',/instructor_user_id=\(select auth\.uid\(\)\)/.test(assignment)],
 ['revoked assignments are excluded from course access',/ci\.status = 'active'/.test(scope)],
 ['grading cannot alter learner identity or submitted response',/new\.user_id is distinct from old\.user_id[\s\S]*?new\.response_text is distinct from old\.response_text/.test(scope)],
 ['grading cannot rewrite attachment or submission version',/new\.attachment_url is distinct from old\.attachment_url[\s\S]*?new\.version is distinct from old\.version/.test(scope)],
 ['grading attribution must match authenticated instructor',/new\.graded_by is distinct from \(select auth\.uid\(\)\)/.test(scope)],
 ['attendance marker must match authenticated instructor',/new\.marked_by is distinct from \(select auth\.uid\(\)\)/.test(attendance)],
 ['attendance learner, session and original timestamp are immutable',/new\.session_id is distinct from old\.session_id[\s\S]*?new\.user_id is distinct from old\.user_id[\s\S]*?new\.marked_at is distinct from old\.marked_at/.test(attendance)],
 ['attendance writes require assigned course instructor',/private\.is_course_instructor/.test(attendance)],
 ['attendance guard cannot be invoked directly by clients',/revoke all on function private\.guard_course_attendance_attribution\(\) from public, anon, authenticated/i.test(attendance)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Academy instructor boundary audit failed: '+name);
console.log('Academy instructor boundary audit passed ('+checks.length+' assertions).');

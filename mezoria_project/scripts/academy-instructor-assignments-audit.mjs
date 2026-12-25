import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const migration=readFileSync('supabase/migrations/20261225290000_academy_instructor_assignments.sql','utf8');
const manager=readFileSync('src/pages/Admin/CourseInstructorManager.tsx','utf8');
const app=readFileSync('src/App.tsx','utf8');
for(const [name,ok] of [
 ['course instructor table',/create table if not exists public\.course_instructors/.test(migration)],
 ['unique course and instructor',/unique\(course_id,instructor_user_id\)/.test(migration)],
 ['admin-only assignment management',/private\.is_admin\(\)/.test(migration)],
 ['instructor reads own assignments',/instructor_user_id=\(select auth\.uid\(\)\)/.test(migration)],
 ['revocation state',/status in \('active','revoked'\)/.test(migration)],
 ['no automatic admin privilege',/does not grant admin privileges/.test(migration)],
 ['UUID input validation',/valid instructor UUID/.test(manager)],
 ['revoke control',/Revoke/.test(manager)],
 ['admin UI integrated',/<CourseInstructorManager\/>/.test(app)]
])assert.ok(ok,name+' missing');
console.log('Instructor assignment audit passed: 9 assertions');

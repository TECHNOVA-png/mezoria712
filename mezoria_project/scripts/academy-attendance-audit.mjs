import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225260000_academy_attendance_tracking.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/pages/Admin/CourseClassSessionsManager.tsx',import.meta.url),'utf8');
const learner=readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['attendance table references class sessions',/create table if not exists public\.course_class_attendance/.test(migration)&&/references public\.course_class_sessions\(id\)/.test(migration)],
['one attendance record per learner per session',/unique\(session_id,user_id\)/.test(migration)],
['attendance states are constrained',/status in \('present','absent','late','excused'\)/.test(migration)],
['attendance RLS is enabled',/alter table public\.course_class_attendance enable row level security/.test(migration)],
['admin management policy exists',/Admins manage class attendance/.test(migration)&&/private\.is_admin\(\)/.test(migration)],
['admin can mark only active enrolled learners',/e\.status='active'/.test(migration)&&/e\.user_id=course_class_attendance\.user_id/.test(migration)],
['learners can read only their own attendance',/Learners read own class attendance/.test(migration)&&/user_id=\(select auth\.uid\(\)\)/.test(migration)],
['admin attendance roster exists',/export function CourseAttendanceManager/.test(admin)],
['admin roster filters active enrolments',/\.eq\('status','active'\)/.test(admin)],
['admin loads learner profile names',/from\('profiles'\)\.select\('id,full_name'\)/.test(admin)],
['admin can save attendance with unique upsert',/from\('course_class_attendance'\)\.upsert/.test(admin)&&/onConflict:'session_id,user_id'/.test(admin)],
['admin supports all four attendance states',/\['present','absent','late','excused'\]/.test(admin)],
['attendance manager integrated into Academy admin',/CourseAttendanceManager/.test(app)],
['learner attendance history component exists',/function CourseAttendanceHistory/.test(learner)],
['learner query is scoped to own user ID',/\.eq\('user_id',userId\)/.test(learner)],
['learner history is filtered to current course',/course_class_sessions\?\.course_id===courseId/.test(learner)],
['learner attendance refreshes on changes',/my-class-attendance-/.test(learner)&&/postgres_changes/.test(learner)],
['attendance history integrated per enrolled course',/CourseAttendanceHistory courseId=\{course\.id\} userId=\{userId\}/.test(learner)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Academy attendance audit failed: '+name);
console.log('Academy attendance audit passed ('+checks.length+' assertions).');

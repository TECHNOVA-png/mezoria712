import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225250000_academy_class_sessions.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/pages/Admin/CourseClassSessionsManager.tsx',import.meta.url),'utf8');
const learner=readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['session table exists',/create table if not exists public\.course_class_sessions/.test(migration)],
['course ownership reference enforced',/course_id uuid not null references public\.courses\(id\) on delete cascade/.test(migration)],
['session start and end are required',/starts_at timestamptz not null/.test(migration)&&/ends_at timestamptz not null/.test(migration)],
['end must follow start',/check\(ends_at>starts_at\)/.test(migration)],
['session duration bounded to 12 hours',/ends_at-starts_at<=interval '12 hours'/.test(migration)],
['meeting links restricted to HTTPS',/meeting_url text check\(meeting_url is null or \(char_length\(meeting_url\)<=2048 and meeting_url ~ '\^https:\/\/'\)\)/.test(migration)],
['status lifecycle constrained',/status in \('scheduled','cancelled','completed'\)/.test(migration)],
['RLS enabled',/alter table public\.course_class_sessions enable row level security/.test(migration)],
['only admins can manage sessions',/Admins manage class sessions/.test(migration)&&/private\.is_admin\(\)/.test(migration)],
['learner reads require active course enrolment',/Enrolled learners read class sessions/.test(migration)&&/e\.status='active'/.test(migration)],
['admin form schedules course sessions',/Schedule class/.test(admin)&&/starts_at:start\.toISOString\(\)/.test(admin)],
['admin validates local time range',/end<=start/.test(admin)&&/12\*60\*60\*1000/.test(admin)],
['admin can cancel and restore sessions',/updateStatus\(row,'cancelled'\)/.test(admin)&&/updateStatus\(row,'scheduled'\)/.test(admin)],
['admin scheduler integrated in Academy panel',/CourseClassSessionsManager/.test(app)],
['learner schedule component exists',/function CourseClassSchedule/.test(learner)],
['learner session feed limited to 50',/limit\(50\)/.test(learner)],
['learner can join only scheduled sessions',/session\.status==='scheduled'&&session\.meeting_url/.test(learner)],
['learner schedule subscribes to realtime updates',/class-schedule-/.test(learner)&&/postgres_changes/.test(learner)],
['schedule integrated into enrolled course card',/CourseClassSchedule courseId=\{course\.id\}/.test(learner)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Class session audit failed: '+name);
console.log('Academy class session audit passed ('+checks.length+' assertions).');

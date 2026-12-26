import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225240000_academy_course_announcements.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/pages/Admin/CourseAnnouncementsManager.tsx',import.meta.url),'utf8');
const learner=readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['announcement table is created',/create table if not exists public\.course_announcements/.test(migration)],
['announcement title and body are bounded',/char_length\(btrim\(title\)\) between 3 and 160/.test(migration)&&/char_length\(btrim\(body\)\) between 10 and 8000/.test(migration)],
['table has RLS enabled',/alter table public\.course_announcements enable row level security/.test(migration)],
['admin-only management policy exists',/Admins manage course announcements/.test(migration)&&/private\.is_admin\(\)/.test(migration)],
['learner visibility requires published status and active enrolment',/status='published' and exists/.test(migration)&&/e\.status='active'/.test(migration)],
['course index supports status and publication order',/course_announcements_course_status_date_idx/.test(migration)],
['admin can save drafts',/Save draft/.test(admin)&&/status:'draft'/.test(admin)],
['admin can publish announcements',/changeStatus\(row,'published'\)/.test(admin)],
['admin can archive announcements',/changeStatus\(row,'archived'\)/.test(admin)],
['admin manager integrated in Academy control room',/CourseAnnouncementsManager/.test(app)],
['learner announcement component exists',/function CourseAnnouncements/.test(learner)],
['learner reads only published announcements',/eq\('status','published'\)/.test(learner)],
['learner announcement feed is limited',/limit\(20\)/.test(learner)],
['learner feed subscribes to announcement changes',/course-announcements-/.test(learner)&&/postgres_changes/.test(learner)],
['announcement feed is integrated per enrolled course',/CourseAnnouncements courseId=\{course\.id\}/.test(learner)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Course announcement audit failed: '+name);
console.log('Academy course announcement audit passed ('+checks.length+' assertions).');

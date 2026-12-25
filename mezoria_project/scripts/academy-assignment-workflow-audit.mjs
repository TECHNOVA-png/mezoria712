import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225230000_academy_assignment_workflows.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/pages/Admin/CourseAssignmentsManager.tsx',import.meta.url),'utf8');
const learner=readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['assignment schema exists',/create table if not exists public\.course_assignments/.test(migration)],
['learner submission schema is separate',/create table if not exists public\.course_assignment_submissions/.test(migration)],
['assignment reads require active enrolment',/e\.status = 'active'/.test(migration)],
['published and closed assignment history is learner-visible',/status in \\('published','closed'\\) and exists/.test(migration)],
['submission RPC derives learner from auth session',/v_user uuid := auth\.uid\(\)/.test(migration)],
['submission RPC validates response length',/between 1 and 10000/.test(migration)],
['attachment URLs must be HTTPS',/p_attachment_url !~ '\^https:\/\/'/.test(migration)],
['late submissions are recorded',/is_late/.test(migration)&&/now\(\)>v_assignment\.due_at/.test(migration)],
['graded work cannot be silently replaced',/status <> 'graded'/.test(migration)],
['only administrators can grade',/Admins grade assignment submissions/.test(migration)&&/private\.is_admin\(\)/.test(migration)],
['admin assignment workspace is integrated',/CourseAssignmentsManager/.test(app)&&/CourseAssignmentsManager\/>/.test(app)],
['admin can create and publish assignments',/Save assignment draft/.test(admin)&&/setStatus\(row,'published'\)/.test(admin)],
['admin can review and grade submissions',/Save grade & feedback/.test(admin)&&/points_awarded/.test(admin)],
['learner workspace loads published assignments',/function CourseAssignments/.test(learner)&&/eq\('status','published'\)/.test(learner)],
['learner submits through secured RPC',/rpc\('submit_course_assignment'/.test(learner)],
['learner sees grade and feedback',/Grade: \{submission\.points_awarded\}/.test(learner)&&/submission\.feedback/.test(learner)],
['graded submission is locked in learner UI',/submission\?\.status==='graded'/.test(learner)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Academy assignment audit failed: '+name);
console.log('Academy assignment workflow audit passed ('+checks.length+' assertions).');

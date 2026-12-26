import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const migration=readFileSync(join(root,'../supabase/migrations/20261225300000_academy_course_scoped_instructor_permissions.sql'),'utf8');
const assignments=readFileSync(join(root,'../supabase/migrations/20261225230000_academy_assignment_workflows.sql'),'utf8');
const sessions=readFileSync(join(root,'../supabase/migrations/20261225250000_academy_class_sessions.sql'),'utf8');
const attendance=readFileSync(join(root,'../supabase/migrations/20261225260000_academy_attendance_tracking.sql'),'utf8');
const questions=readFileSync(join(root,'../supabase/migrations/20261225280000_academy_course_questions.sql'),'utf8');
const checks=[
 ['course-scoped security-definer helper',/private\.is_course_instructor\(p_course_id uuid\)[\s\S]*?security definer[\s\S]*?set search_path = ''/.test(migration)],
 ['active assignments only',/ci\.status = 'active'/.test(migration)],
 ['no global admin grant from instructor assignment',/does not grant global admin access/.test(migration)],
 ['instructors manage assigned-course assignments',/Assigned instructors manage course assignments/.test(migration)],
 ['instructors can read and grade assigned-course submissions',/Assigned instructors read course submissions/.test(migration)&&/Assigned instructors grade course submissions/.test(migration)],
 ['learner submission identity and content protected',/new\.response_text is distinct from old\.response_text/.test(migration)&&/new\.user_id is distinct from old\.user_id/.test(migration)],
 ['instructors manage only assigned course sessions',/Assigned instructors manage class sessions/.test(migration)],
 ['attendance limited to active enrolled learners',/Assigned instructors manage course attendance/.test(migration)&&/e\.status = 'active'/.test(migration)],
 ['Q&A uses narrow answer RPC',/answer_course_question\([\s\S]*?security definer/.test(migration)],
 ['Q&A answer authorisation is course scoped',/private\.is_course_instructor\(v_course_id\)/.test(migration)],
 ['existing learner/admin assignment policies retained',/Admins manage course assignments/.test(assignments)],
 ['existing class session policies retained',/Admins manage class sessions/.test(sessions)],
 ['existing attendance policies retained',/Admins manage class attendance/.test(attendance)],
 ['existing learner question policy retained',/Enrolled learners ask course questions/.test(questions)]
];
for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+name);assert.ok(ok,name);}
console.log('Course-scoped instructor permission audit passed ('+checks.length+' checks).');

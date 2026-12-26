import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const page=readFileSync(join(root,'src/pages/Instructor/InstructorActions.tsx'),'utf8');
const app=readFileSync(join(root,'src/App.tsx'),'utf8');
const migration=readFileSync(join(root,'../supabase/migrations/20261225310000_academy_instructor_actions.sql'),'utf8');
const checks=[
 ['authenticated instructor identity',/useAuth\(\)/.test(page)],
 ['active instructor assignment lookup',/course_instructors[\s\S]*?\.eq\('status','active'\)/.test(page)],
 ['assignment data limited to assigned courses',/course_assignments[\s\S]*?\.in\('course_id',ids\)/.test(page)],
 ['submissions limited to assigned assignment IDs',/course_assignment_submissions[\s\S]*?\.in\('assignment_id',assignmentIds\)/.test(page)],
 ['grading score bounded by assignment maximum',/points>assignment\.max_points/.test(page)],
 ['grading records authenticated instructor',/graded_by:user\.id/.test(page)],
 ['Q&A response uses narrow RPC',/rpc\('answer_course_question'/.test(page)],
 ['answer length validation',/answer\.length<10/.test(page)],
 ['course selector filters both work queues',/visibleSubmissions[\s\S]*?visibleQuestions/.test(page)],
 ['assigned instructor Q&A read policy',/private\.is_course_instructor\(course_id\)/.test(migration)],
 ['instructor actions route registered',/path="\/instructor\/actions" element={<InstructorActions\/>}/.test(app)]
];
for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+name);assert.ok(ok,name);}
console.log('Instructor actions audit passed ('+checks.length+' checks).');

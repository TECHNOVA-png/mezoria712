import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const page=readFileSync(join(root,'src/pages/Instructor/InstructorWorkspace.tsx'),'utf8');
const app=readFileSync(join(root,'src/App.tsx'),'utf8');
const checks=[
 ['auth-aware instructor workspace',/useAuth\(\)/.test(page)],
 ['active course assignments only',/\.eq\('status','active'\)/.test(page)],
 ['course scope filters applied to courses',/\.in\('id',ids\)/.test(page)],
 ['assignments queried only for assigned courses',/from\('course_assignments'\)[\s\S]*?\.in\('course_id',ids\)/.test(page)],
 ['submissions scoped through assigned assignment ids',/\.in\('assignment_id',assignmentIds\)/.test(page)],
 ['class sessions scoped to assigned courses',/from\('course_class_sessions'\)[\s\S]*?\.in\('course_id',ids\)/.test(page)],
 ['attendance scoped to assigned session ids',/\.in\('session_id',sessionIds\)/.test(page)],
 ['grading backlog metric',/ungraded:submissions\.filter/.test(page)],
 ['upcoming session metric',/upcoming:sessions\.filter/.test(page)],
 ['empty assignment state',/No active course assignments/.test(page)],
 ['route registered',/path="\/instructor" element={<InstructorWorkspace\/>}/.test(app)]
];
for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+name);assert.ok(ok,name);}
console.log('Instructor workspace audit passed ('+checks.length+' checks).');

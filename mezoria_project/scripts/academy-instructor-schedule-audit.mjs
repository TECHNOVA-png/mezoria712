import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const page=read('src/pages/Instructor/InstructorSchedule.tsx');
const app=read('src/App.tsx');
const workspace=read('src/pages/Instructor/InstructorWorkspace.tsx');
const migration=read('../supabase/migrations/20261225300000_academy_course_scoped_instructor_permissions.sql');
const checks=[
 ['instructor schedule loads only active course assignments',/course_instructors[\s\S]*eq\('status','active'\)/.test(page)],
 ['session reads are restricted to assigned course IDs',/from\('course_class_sessions'\)[\s\S]*in\('course_id',ids\)/.test(page)],
 ['new sessions are attributed to signed-in instructor',/created_by:user\.id/.test(page)],
 ['meeting links require HTTPS',/https:/i.test(page)],
 ['session duration is limited to 12 hours',/12\*60\*60\*1000/.test(page)],
 ['instructor route is registered',/path="\/instructor\/schedule"/.test(app)],
 ['workspace links to scheduling',/instructor\/schedule/.test(workspace)],
 ['database policy scopes session management to assigned courses',/Assigned instructors manage class sessions[\s\S]*private\.is_course_instructor\(course_id\)/.test(migration)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

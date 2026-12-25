import fs from 'node:fs';
import path from 'node:path';
const read=file=>fs.readFileSync(path.join(process.cwd(),file),'utf8');
const page=read('src/pages/Instructor/InstructorAttendance.tsx');
const app=read('src/App.tsx');
const workspace=read('src/pages/Instructor/InstructorWorkspace.tsx');
const migration=read('../supabase/migrations/20261225300000_academy_course_scoped_instructor_permissions.sql');
const checks=[
 ['attendance roster loads only active course assignments',/course_instructors[\s\S]*eq\('status','active'\)/.test(page)],
 ['session choices are limited to assigned course IDs',/course_class_sessions[\s\S]*in\('course_id',ids\)/.test(page)],
 ['roster uses active course enrolments',/enrollments[\s\S]*eq\('status','active'\)/.test(page)],
 ['attendance write uses session/user unique key',/upsert\([\s\S]*onConflict:'session_id,user_id'/.test(page)],
 ['attendance statuses are constrained to supported values',/present','absent','late','excused/.test(page)],
 ['attendance route is registered',/path="\/instructor\/attendance"/.test(app)],
 ['workspace links to attendance',/instructor\/attendance/.test(workspace)],
 ['database attendance policy checks assigned course and active enrolment',/Assigned instructors manage course attendance[\s\S]*private\.is_course_instructor\(s\.course_id\)[\s\S]*e\.status = 'active'/.test(migration)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

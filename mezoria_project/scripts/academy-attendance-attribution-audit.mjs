import fs from 'node:fs';
import path from 'node:path';
const sql=fs.readFileSync(path.join(process.cwd(),'../supabase/migrations/20261225330000_guard_instructor_attendance_attribution.sql'),'utf8');
const checks=[
 ['attendance guard is a security definer trigger function',/security definer[\s\S]*set search_path\s*=\s*''/i.test(sql)],
 ['instructor identity is checked against active course assignment',/private\.is_course_instructor/.test(sql)],
 ['insert attribution must match authenticated instructor',/new\.marked_by is distinct from \(select auth\.uid\(\)\)/.test(sql)],
 ['updates cannot rewrite attendance learner/session identity',/new\.session_id is distinct from old\.session_id[\s\S]*new\.user_id is distinct from old\.user_id/.test(sql)],
 ['updates cannot rewrite original attribution or timestamp',/new\.marked_by is distinct from old\.marked_by[\s\S]*new\.marked_at is distinct from old\.marked_at/.test(sql)],
 ['trigger is installed for insert and update',/before insert or update on public\.course_class_attendance/.test(sql)],
 ['direct execution is revoked',/revoke all on function private\.guard_course_attendance_attribution\(\) from public, anon, authenticated/i.test(sql)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

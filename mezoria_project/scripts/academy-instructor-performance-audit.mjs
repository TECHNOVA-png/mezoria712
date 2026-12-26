import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=(file)=>fs.readFileSync(path.join(root,file),'utf8');
const rpc=read('../supabase/migrations/20261225320000_instructor_course_analytics.sql');
const page=read('src/pages/Instructor/InstructorPerformance.tsx');
const app=read('src/App.tsx');
const workspace=read('src/pages/Instructor/InstructorWorkspace.tsx');
const checks=[
 ['analytics RPC is security definer',/security definer/i.test(rpc)],
 ['analytics RPC pins search_path',/set search_path\s*=\s*''/i.test(rpc)],
 ['analytics RPC requires authenticated user',/if\s+\(select auth\.uid\(\)\)\s+is null/i.test(rpc)],
 ['analytics RPC scopes every result to active course assignment',/private\.is_course_instructor\(c\.id\)/i.test(rpc)],
 ['analytics RPC exposes aggregate metrics only',/returns table\s*\([\s\S]*average_lesson_progress/i.test(rpc)&&!/(user_id|answer_body|correct_option)/i.test((rpc.match(/returns table\s*\(([\s\S]*?)\)\s*language/i)||[])[1]||'')],
 ['browser execute grant is authenticated only',/grant execute[\s\S]*to authenticated/i.test(rpc)&&/revoke all[\s\S]*from public, anon/i.test(rpc)],
 ['instructor dashboard calls the narrow RPC',/rpc\('get_instructor_course_analytics'\)/.test(page)],
 ['dashboard offers CSV export',/exportCsv/.test(page)&&/createObjectURL/.test(page)],
 ['route is registered',/path="\/instructor\/performance"/.test(app)],
 ['workspace links to performance dashboard',/instructor\/performance/.test(workspace)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

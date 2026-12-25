import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const sql=read('../supabase/migrations/20261225340000_instructor_quiz_analytics.sql');
const page=read('src/pages/Instructor/InstructorPerformance.tsx');
const checks=[
 ['quiz analytics RPC is security definer with fixed search path',/security definer[\s\S]*set search_path\s*=\s*''/i.test(sql)],
 ['unauthenticated access is rejected',/if\s+\(select auth\.uid\(\)\)\s+is null/i.test(sql)],
 ['results are restricted to assigned instructor courses',/private\.is_course_instructor\(c\.id\)/i.test(sql)],
 ['query returns aggregate attempt data only',/count\(a\.id\)[\s\S]*avg\(a\.score_percent\)[\s\S]*max\(a\.submitted_at\)/i.test(sql)&&!/user_id|answer_key|correct_option|response_json/i.test((sql.match(/returns table\s*\(([\s\S]*?)\)\s*language/i)||[])[1]||'')],
 ['anonymous and public execution is revoked',/revoke all on function public\.get_instructor_quiz_analytics\(\) from public, anon/i.test(sql)],
 ['authenticated role can call the narrow analytics RPC',/grant execute on function public\.get_instructor_quiz_analytics\(\) to authenticated/i.test(sql)],
 ['instructor performance loads both course and per-quiz analytics',/rpc\('get_instructor_course_analytics'\)[\s\S]*rpc\('get_instructor_quiz_analytics'\)/.test(page)],
 ['quiz rows respect selected assigned course filter',/quizRows\.filter\(row=>courseId==='all'\|\|row\.course_id===courseId\)/.test(page)],
 ['dashboard explains learner identities and answer keys are hidden',/Learner identities and answer keys are never included/.test(page)],
 ['quiz outcomes can be exported separately without learner identities',/function exportQuizCsv/.test(page)&&/mezoria-instructor-quiz-analytics\.csv/.test(page)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

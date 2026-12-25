import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const view=readFileSync(new URL('../../supabase/migrations/20261223130000_learner_course_progress_summary.sql',import.meta.url),'utf8');
const component=readFileSync(new URL('../src/pages/Admin/AcademyProgressReports.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['progress view uses security invoker',/with \(security_invoker = true\)/.test(view)],
['progress view is scoped to learner or admin',/e\.user_id = \(select auth\.uid\(\)\) or \(select private\.is_admin\(\)\)/.test(view)],
['lesson completion count is calculated',/completed_lessons/.test(view)&&/is_completed/.test(view)],
['required quiz pass count is calculated',/passed_required_quizzes/.test(view)&&/a\.passed/.test(view)],
['certificate eligibility is calculated',/completion_eligible/.test(view)],
['admin reports query the progress view',/from\('learner_course_progress'\)/.test(component)],
['admin reports load learner identity fields',/from\('profiles'\)\.select\('id,full_name,email'\)/.test(component)],
['reports filter by course and learner search',/course==='all'/.test(component)&&/search\.trim\(\)/.test(component)],
['average progress and eligible count calculated',/average=/.test(component)&&/completion_eligible/.test(component)],
['CSV export is provided',/function exportCsv/.test(component)&&/mezoria-academy-progress\.csv/.test(component)],
['CSV values are escaped',/replace\(\/"/.test(component)],
['progress reports integrated into admin Academy',/AcademyProgressReports/.test(app)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Academy progress report audit failed: '+name);
console.log('Academy progress reports audit passed ('+checks.length+' assertions).');

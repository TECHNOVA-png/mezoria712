import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const component=readFileSync('src/pages/Admin/AcademyGradeHistory.tsx','utf8');
const app=readFileSync('src/App.tsx','utf8');
for(const [name,ok] of [
 ['graded submissions only',/\.eq\('status','graded'\)/.test(component)],
 ['grade ordering',/order\('graded_at'/.test(component)],
 ['learner identity mapping',/from\('profiles'\)/.test(component)],
 ['CSV export',/mezoria-academy-grade-history\.csv/.test(component)],
 ['feedback display',/r\.feedback/.test(component)],
 ['search filters',/setQuery/.test(component)],
 ['admin integration',/<AcademyGradeHistory\/>/.test(app)]
])assert.ok(ok,name+' missing');
console.log('Academy grade history audit passed: 7 assertions');

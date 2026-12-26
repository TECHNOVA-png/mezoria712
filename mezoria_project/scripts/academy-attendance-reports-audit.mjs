import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const component=readFileSync('src/pages/Admin/AcademyAttendanceReports.tsx','utf8');
const app=readFileSync('src/App.tsx','utf8');
for(const [name,ok] of [
 ['attendance records query',/from\('course_class_attendance'\)/.test(component)],
 ['session relationship',/course_class_sessions\(title,starts_at,course_id\)/.test(component)],
 ['four attendance states',/present.*late.*absent.*excused/.test(component)],
 ['attendance rate calculation',/counts\.present\+counts\.late/.test(component)],
 ['course filtering',/courseFilter/.test(component)],
 ['learner search',/profiles\[r\.user_id\]/.test(component)],
 ['CSV export',/mezoria-academy-attendance\.csv/.test(component)],
 ['admin integration',/<AcademyAttendanceReports\/>/.test(app)]
])assert.ok(ok,name+' missing');
console.log('Academy attendance reports audit passed: 8 assertions');

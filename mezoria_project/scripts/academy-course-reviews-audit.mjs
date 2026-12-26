import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225270000_academy_course_reviews.sql',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/pages/Admin/CourseReviewsManager.tsx',import.meta.url),'utf8');
const learner=readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const detail=readFileSync(new URL('../src/pages/Academy/CourseDetail.tsx',import.meta.url),'utf8');
const checks=[
['course review table exists',/create table if not exists public\.course_reviews/.test(migration)],
['one review per learner and course',/unique\(course_id,user_id\)/.test(migration)],
['rating constrained to one through five',/rating between 1 and 5/.test(migration)],
['review text length bounded',/char_length\(btrim\(review_text\)\) between 10 and 2000/.test(migration)],
['review statuses constrained',/status in \('pending','published','rejected'\)/.test(migration)],
['RLS enabled',/alter table public\.course_reviews enable row level security/.test(migration)],
['learner insert requires active enrolment',/Enrolled learners submit course reviews/.test(migration)&&/e\.status='active'/.test(migration)],
['learner edits own pending or rejected review only',/status in \('pending','rejected'\)/.test(migration)&&/with check\(user_id=\(select auth\.uid\(\)\) and status='pending'/.test(migration)],
['admins have moderation policy',/Admins moderate course reviews/.test(migration)&&/private\.is_admin\(\)/.test(migration)],
['admin queue supports status and course filters',/filter==='all'/.test(admin)&&/courseId!=='all'/.test(admin)],
['admin can approve and reject',/moderate\(row,'published'\)/.test(admin)&&/moderate\(row,'rejected'\)/.test(admin)],
['moderation captures admin and timestamp',/moderated_by:/.test(admin)&&/moderated_at:/.test(admin)],
['admin moderation integrated into Academy panel',/CourseReviewsManager/.test(app)],
['learner review form exists',/function CourseReviewForm/.test(learner)],
['learner review query scoped to self and course',/\.eq\('course_id',courseId\)\.eq\('user_id',userId\)/.test(learner)],
['learner feedback requires minimum length',/reviewText\.trim\(\)\.length<10/.test(learner)],
['learner can update pending or rejected feedback',/review\?await supabase\.from\('course_reviews'\)\.update\(payload\)/.test(learner)],
['learner sees moderation status and admin note',/review\.admin_note/.test(learner)&&/review\.status/.test(learner)],
['review form integrated into enrolled course workspace',/CourseReviewForm courseId=\{course\.id\} userId=\{userId\}/.test(learner)],
['public visitors can read only published reviews',/Public read published course reviews/.test(migration)&&/using\(status='published'\)/.test(migration)],
['course detail loads only published reviews',/from\('course_reviews'\)/.test(detail)&&/eq\('status','published'\)/.test(detail)],
['course detail renders learner reviews',/Course reviews/.test(detail)&&/reviews\.map/.test(detail)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Course review audit failed: '+name);
console.log('Academy course review audit passed ('+checks.length+' assertions).');

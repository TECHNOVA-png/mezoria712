import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const migration=readFileSync('supabase/migrations/20261225280000_academy_course_questions.sql','utf8');
const component=readFileSync('src/pages/Dashboard/CourseQuestions.tsx','utf8');
const learner=readFileSync('src/pages/Dashboard/MyLearning.tsx','utf8');
const manager=readFileSync('src/pages/Admin/CourseQuestionsManager.tsx','utf8');
const app=readFileSync('src/App.tsx','utf8');
const nullInputGuards=readFileSync('supabase/migrations/20261230124000_reject_null_course_and_payout_review_inputs.sql','utf8');
for(const [name,condition] of [
 ['question table',/create table if not exists public\.course_questions/.test(migration)],
 ['enrolment gate',/e\.status='active'/.test(migration)],
 ['own question update only',/status='open' and answer_body is null/.test(migration)],
 ['admin moderation policy',/private\.is_admin\(\)/.test(migration)],
 ['answered questions readable',/status='answered'/.test(migration)],
 ['title and body validation',/question_title text not null[\s\S]*question_body text not null/.test(migration)],
 ['bounded learner inputs',/maxLength=\{4000\}/.test(component)],
 ['realtime refresh',/postgres_changes/.test(component)],
 ['learner Q&A integration',/<CourseQuestions courseId=\{course\.id\} userId=\{userId\}\/>/.test(learner)],
 ['admin answer manager',/Publish answer/.test(manager)],
 ['answer RPC rejects null status',/p_status is null[\\s\\S]*p_status not in \\('answered','closed'\\)/.test(nullInputGuards)],
 ['admin panel integration',/<CourseQuestionsManager\/>/.test(app)]
]){assert.ok(condition,name+' missing');}
console.log('Academy course Q&A audit passed: 11 assertions');

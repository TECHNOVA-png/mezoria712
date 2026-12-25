import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const learning = readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx', import.meta.url), 'utf8');
const quiz = readFileSync(new URL('../src/pages/Dashboard/CourseQuizPlayer.tsx', import.meta.url), 'utf8');

assert.match(learning, /aria-label=\{\(course\?\.title\|\|"Course"\)\+" completion"\}/, 'Course progress must expose an accessible name.');
assert.match(learning, /aria-valuenow=\{percent\}/, 'Course progress must expose its current value.');
assert.match(learning, /m\.title\+" completion"/, 'Module progress must be announced to assistive technology.');
assert.match(learning, /Explore Academy/, 'Empty learning state must link learners to the Academy.');
assert.match(learning, /loading="lazy"/, 'Course cover images must load lazily.');
assert.match(learning, /Complete all course lessons before requesting a certificate/, 'Certificate requests must retain lesson completion checks.');
assert.match(learning, /Pass all required quizzes before requesting your certificate/, 'Certificate requests must retain required quiz checks.');
assert.match(quiz, /submit-course-quiz/, 'Quiz grading must continue through the server-side submission function.');
assert.match(quiz, /correct_option/, 'Correct answers must be returned only in post-submission feedback.');
console.log('My Learning accessibility and workflow audit passed (9 assertions).');

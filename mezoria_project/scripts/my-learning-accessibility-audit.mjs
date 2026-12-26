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
assert.match(learning, /mezoria:learning-notes:/, 'Private study notes must be scoped to the signed-in learner on this device.');
assert.match(learning, /Bookmark lesson/, 'Learners must be able to bookmark individual lessons.');
assert.match(learning, /Private study note/, 'Learners must be able to write private lesson notes.');
assert.match(learning, /maxLength=\{3000\}/, 'Study notes must have a bounded length.');
assert.match(learning, /localStorage\.setItem\(notesStorageKey/, 'Study notes must persist locally between sessions.');
console.log('My Learning accessibility and workflow audit passed (14 assertions).');

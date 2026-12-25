import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const learning = readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx', import.meta.url), 'utf8');
const themes = readFileSync(new URL('../src/pages/Studio/StudioPreview.tsx', import.meta.url), 'utf8');

assert.match(learning, /mezoria:learning-notes:/, 'Learner notes must be scoped to the current learner.');
assert.match(learning, /Bookmark lesson/, 'Learners must be able to bookmark lessons.');
assert.match(learning, /Private study note/, 'Learners must be able to create private notes.');
assert.match(learning, /localStorage\\.setItem\\(notesStorageKey/, 'Learner notes must persist in local browser storage.');
assert.match(learning, /maxLength=\\{3000\\}/, 'Learner notes must have a maximum length.');
assert.match(themes, /Search theme concepts/, 'Theme concept marketplace must expose search.');
assert.match(themes, /theme\\.tags/, 'Theme search must include descriptive tags.');
assert.match(themes, /No theme concepts match/, 'Theme search must have an empty state.');
assert.match(themes, /concept only · no purchase or download/, 'Concept previews must not imply a live purchase flow.');
console.log('Learner workspace and theme marketplace audit passed (9 assertions).');

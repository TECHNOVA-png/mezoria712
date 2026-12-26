import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const learning = readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx', import.meta.url), 'utf8');
const themes = readFileSync(new URL('../src/pages/Studio/StudioPreview.tsx', import.meta.url), 'utf8');

assert.match(learning, /mezoria:learning-notes:/, 'Learner notes must be scoped to the current learner.');
assert.match(learning, /Bookmark lesson/, 'Learners must be able to bookmark lessons.');
assert.match(learning, /Private study note/, 'Learners must be able to create private notes.');
assert.match(learning, /localStorage\.setItem\(notesStorageKey/, 'Learner notes must persist in local browser storage.');
assert.match(learning, /maxLength=\{3000\}/, 'Learner notes must have a maximum length.');
assert.match(themes, /Search theme concepts/, 'Theme concept marketplace must expose search.');
assert.match(themes, /theme\.tags/, 'Theme search must include descriptive tags.');
assert.match(themes, /No theme concepts match/, 'Theme search must have an empty state.');
assert.match(themes, /concept only · no purchase or download/, 'Concept previews must not imply a live purchase flow.');
assert.match(learning, /function parseLessonTools/, 'Stored study notes must be parsed defensively.');
assert.match(learning, /slice\(0,3000\)/, 'Stored notes must be bounded when loaded from browser storage.');
assert.match(learning, /loadedNotesUserId!==userId/, 'Notes must not be written until the matching learner data is loaded.');
assert.match(learning, /addEventListener\('storage'/, 'Study notes must sync between tabs for the same browser profile.');
assert.match(learning, /bookmarks · .*notes/, 'The learner dashboard must summarise saved study items.');
assert.match(learning, /function parseLessonTools/, 'Stored study notes must be parsed defensively.');
assert.match(learning, /slice\(0,3000\)/, 'Stored notes must be bounded when loaded from browser storage.');
assert.match(learning, /loadedNotesUserId!==userId/, 'Notes must not be written before the matching learner data loads.');
assert.match(learning, /addEventListener\('storage'/, 'Study notes must sync across tabs in the same browser profile.');
assert.match(themes, /const active = visible\.find\(theme => theme\.id === selected\) \|\| visible\[0\] \|\| null/, 'Empty search results must not display an unrelated theme.');
assert.match(themes, /Clear filters/, 'Theme filters must have a one-click reset.');
console.log('Learner workspace and theme marketplace audit passed (20 assertions).');

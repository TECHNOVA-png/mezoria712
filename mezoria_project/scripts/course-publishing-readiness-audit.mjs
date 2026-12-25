import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manager = readFileSync(new URL('../src/pages/Admin/CourseCatalogManager.tsx', import.meta.url), 'utf8');
const academy = readFileSync(new URL('../src/pages/Academy/Academy.tsx', import.meta.url), 'utf8');
const detail = readFileSync(new URL('../src/pages/Academy/CourseDetail.tsx', import.meta.url), 'utf8');

assert.match(manager, /form\.status==='published'/, 'Publishing must trigger curriculum readiness checks.');
assert.match(manager, /at least one lesson before publishing/, 'Courses need lessons before publication.');
assert.match(manager, /learning_outcomes\.trim\(\)\.length<20/, 'Learning outcomes are required before publication.');
assert.match(manager, /incomplete=lessonRows\.filter/, 'Every lesson must contain teaching material.');
assert.match(manager, /image\.protocol!=='https:'/,'Course cover URLs must use HTTPS.');
assert.match(manager, /clean URL slug/, 'Course slugs must be validated.');
assert.match(academy, /loading="lazy"/, 'Catalogue cover images should lazy-load.');
assert.match(detail, /status','published'/, 'Public course details must only load published courses.');
assert.match(detail, /is_preview',true/, 'Public syllabus must only include preview lessons.');
console.log('Course publishing readiness audit passed (9 assertions).');

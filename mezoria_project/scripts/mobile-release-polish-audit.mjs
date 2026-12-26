import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const checks = [
  ['Keyboard users receive a visible gold focus ring', /:where\\(a,button,input,select,textarea,\\[tabindex\\]\\):focus-visible\\{[^}]*outline:3px solid var\\(--gold\\)/s.test(css)],
  ['Focus ring has spacing from the focused control', /:focus-visible\\{[^}]*outline-offset:3px/s.test(css)],
  ['Narrow viewports cannot create horizontal page overflow', /html,body\\{max-width:100%;overflow-x:clip\\}/.test(css)],
  ['Media elements stay within their containing layout', /img,video,canvas,svg\\{max-width:100%\\}/.test(css)],
  ['Mobile sticky controls can respect device bottom safe areas', /env\\(safe-area-inset-bottom,0px\\)/.test(css)],
  ['Reduced-motion users receive non-animated page behavior', /prefers-reduced-motion:reduce/.test(css) && /animation-duration:.01ms!important/.test(css) && /transition-duration:.01ms!important/.test(css)],
];
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  assert.ok(passed, name);
}
console.log(`Mobile release polish: ${checks.length}/${checks.length} checks passed.`);

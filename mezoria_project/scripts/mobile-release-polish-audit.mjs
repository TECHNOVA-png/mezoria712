import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const checks = [
  ['Keyboard users receive a visible gold focus ring', css.includes(':where(a,button,input,select,textarea,[tabindex]):focus-visible{') && css.includes('outline:3px solid var(--gold)')],
  ['Focus ring has spacing from the focused control', css.includes('outline-offset:3px')],
  ['Narrow viewports cannot create horizontal page overflow', css.includes('html,body{max-width:100%;overflow-x:clip}')],
  ['Media elements stay within their containing layout', css.includes('img,video,canvas,svg{max-width:100%}')],
  ['Mobile sticky controls can respect device bottom safe areas', css.includes('env(safe-area-inset-bottom,0px)')],
  ['Reduced-motion users receive non-animated page behavior', css.includes('prefers-reduced-motion:reduce') && css.includes('animation-duration:.01ms!important') && css.includes('transition-duration:.01ms!important')],
];
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  assert.ok(passed, name);
}
console.log(`Mobile release polish: ${checks.length}/${checks.length} checks passed.`);

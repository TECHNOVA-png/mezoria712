import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const optimizer = readFileSync(new URL('./optimize-home-hero.mjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const checks = [
  ['Keyboard users receive a visible gold focus ring', css.includes(':where(a,button,input,select,textarea,[tabindex]):focus-visible{') && css.includes('outline:3px solid var(--gold)')],
  ['Focus ring has spacing from the focused control', css.includes('outline-offset:3px')],
  ['Narrow viewports cannot create horizontal page overflow', css.includes('html,body{max-width:100%;overflow-x:clip}')],
  ['Media elements stay within their containing layout', css.includes('img,video,canvas,svg{max-width:100%}')],
  ['Mobile sticky controls can respect device bottom safe areas', css.includes('env(safe-area-inset-bottom,0px)')],
  ['Reduced-motion users receive non-animated page behavior', css.includes('prefers-reduced-motion:reduce') && css.includes('animation-duration:.01ms!important') && css.includes('transition-duration:.01ms!important')],
  ['Homepage hero image is served from the optimized WebP asset', app.includes("const heroImage = '/assets/mezoria-hoodie-hero.webp';")],
  ['Admin workspace modules are split into on-demand chunks', !/^import .* from '\.\/pages\/Admin\//m.test(app) && (app.match(/const [A-Za-z0-9_$]+ = lazy\(\(\) => import\('\.\/pages\/Admin\//g) || []).length === 42 && app.includes('<Suspense fallback=' )],
  ['Seller, customer and instructor workspaces load on demand', app.includes('const SellerDashboard = lazy(') && app.includes('const MyLearning = lazy(') && app.includes('const InstructorWorkspace = lazy(') && app.includes('<Suspense fallback=')],
  ['Shop, Academy, Services and Affiliate pages load on navigation', app.includes('const Shop = lazy(') && app.includes('const AcademyPage = lazy(') && app.includes('const ServicesPage = lazy(') && app.includes('const AffiliatePartnerPage = lazy(')],
  ['MÉZORIA assistant code loads only after the launcher is opened', app.includes('const MezoriaAssistant = lazy(') && app.includes('<AssistantGate/>') && !/^import \{ MezoriaAssistant \}/m.test(app)],
  ['Homepage hero WebP is preloaded with high priority', indexHtml.includes('rel="preload" as="image" href="/assets/mezoria-hoodie-hero.webp" fetchpriority="high"')],
  ['WebP optimization runs for both development and production builds', packageJson.scripts.predev === 'node scripts/optimize-home-hero.mjs' && packageJson.scripts.prebuild === 'node scripts/optimize-home-hero.mjs'],
  ['Image optimizer uses a pinned MIT Sharp CLI release and preserves alpha', optimizer.includes('sharp-cli@6.1.2') && optimizer.includes("'--alphaQuality'") && optimizer.includes("'100'")],
  ['Hoodie product labels retain full contrast without inactive-card opacity', css.includes('section.hanger-showcase .hanger-piece-index') && css.includes('color: #6b555d !important') && css.includes('section.hanger-showcase .hanger-product-piece') && css.includes('opacity: 1 !important')],
];
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  assert.ok(passed, name);
}
console.log(`Mobile release polish: ${checks.length}/${checks.length} checks passed.`);

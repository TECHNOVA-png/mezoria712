import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const shell = readFileSync(new URL('../src/components/layout/SiteShell.tsx', import.meta.url), 'utf8');
const expected = [
  "{ label: 'Home', to: '/' }",
  "{ label: 'Shop', to: '/shop' }",
  "{ label: 'Academy', to: '/academy' }",
  "{ label: 'Affiliate', to: '/affiliate' }",
  "{ label: 'Sell', to: '/seller-studio' }",
  "{ label: 'Blog', to: '/blog' }",
];
const start = shell.indexOf('const links = [');
const end = shell.indexOf('];', start);
assert.ok(start >= 0 && end > start, 'Main navigation links must be declared in one shared list.');
const nav = shell.slice(start, end);
assert.deepEqual(
  [...nav.matchAll(/\{ label: '([^']+)', to: '([^']+)' \}/g)].map(([, label, to]) => ({ label, to })),
  expected.map((entry) => {
    const match = entry.match(/label: '([^']+)', to: '([^']+)'/);
    return { label: match[1], to: match[2] };
  }),
  'Main navigation must contain only Home, Shop, Academy, Affiliate, Sell, Blog in the approved order.',
);
assert.match(shell, /const desktopLinks = links;/, 'Desktop navigation must use the approved shared links.');
assert.match(shell, /links\.map\(\(link, index\) => <NavLink/, 'Mobile navigation must use the same approved shared links.');
console.log('Main navigation audit passed: six approved links, correct order, shared desktop/mobile source.');

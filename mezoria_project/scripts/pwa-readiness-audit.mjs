import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../public/manifest.webmanifest'));
const worker = read('../public/sw.js');
const main = read('../src/main.tsx');
const html = read('../index.html');

assert.equal(manifest.name, 'MÉZORIA — Learn, Create, Grow');
assert.equal(manifest.display, 'standalone');
assert.ok(manifest.start_url.startsWith('/'));
assert.ok(manifest.icons.some((icon) => icon.src === '/pwa-icon.svg'));
assert.ok(html.includes('rel="manifest"'));
assert.ok(main.includes("registerServiceWorker"));
assert.ok(worker.includes("request.mode === 'navigate'"));
assert.ok(worker.includes("url.pathname.startsWith('/rest/')"));
assert.ok(worker.includes("url.pathname.startsWith('/auth/')"));
assert.ok(worker.includes("url.pathname.startsWith('/functions/')"));
assert.ok(!worker.includes("cache.put(request, response)") || worker.includes("url.pathname.startsWith('/assets/')"));
console.log('PWA audit passed: install metadata, app-shell caching and private API exclusions are present.');

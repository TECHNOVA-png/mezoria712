import { readdirSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';

const sourceRoot = 'src';
const extensions = new Set(['.tsx', '.ts', '.jsx', '.js']);
const findings = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') walk(path);
      continue;
    }
    if (!extensions.has(extname(entry.name))) continue;
    const source = readFileSync(path, 'utf8');
    for (const match of source.matchAll(/<a\\b[^>]*>/gs)) {
      const tag = match[0];
      const line = source.slice(0, match.index).split('\\n').length;
      if (/\\bhref\\s*=\\s*["']\\s*(?:javascript|data):/i.test(tag)) {
        findings.push({ path, line, issue: 'Unsafe executable/data URL in anchor href' });
      }
      if (/\\btarget\\s*=\\s*["']_blank["']/i.test(tag)
        && !/\\brel\\s*=\\s*["'][^"']*\\b(?:noopener|noreferrer)\\b[^"']*["']/i.test(tag)) {
        findings.push({ path, line, issue: 'target="_blank" requires rel="noopener" or rel="noreferrer"' });
      }
    }
  }
}

walk(sourceRoot);
try {
  assert.equal(findings.length, 0, findings.map((item) => item.path + ':' + item.line + ' ' + item.issue).join('\\n'));
  console.log('External link safety audit passed: no unsafe literal URL schemes or unprotected new-tab anchors.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

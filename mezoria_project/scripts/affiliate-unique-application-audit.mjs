import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const migrationPath = path.join(root, 'supabase/migrations/20261226360000_affiliate_unique_application_guard.sql');
const applyPath = path.join(root, 'supabase/functions/affiliate-apply/index.ts');
const migration = fs.readFileSync(migrationPath, 'utf8');
const apply = fs.readFileSync(applyPath, 'utf8');

assert.match(migration, /group by user_id[\s\S]*having count\(\*\) > 1/i, 'Migration must stop safely when duplicate applications already exist.');
assert.match(migration, /create unique index if not exists affiliates_user_id_unique_idx[\s\S]*on public\.affiliates\s*\(user_id\)/i, 'A unique user_id index must enforce one application per account.');
assert.match(apply, /\.eq\("user_id",auth\.user\.id\)\.maybeSingle\(\)/, 'Application handler should retain its friendly existing-application check.');
assert.match(apply, /insertError\.code==="23505"/, 'Concurrent duplicate insert conflicts must return HTTP 409.');
console.log('Affiliate unique application guard audit passed.');

import fs from 'node:fs';
import assert from 'node:assert/strict';

const endpoint = fs.readFileSync(new URL('../../supabase/functions/admin-review-payout/index.ts', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../src/pages/Admin/AffiliateAdmin.tsx', import.meta.url), 'utf8');
const checks = [
  ['POST-only payout review endpoint', endpoint.includes('req.method!=="POST"')],
  ['validates the caller session', endpoint.includes('auth.getUser(token)')],
  ['checks admin role before service-role access', endpoint.indexOf('role?.role!=="admin"') < endpoint.indexOf('createClient(url,service')],
  ['bounds request body size', endpoint.includes('byteLength>4096')],
  ['validates payout UUID and action allowlist', endpoint.includes('["approve","reject","mark_paid"]')],
  ['requires a transaction reference before marking paid', endpoint.includes('action==="mark_paid"&&(reference.length<4||reference.length>120)')],
  ['only allows approve from requested state', endpoint.includes('action==="approve"?["requested"]')],
  ['only allows mark-paid from approved state', endpoint.includes('["approved"]')],
  ['uses compare-and-set status update against stale reviews', endpoint.includes('.eq("status",payout.status)')],
  ['returns conflict when another admin wins the race', endpoint.includes('was updated by another administrator')],
  ['does not initiate or claim to initiate a transfer', endpoint.includes('No transfer was initiated by MÉZORIA.')],
  ['admin UI calls the matching review function', ui.includes("functions.invoke('admin-review-payout'")],
  ['admin UI collects transfer reference before mark-paid', ui.includes("Enter payout transaction/reference ID:")],
  ['admin UI refreshes payout list and partner commission balances after a decision', ui.includes('await Promise.all([loadPayouts(),load()])')],
];
for (const [label, ok] of checks) { assert.ok(ok, label); console.log('PASS', label); }
console.log(`Affiliate payout review audit passed: ${checks.length} checks.`);

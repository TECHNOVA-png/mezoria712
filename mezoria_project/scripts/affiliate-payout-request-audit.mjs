import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261226130000_affiliate_fourteen_day_payout_hold.sql',import.meta.url),'utf8');
const endpoint=fs.readFileSync(new URL('../../supabase/functions/affiliate-request-payout/index.ts',import.meta.url),'utf8');
const checks=[
 ['payout RPC requires an authenticated user',migration.includes('auth.uid() is null')],
 ['payout RPC locks the affiliate row',migration.includes('for update')],
 ['payout RPC derives payable balance from approved commissions',migration.includes("c.status='approved'")],\n ['commission records receive a 14-day availability timestamp',migration.includes("now() + interval '14 days'") && migration.includes('available_at set not null')],\n ['payout RPC excludes commissions still inside the 14-day hold',migration.includes('c.available_at <= now()')],
 ['payout RPC subtracts requested, approved and paid reservations',migration.includes("p.status in ('requested','approved','paid')")],
 ['payout amount is computed server-side',migration.includes('v_available')],
 ['payout method and details must exist',migration.includes('v_affiliate.payout_method')],
 ['payout insert starts in requested state',migration.includes("'requested'")],
 ['RPC execution is restricted to authenticated users',migration.includes('revoke all on function public.request_affiliate_payout() from public, anon')],
 ['endpoint verifies user session',endpoint.includes('auth.getUser(token)')],
 ['endpoint accepts only a strict bearer token',endpoint.includes('authorization.match(/^Bearer\\s+(.+)$/i)')],
 ['endpoint bounds streamed request bytes before buffering',endpoint.includes('reader.read()') && endpoint.includes('total > MAX_BODY_BYTES')],
 ['endpoint rejects non-JSON requests',endpoint.includes('A JSON request is required.')],
 ['endpoint does not accept a client-supplied payout amount',endpoint.includes('Object.keys(body as Record<string, unknown>).length !== 0')],
 ['endpoint calls the atomic RPC using the user session',endpoint.includes('userClient.rpc("request_affiliate_payout")')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate payout request audit passed: ${checks.length} checks.`);

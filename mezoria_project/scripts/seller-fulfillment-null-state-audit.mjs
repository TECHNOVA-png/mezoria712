import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225530000_seller_fulfillment_null_state_guard.sql',root),'utf8');
const checks=[
 ['Payment eligibility rejects NULL and every non-verified state',/payment_status is distinct from 'verified'/.test(sql)],
 ['Processing transition rejects NULL and states outside paid or processing',/v_order\.status is distinct from 'paid' and v_order\.status is distinct from 'processing'/.test(sql)],
 ['Shipping requires an explicitly processing order',/p_status = 'shipped' and v_order\.status is distinct from 'processing'/.test(sql)],
 ['Completion requires an explicitly shipped order',/p_status = 'completed' and v_order\.status is distinct from 'shipped'/.test(sql)],
 ['Order row is locked before state validation',/where o\.id = p_order_id for update/.test(sql)],
 ['Only active store owners/managers or admins can update fulfillment',/private\.is_admin\(\)/.test(sql)&&/m\.is_active = true and m\.role in \('owner','manager'\)/.test(sql)],
 ['Tracking URL is HTTPS-only and length-bounded',/btrim\(p_tracking_url\) !~ '\^https:\/\/'/.test(sql)&&/char_length\(btrim\(p_tracking_url\)\) > 500/.test(sql)],
 ['Tracking reference and note lengths are bounded',/char_length\(btrim\(p_tracking_reference\)\) > 120/.test(sql)&&/char_length\(btrim\(p_fulfillment_note\)\) > 500/.test(sql)],
 ['RPC is unavailable to public and anonymous roles',/revoke all on function public\.seller_update_store_order_fulfillment[\s\S]*?from public,anon/.test(sql)&&/to authenticated/.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller fulfillment null-state audit failed: '+name);
console.log('Seller fulfillment null-state audit passed ('+checks.length+' assertions).');

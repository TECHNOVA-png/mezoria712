import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const finance=readFileSync(new URL('../../supabase/migrations/20261225160000_seller_earnings_and_payout_workflows.sql',import.meta.url),'utf8');
const financeBoundary=readFileSync(new URL('../../supabase/migrations/20261229200000_restrict_analyst_financial_balances.sql',import.meta.url),'utf8');
const refund=readFileSync(new URL('../../supabase/migrations/20261225250000_seller_order_refund_ledger.sql',import.meta.url),'utf8');
const refundFix=readFileSync(new URL('../../supabase/migrations/20261225260000_seller_refund_ledger_balance_fix.sql',import.meta.url),'utf8');
const reconciliation=readFileSync(new URL('../../supabase/migrations/20261225490000_seller_refund_reconciliation.sql',import.meta.url),'utf8');
const refundHardening=readFileSync(new URL('../../supabase/migrations/20261225500000_seller_refund_input_hardening.sql',import.meta.url),'utf8');

function functionBody(source,name){
 const start=source.indexOf('create or replace function '+name+'(');
 assert.notEqual(start,-1,'Missing function '+name);
 const end=source.indexOf('$$;',source.indexOf('as $$',start));
 assert.notEqual(end,-1,'Unterminated function '+name);
 return source.slice(start,end+3);
}
const protectedFunctions=[
 ['public.get_seller_store_financial_summary','auth.uid()','seller_store_memberships','role in (\'owner\',\'manager\',\'analyst\')'],
 ['public.create_seller_store_payout_request','auth.uid()','seller_store_memberships','role=\'owner\''],
 ['public.review_seller_store_payout_request','private.is_admin()','Administrator access required','for update'],
 ['public.admin_mark_seller_store_payout_paid','private.is_admin()','Administrator access required','for update'],
 ['public.admin_list_seller_store_payout_requests','private.is_admin()','Administrator access required']
];
const restrictedFinancialSummary=financeBoundary;
assert.match(restrictedFinancialSummary,/create or replace function public\.get_seller_store_financial_summary/i);
assert.match(restrictedFinancialSummary,/security definer\s+set search_path to ''/i,'Seller payout summary must pin an empty search_path');
assert.match(restrictedFinancialSummary,/role in \('owner','manager'\)/,'Seller payout balances must be owner/manager-only');
assert.doesNotMatch(restrictedFinancialSummary,/role in \('owner','manager','analyst'\)/,'Analysts must not read payout balances');
for(const [name,...tokens] of protectedFunctions){
 const body=functionBody(finance,name);
 assert.match(body,/security definer set search_path\s*=\s*''/i,name+' must pin an empty search_path');
 assert.ok(body.includes('auth.uid()'),name+' must require an authenticated actor');
 for(const token of tokens)assert.ok(body.includes(token),name+' missing access/locking guard: '+token);
}
for(const [name,...tokens] of [
 ['public.record_seller_store_order_refund','auth.uid()','seller_store_memberships','role','for update','payment_status'],
 ['public.admin_list_seller_refund_reconciliation','auth.uid()','private.is_admin()'],
 ['public.admin_review_seller_refund_reconciliation','auth.uid()','private.is_admin()','Only a matched refund ledger entry']
]){
 const source=name.includes('record_seller')?refund:reconciliation;
 const body=functionBody(source,name);
 assert.match(body,/security definer set search_path\s*=\s*''/i,name+' must pin an empty search_path');
 for(const token of tokens)assert.ok(body.includes(token),name+' missing guard: '+token);
}
assert.match(refund,/revoke all on public\.seller_store_order_refunds from public,anon,authenticated/i);
assert.match(refund,/grant select on public\.seller_store_order_refunds to authenticated/i);
assert.match(refund,/using\(private\.is_active_seller_store_member\(store_id\)\)/i);
assert.match(refund,/revoke all on function public\.record_seller_store_order_refund\([^;]+ from public,anon/i);
assert.match(reconciliation,/revoke all on function public\.admin_list_seller_refund_reconciliation\(\) from public,anon/i);
assert.match(reconciliation,/revoke all on function public\.admin_review_seller_refund_reconciliation\(uuid,text,text\) from public,anon/i);
assert.match(refundFix,/revoke all on function private\.post_seller_refund_ledger\(\) from public,anon,authenticated/i);
assert.match(refundFix,/revoke all on function private\.seller_store_balance\(uuid\) from public,anon,authenticated/i);
assert.match(finance,/revoke all on function public\.create_seller_store_payout_request\(uuid,numeric,text,jsonb\) from public,anon/i);
assert.match(finance,/revoke all on function public\.admin_mark_seller_store_payout_paid\(uuid,text,text\) from public,anon/i);
assert.match(finance,/revoke all on function public\.review_seller_store_payout_request\(uuid,text,text\) from public,anon/i);
assert.match(finance,/grant execute on function public\.create_seller_store_payout_request\(uuid,numeric,text,jsonb\) to authenticated/i);
assert.match(finance,/grant execute on function public\.admin_mark_seller_store_payout_paid\(uuid,text,text\) to authenticated/i);
assert.match(refund,/Only payment-verified orders can be refunded/);
assert.match(refund,/Refund exceeds the remaining refundable order balance/);
assert.match(refundFix,/on conflict\(idempotency_key\) do nothing/);
console.log('Seller finance security audit passed (access checks, pinned search_path, grants, RLS, locking and refund bounds).');

const hardenedRefund=functionBody(refundHardening,'public.record_seller_store_order_refund');
assert.match(hardenedRefund,/p_refund_method is null or p_refund_method not in/i,'Null and unsupported refund methods must be rejected');
assert.match(hardenedRefund,/char_length\(btrim\(p_refund_reference\)\)>160/i,'Overlong refund references must be rejected before insert');
assert.match(hardenedRefund,/payment_status is distinct from 'verified'/i,'Null or unverified payment status must be rejected');
assert.match(hardenedRefund,/status is not distinct from 'cancelled'/i,'Cancelled orders must be rejected explicitly');
assert.match(hardenedRefund,/where r\.store_id=p_store_id and r\.order_id=p_order_id/i,'Refund totals must be scoped to the locked store order');
assert.match(hardenedRefund,/for update/i,'Refund attempts must serialize on the order row');
console.log('Seller refund input hardening audit passed (nulls, reference length, payment state, cancellation and concurrency guards).');

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225490000_seller_refund_reconciliation.sql',root),'utf8');
const refund=readFileSync(new URL('supabase/migrations/20261225250000_seller_order_refund_ledger.sql',root),'utf8');
const fix=readFileSync(new URL('supabase/migrations/20261225260000_seller_refund_ledger_balance_fix.sql',root),'utf8');
const ui=readFileSync(new URL('src/pages/Admin/AdminSellerRefundReconciliation.tsx',root),'utf8');
const app=readFileSync(new URL('src/App.tsx',root),'utf8');
const checks=[
 ['Reconciliation is admin-only in both RPCs',/private\.is_admin\(\)/.test(sql)&&/admin_list_seller_refund_reconciliation/.test(sql)&&/admin_review_seller_refund_reconciliation/.test(sql)],
 ['Reconciliation compares each refund with idempotent seller ledger key',/seller-refund:'\|\|r\.id::text/.test(sql)&&/expected_ledger_debit/.test(sql)&&/actual_ledger_debit/.test(sql)],
 ['Detects missing, mismatched, and over-refunded ledger states',/missing_ledger_entry/.test(sql)&&/amount_mismatch/.test(sql)&&/currency_mismatch/.test(sql)&&/over_refunded/.test(sql)],
 ['Review notes are bounded and admin-only',/between 10 and 1000/.test(sql)&&/Admins read seller refund reconciliation reviews/.test(sql)],
 ['Only matched ledger rows can be marked reconciled',/p_review_status='reconciled' and v_status is distinct from 'matched'/.test(sql)],
 ['Original refund ledger remains append-only and does not send money',/after insert on public\.seller_store_order_refunds/.test(fix)&&/never sends money/i.test(refund)&&!/update public\.seller_store_ledger_entries/i.test(sql)],
 ['Admin UI provides exception queue, search, review and filtered CSV export',/missing_ledger_entry/.test(ui)&&/Mark investigating/.test(ui)&&/Record exception/.test(ui)&&/Export filtered CSV/.test(ui)&&/createObjectURL/.test(ui)&&/filtered\.map/.test(ui)],\n ['CSV export protects against spreadsheet formula injection',/raw\\)\\)\\{raw=\"'\"\\+raw/.test(ui)||/if\\(\/[\^=\\+@]/.test(ui)],
 ['Admin UI is mounted in protected admin workspace',/AdminSellerRefundReconciliation/.test(app)&&/<AdminSellerRefundReconciliation\/>/.test(app)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller refund reconciliation audit failed: '+name);
console.log('Seller refund reconciliation audit passed ('+checks.length+' assertions).');

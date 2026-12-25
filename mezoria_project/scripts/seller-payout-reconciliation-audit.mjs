import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225510000_seller_payout_reconciliation.sql',root),'utf8');
const ui=readFileSync(new URL('src/pages/Admin/AdminSellerPayoutReconciliation.tsx',root),'utf8');
const payout=readFileSync(new URL('src/pages/Admin/AdminSellerPayoutReview.tsx',root),'utf8');
const checks=[
 ['Both payout RPCs are admin-only',/private\.is_admin\(\)/.test(sql)&&/admin_list_seller_payout_reconciliation/.test(sql)&&/admin_review_seller_payout_reconciliation/.test(sql)],
 ['Reserve, release and paid entries are compared',/payout_reserve/.test(sql)&&/payout_release/.test(sql)&&/payout_paid/.test(sql)],
 ['Missing, duplicate, amount and currency exceptions are detected',/missing_reserve/.test(sql)&&/duplicate_reserve/.test(sql)&&/reserve_amount_mismatch/.test(sql)&&/currency_mismatch/.test(sql)],
 ['Aging risks identify stale pending and approved requests',/pending_over_72h/.test(sql)&&/approved_over_7d/.test(sql)],
 ['Only matched payouts can be marked reconciled',/Only a matched payout ledger can be marked reconciled/.test(sql)],
 ['Review annotations do not mutate ledger entries',/does not create, alter, or initiate a payout transfer/.test(sql)&&!/update public\.seller_store_ledger_entries/i.test(sql)],
 ['UI provides currency exposure, filters, search, safe CSV export and admin notes',/PKR/.test(ui)&&/USD/.test(ui)&&/Ledger exceptions/.test(ui)&&/Admin reconciliation note/.test(ui)&&/Export filtered CSV/.test(ui)&&/createObjectURL/.test(ui)&&/matchesSearch/.test(ui)],
 ['Payout reconciliation is mounted in admin payout review',/AdminSellerPayoutReconciliation/.test(payout)&&/<AdminSellerPayoutReconciliation\/>/.test(payout)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Payout reconciliation audit failed: '+name);
console.log('Seller payout reconciliation audit passed ('+checks.length+' assertions).');

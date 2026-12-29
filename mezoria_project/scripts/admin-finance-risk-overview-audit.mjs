import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const overview=readFileSync(new URL('../src/pages/Admin/AdminOverview.tsx',import.meta.url),'utf8');
const checks=[
 ['Overview reads payout and refund reconciliation through admin RPCs',overview.includes("admin_list_seller_payout_reconciliation")&&overview.includes("admin_list_seller_refund_reconciliation")],
 ['Finance risk loads independently without blocking core overview',overview.includes('Promise.allSettled')&&overview.includes('staged finance migrations must not blank the core overview')],
 ['Payout and refund exceptions are counted separately',overview.includes('Payout ledger exceptions')&&overview.includes('Refund ledger exceptions')],
 ['PKR and USD exposure are kept separate',overview.includes("['PKR', 'USD']")&&overview.includes('row.currency === currency')],
 ['Exposure is explicitly described as an audit indicator, not cash balance',overview.includes('not a cash balance or transfer instruction')],
 ['Finance risk view is read-only',! /rpc\(['"](?:admin_review|admin_mark|review_seller|create_seller)/.test(overview)],
 ['Admin overview prioritises orders and paid revenue in the top metric grid',overview.includes("['All orders', stats.orders]")&&overview.includes('Paid revenue · {currency}')],
 ['Admin overview secondary insights are collapsed to reduce initial scrolling',(overview.match(/<details className="admin-overview-detail"/g)||[]).length===3&&overview.includes('Weekly activity & trends')&&overview.includes('Seller finance reconciliation & exceptions')]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Admin finance risk overview audit failed: '+name);
console.log('Admin finance risk overview audit passed ('+checks.length+' assertions).');

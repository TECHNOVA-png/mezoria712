import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const migration=read('../supabase/migrations/20261225230000_seller_supplier_purchasing.sql');
const ui=read('../src/pages/Studio/SellerBusinessManager.tsx');
const packageJson=JSON.parse(read('../package.json'));
assert.ok(migration.includes('seller_store_suppliers'));
assert.ok(migration.includes('seller_store_purchases'));
assert.ok(migration.includes('seller_store_purchase_items'));
assert.ok(migration.includes('receive_seller_store_purchase'));
assert.ok(migration.includes('weighted')===false || migration.includes('unit_cost=case'));
assert.ok(migration.includes('seller_store_stock_movements'));
assert.ok(migration.includes('Only store owners and managers'));
assert.ok(migration.includes('enable row level security'));
assert.ok(ui.includes("['purchases','Purchases']"));
assert.ok(ui.includes('Receive supplier purchase'));
assert.ok(ui.includes('receive_seller_store_purchase'));
assert.ok(ui.includes('Supplier directory & purchase history'));
assert.ok(packageJson.scripts['audit:seller-purchasing']);

const settlement=read('../supabase/migrations/20261225240000_seller_supplier_payment_settlement.sql');
assert.ok(settlement.includes('seller_store_supplier_payments'));
assert.ok(settlement.includes('record_seller_supplier_payment'));
assert.ok(settlement.includes('Only store owners and managers can record supplier payments'));
assert.ok(settlement.includes('Payment exceeds the outstanding supplier balance'));
assert.ok(settlement.includes('for update'));
assert.ok(settlement.includes('enable row level security'));
assert.ok(settlement.includes('capture_initial_supplier_purchase_payment'));
assert.ok(ui.includes('record_seller_supplier_payment'));
assert.ok(ui.includes('Record supplier payment'));
assert.ok(ui.includes('Save payment record'));
assert.ok(ui.includes('supplierPayments.filter'));


const refunds=read('../supabase/migrations/20261225250000_seller_order_refund_ledger.sql');
const ordersUi=read('../src/pages/Studio/SellerOrdersManager.tsx');
assert.ok(refunds.includes('seller_store_order_refunds'));
assert.ok(refunds.includes('record_seller_store_order_refund'));
assert.ok(refunds.includes('Only store owners and managers can record order refunds'));
assert.ok(refunds.includes('Refund exceeds the remaining refundable order balance'));
assert.ok(refunds.includes('payment_status<>\u0027verified\u0027'));
assert.ok(refunds.includes('for update'));
assert.ok(refunds.includes('enable row level security'));
assert.ok(ordersUi.includes('seller_store_order_refunds'));
assert.ok(ordersUi.includes('record_seller_store_order_refund'));
assert.ok(ordersUi.includes('Refund ledger'));
assert.ok(ordersUi.includes('MÉZORIA does not transfer funds'));
console.log('Seller purchasing, supplier settlement and order refund audits passed.');


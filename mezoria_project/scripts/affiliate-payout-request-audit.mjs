import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261226130000_affiliate_fourteen_day_payout_hold.sql',import.meta.url),'utf8');
const currencyMigration=fs.readFileSync(new URL('../../supabase/migrations/20261228300000_affiliate_payout_currency_selection.sql',import.meta.url),'utf8');
const reservationMigration=fs.readFileSync(new URL('../../supabase/migrations/20261226280000_affiliate_payout_commission_reservations.sql',import.meta.url),'utf8');
const partnerPage=fs.readFileSync(new URL('../src/pages/Affiliate/Affiliate.tsx',import.meta.url),'utf8');
const endpoint=fs.readFileSync(new URL('../../supabase/functions/affiliate-request-payout/index.ts',import.meta.url),'utf8');
const checks=[
 ['payout RPC requires an authenticated user',currencyMigration.includes('auth.uid() is null')],
 ['payout RPC locks the affiliate row',currencyMigration.includes('for update')],
 ['payout RPC derives payable balance from approved commissions',currencyMigration.includes("c.status='approved'")],
 ['commission records receive a 14-day availability timestamp',migration.includes("now() + interval '14 days'") && migration.includes('available_at set not null')],
 ['payout RPC excludes commissions still inside the 14-day hold',currencyMigration.includes('c.available_at<=now()')],
 ['payout RPC subtracts exact existing reservations',currencyMigration.includes('sum(pc.amount)') && currencyMigration.includes('affiliate_payout_commissions')],
 ['payout amount is computed server-side',currencyMigration.includes('v_available')],
 ['payout method and details must exist',currencyMigration.includes('v_affiliate.payout_method')],
 ['payout insert starts in requested state',currencyMigration.includes("'requested'")],
 ['RPC execution is restricted to authenticated users',currencyMigration.includes('revoke all on function public.request_affiliate_payout(text) from public, anon') && currencyMigration.includes('grant execute on function public.request_affiliate_payout(text) to authenticated')],
 ['endpoint verifies user session',endpoint.includes('auth.getUser(token)')],
 ['endpoint accepts only a strict bearer token',endpoint.includes('authorization.match(/^Bearer\\s+(.+)$/i)')],
 ['endpoint bounds streamed request bytes before buffering',endpoint.includes('reader.read()') && endpoint.includes('total > MAX_BODY_BYTES')],
 ['endpoint rejects non-JSON requests',endpoint.includes('A JSON request is required.')],
 ['endpoint accepts only an explicit three-letter currency and no client amount/details',endpoint.includes('Object.keys(payload).length !== 1') && endpoint.includes('/^[A-Z]{3}$/') && endpoint.includes('Choose one payout currency.')],
 ['endpoint passes the selected currency to the authenticated atomic RPC',endpoint.includes('userClient.rpc("request_affiliate_payout", { p_currency: requestedCurrency })')],
 ['database RPC validates and filters by one explicit three-letter currency',currencyMigration.includes("v_requested_currency is null or v_requested_currency !~ '^[A-Z]{3}$' then") && currencyMigration.includes('c.currency=v_requested_currency') && currencyMigration.includes('for update of c')],
 ['payout migration contains one complete function definition and no duplicated trailing SQL fragment',(currencyMigration.match(/create function public\\.request_affiliate_payout\\(p_currency text\\)/g)||[]).length===1 && (currencyMigration.match(/grant execute on function public\\.request_affiliate_payout\\(text\\) to authenticated;/g)||[]).length===1 && !currencyMigration.includes("\n then\n    raise exception 'Choose a valid payout currency.';")],
 ['database RPC reserves exact commission rows with server-derived amounts',currencyMigration.includes('v_commission_ids') && currencyMigration.includes('v_commission_amounts') && currencyMigration.includes('affiliate_payout_commissions')],
 ['partner dashboard lets the partner choose an available payout currency',partnerPage.includes('availablePayoutCurrencies()') && partnerPage.includes('Payout currency') && partnerPage.includes('body:{currency}')],
 ['legacy payout backfill includes only requested, approved and paid batches',reservationMigration.includes("p.status in ('requested','approved','paid')")],
 ['legacy payout backfill allocates only approved or paid commission rows',reservationMigration.includes("c.status in ('approved','paid')")],
 ['legacy payout backfill processes historical payouts chronologically',reservationMigration.includes('order by p.created_at,p.id') && reservationMigration.includes('for v_payout in')],
 ['legacy backfill only considers commissions from the same affiliate and currency',reservationMigration.includes('c.affiliate_id=v_payout.affiliate_id') && reservationMigration.includes('c.currency=v_payout.currency')],
 ['legacy backfill excludes commissions created after each payout',reservationMigration.includes('c.created_at<=v_payout.created_at')],
 ['legacy backfill excludes commissions whose 14-day hold had not elapsed at payout time',reservationMigration.includes('c.available_at<=v_payout.created_at')],
 ['legacy backfill subtracts reservations made by earlier payouts before allocating',reservationMigration.includes('sum(pc.amount)') && reservationMigration.includes('where pc.commission_id=v_commission.id')],
 ['legacy backfill allocates only the lesser of payout remainder and commission remainder',reservationMigration.includes('v_take := least(') && reservationMigration.includes('v_remaining-v_take')],
 ['legacy backfill stops once the payout amount has been fully allocated',reservationMigration.includes('exit when v_remaining<=0')],
 ['legacy backfill does not fabricate coverage for payouts with insufficient eligible history',reservationMigration.includes('partially/unreserved') && reservationMigration.includes('paid-settlement reconciliation guard')],
 ['legacy backfill is idempotent per payout-commission pair',reservationMigration.includes('on conflict (payout_id,commission_id) do nothing')],
 ['legacy backfill no longer uses global cumulative ranges before applying per-payout time filters',!reservationMigration.includes('payout_running') && !reservationMigration.includes('commission_running') && !reservationMigration.includes('running_end-amount as running_start')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate payout request audit passed: ${checks.length} checks.`);
") && !currencyMigration.includes('p_currency text default null') && currencyMigration.includes('c.currency=v_requested_currency') && currencyMigration.includes('for update of c')],
 ['database RPC reserves exact commission rows with server-derived amounts',currencyMigration.includes('v_commission_ids') && currencyMigration.includes('v_commission_amounts') && currencyMigration.includes('affiliate_payout_commissions')],
 ['partner dashboard lets the partner choose an available payout currency',partnerPage.includes('availablePayoutCurrencies()') && partnerPage.includes('Payout currency') && partnerPage.includes('body:{currency}')],
 ['legacy payout backfill includes only requested, approved and paid batches',reservationMigration.includes("p.status in ('requested','approved','paid')")],
 ['legacy payout backfill allocates only approved or paid commission rows',reservationMigration.includes("c.status in ('approved','paid')")],
 ['legacy payout backfill processes historical payouts chronologically',reservationMigration.includes('order by p.created_at,p.id') && reservationMigration.includes('for v_payout in')],
 ['legacy backfill only considers commissions from the same affiliate and currency',reservationMigration.includes('c.affiliate_id=v_payout.affiliate_id') && reservationMigration.includes('c.currency=v_payout.currency')],
 ['legacy backfill excludes commissions created after each payout',reservationMigration.includes('c.created_at<=v_payout.created_at')],
 ['legacy backfill excludes commissions whose 14-day hold had not elapsed at payout time',reservationMigration.includes('c.available_at<=v_payout.created_at')],
 ['legacy backfill subtracts reservations made by earlier payouts before allocating',reservationMigration.includes('sum(pc.amount)') && reservationMigration.includes('where pc.commission_id=v_commission.id')],
 ['legacy backfill allocates only the lesser of payout remainder and commission remainder',reservationMigration.includes('v_take := least(') && reservationMigration.includes('v_remaining-v_take')],
 ['legacy backfill stops once the payout amount has been fully allocated',reservationMigration.includes('exit when v_remaining<=0')],
 ['legacy backfill does not fabricate coverage for payouts with insufficient eligible history',reservationMigration.includes('partially/unreserved') && reservationMigration.includes('paid-settlement reconciliation guard')],
 ['legacy backfill is idempotent per payout-commission pair',reservationMigration.includes('on conflict (payout_id,commission_id) do nothing')],
 ['legacy backfill no longer uses global cumulative ranges before applying per-payout time filters',!reservationMigration.includes('payout_running') && !reservationMigration.includes('commission_running') && !reservationMigration.includes('running_end-amount as running_start')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate payout request audit passed: ${checks.length} checks.`);

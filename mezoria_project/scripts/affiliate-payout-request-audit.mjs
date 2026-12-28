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
 ['database RPC validates and filters by the requested currency without combining currencies',currencyMigration.includes("v_requested_currency !~ '^[A-Z]{3}$'") && currencyMigration.includes('c.currency=v_requested_currency') && currencyMigration.includes('for update of c')],
 ['database RPC reserves exact commission rows with server-derived amounts',currencyMigration.includes('v_commission_ids') && currencyMigration.includes('v_commission_amounts') && currencyMigration.includes('affiliate_payout_commissions')],
 ['partner dashboard lets the partner choose an available payout currency',partnerPage.includes('availablePayoutCurrencies()') && partnerPage.includes('Payout currency') && partnerPage.includes('body:{currency}')],
 ['legacy payout backfill includes only requested, approved and paid batches',reservationMigration.includes("p.status in ('requested','approved','paid')")],
 ['legacy payout backfill allocates only approved or paid commission rows',reservationMigration.includes("c.status in ('approved','paid')")],
 ['legacy backfill FIFO windows are partitioned by affiliate and currency',reservationMigration.includes('partition by p.affiliate_id,p.currency order by p.created_at,p.id') && reservationMigration.includes('partition by c.affiliate_id,c.currency order by c.created_at,c.id')],
 ['legacy backfill never crosses payout and commission currencies',reservationMigration.includes('c.affiliate_id=p.affiliate_id and c.currency=p.currency')],
 ['legacy backfill excludes commissions created after their payout',reservationMigration.includes('c.created_at<=p.created_at')],
 ['legacy backfill excludes commissions whose 14-day hold had not elapsed at payout time',reservationMigration.includes('c.available_at<=p.created_at')],
 ['legacy backfill allocates only the overlap of FIFO payout and commission ranges',reservationMigration.includes('greatest(0,least(p.running_end,c.running_end)-greatest(p.running_start,c.running_start))')],
 ['legacy backfill is idempotent per payout-commission pair',reservationMigration.includes('on conflict (payout_id,commission_id) do nothing')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate payout request audit passed: ${checks.length} checks.`);

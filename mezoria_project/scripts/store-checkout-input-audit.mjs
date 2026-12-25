import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../supabase/functions/create-order/index.ts',import.meta.url),'utf8');
const atomicCheckout=readFileSync(new URL('../../supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql',import.meta.url),'utf8');
const variantCheckout=readFileSync(new URL('../../supabase/migrations/20261224230000_hoodie_product_variants.sql',import.meta.url),'utf8');
const courseCheckout=readFileSync(new URL('../../supabase/migrations/20261225050000_atomic_course_checkout.sql',import.meta.url),'utf8');
const checks=[
 ['store checkout rejects non-string referral codes',/typeof rawReferralCode===\"string\"\?rawReferralCode\.trim\(\):\"\"/.test(source)&&/typeof rawReferralCode!==\"string\"/.test(source)],
 ['store checkout validates referral length before lookup',/referralCode\.length<3\|\|referralCode\.length>64/.test(source)],
 ['store checkout allowlists referral characters',/\^\[a-zA-Z0-9_-\]\+\$/.test(source)],
 ['store checkout does not silently truncate referral codes',!/referralCode=.*\.slice\(/.test(source)],
 ['store checkout validates product UUIDs before database lookup',/!\/\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-8\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}\$\/i\.test\(id\)/.test(source)],
 ['store checkout continues to validate variant UUIDs',/test\(variantId\)/.test(source)],
 ['store checkout keeps body-size limit',/MAX_BODY_BYTES=16\*1024/.test(source)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Store checkout input audit failed: '+name);
console.log('Store checkout input audit passed ('+checks.length+' assertions).');

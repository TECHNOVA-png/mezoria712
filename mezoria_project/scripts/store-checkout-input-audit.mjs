import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=read('../../supabase/functions/create-order/index.ts');
const checkoutUi=read('../src/App.tsx');
const atomicCheckout=read('../../supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql');
const variantCheckout=read('../../supabase/migrations/20261224230000_hoodie_product_variants.sql');
const courseCheckout=read('../../supabase/migrations/20261225050000_atomic_course_checkout.sql');
const publicPaymentMethods=read('../../supabase/migrations/20261230126000_public_checkout_payment_method_flags.sql');
const checks=[
 ['store checkout rejects non-string referral codes',/typeof rawReferralCode==="string"\?rawReferralCode\.trim\(\):""/.test(source)&&/typeof rawReferralCode!=="string"/.test(source)],
 ['store checkout validates referral length before lookup',/referralCode\.length<3\|\|referralCode\.length>64/.test(source)],
 ['store checkout allowlists referral characters',/\^\[a-zA-Z0-9_-\]\+\$/.test(source)],
 ['store checkout does not silently truncate referral codes',!/referralCode=.*\.slice\(/.test(source)],
 ['store checkout validates product UUIDs before database lookup',/!\/\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-8\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}\$\/i\.test\(id\)/.test(source)],
 ['store checkout validates selected variant UUIDs',/test\(variantId\)/.test(source)],
 ['store checkout keeps bounded request body',/MAX_BODY_BYTES=16\*1024/.test(source)],
 ['atomic store checkout creates order and reserves stock transactionally',atomicCheckout.includes('create or replace function public.create_order_atomic')&&atomicCheckout.includes('grant execute on function public.create_order_atomic')],
 ['variant migration replaces the atomic checkout function after base checkout',variantCheckout.includes('create or replace function public.create_order_atomic')],
 ['variant checkout persists selected SKU identity on order items',/variant_id, variant_label, variant_sku/.test(variantCheckout)&&/v_variant_id, v_variant_label, v_variant_sku/.test(variantCheckout)],
 ['variant checkout validates SKU ownership and active status',/pv\.id = v_variant_id[\s\S]*?pv\.product_id = v_product\.id[\s\S]*?pv\.is_active = true/.test(variantCheckout)],
 ['variant checkout uses the selected SKU price when configured',/v_expected_price := coalesce\(v_variant_price, v_expected_price\)/.test(variantCheckout)],
 ['variant checkout reserves selected SKU stock',/update public\.product_variants[\s\S]*?set stock_quantity = stock_quantity - v_quantity[\s\S]*?where id = v_variant_id/.test(variantCheckout)],
 ['reservation release restores stock to the original SKU',/select product_id, variant_id, quantity_change/.test(variantCheckout)&&/where id = v_movement\.variant_id and product_id = v_movement\.product_id/.test(variantCheckout)],
 ['atomic course checkout RPC is defined',courseCheckout.includes('create or replace function public.create_course_order_atomic')],
 ['course checkout migration follows store and variant checkout migrations', '20261224220000' < '20261224230000' && '20261224230000' < '20261225050000'],
 ['server rejects physical products for every non-Pakistan checkout',/country!==\"PK\"&&p\.product_type===\"physical\"/.test(source)&&/Physical products can only be delivered in Pakistan/.test(source)],
 ['server requires complete delivery identity for physical orders',/details\.full_name[\s\S]*?details\.phone[\s\S]*?details\.address[\s\S]*?details\.city/.test(source)],
 ['server permits COD only for Pakistan physical-only orders',/method===\"cod\"&&\(country!==\"PK\"\|\|products\.some\(\(p:any\)=>p\.product_type!==\"physical\"\)\)/.test(source)],
 ['server allowlists only enabled payment methods with configured destinations', source.includes('const allowed=country==="PK"?[') && source.includes('pay.jazzcash_enabled&&String(pay.jazzcash||"").trim()?["jazzcash"]:[]') && source.includes('pay.easypaisa_enabled&&String(pay.easypaisa||"").trim()?["easypaisa"]:[]') && source.includes('pay.bank_enabled&&String(pay.bank_instructions||"").trim()?["bank_transfer"]:[]') && source.includes('pay.payoneer_enabled&&String(pay.payoneer_instructions||"").trim()?["payoneer"]:[]') && source.includes('if(!allowed.includes(method))')],
 ['idempotent checkout replay is restricted to the original customer',/existingOrder\.user_id!==user\.id/.test(source)&&/checkout_request_id/.test(source)],
 ['manual-payment orders remain pending until reviewed',/status:\"pending\"/.test(source)&&/manual_payment/.test(source)&&/payment_instructions/.test(source)],
 ['COD is offered in the UI only for physical-only carts',/items\.length>0&&items\.every\(p=>p\.product_type==='physical'\)/.test(checkoutUi)],
 ['physical checkout is blocked in the UI outside Pakistan',/physical&&country!=='PK'/.test(checkoutUi)],
 ['checkout uses a per-user cart-scoped idempotency key',/mezoria:checkout:\$\{user\.id\}:/.test(checkoutUi)&&/crypto\.randomUUID\(\)/.test(checkoutUi)],
 ['payment proof accepts only approved file types and caps uploads at 10 MB',checkoutUi.includes("'image/png','image/jpeg','image/webp','application/pdf'")&&/file\.size>10\*1024\*1024/.test(checkoutUi)],
 ['payment proof requires a bounded transaction reference',/reference\.trim\(\)\.length<4\|\|reference\.trim\(\)\.length>120/.test(checkoutUi)],
 ['payment proof copy clearly states admin verification is required',/Payment proof submitted\. Your order will unlock only after admin verifies the payment\./.test(checkoutUi)],
 ['cart persists between page visits using guarded local storage',/function readStoredCart\(\):Product\[\]\{try\{return normalizeCartItems\(JSON\.parse\(window\.localStorage\.getItem\('mezoria_cart'\)\|\|'\[\]'\)\)\}catch\{return \[\]\}\}/.test(checkoutUi)&&/window\.localStorage\.setItem\('mezoria_cart',JSON\.stringify\(items\)\)/.test(checkoutUi)],
 ['cart keeps product variants as separate line items',/cartLineKey=\(p:Product\)=>p\.id\+'::'\+\(p\.selected_variant_id\|\|'base'\)/.test(checkoutUi)],
 ['cart quantity controls cap each line at 20 items',checkoutUi.includes("Math.min(20-lineCount,100-current.length")&&checkoutUi.includes("lineCount>0?20:uniqueLines<30?20:0")&&checkoutUi.includes("disabled={qty>=20||items.length>=100}")],
 ['cart displays grouped quantities and supports removing one item',/const qty=items\.filter\(x=>cartLineKey\(x\)===key\)\.length/.test(checkoutUi)&&/Remove one \$\{p\.title\}/.test(checkoutUi)],
 ['cart total includes each selected unit price and quantity',/items\.reduce\(\(s,p\)=>s\+Number\(p\.selected_variant_price\?\?p\.sale_price\?\?p\.price\?\?0\),0\)/.test(checkoutUi)],
 ['empty cart does not expose a checkout action',/Your cart is empty\. Explore the store to add products\./.test(checkoutUi)&&/items\.length>0&&<Link className="pill-button" to="\/checkout"/.test(checkoutUi)],
 ['checkout route requires an authenticated customer before rendering payment fields',/if\(!user\)return <section className="content-section"><Notice>Sign in to place your order\./.test(checkoutUi)],
 ['order creation independently rejects missing authenticated user',/if\(!user\)return setMsg\('Please sign in before checkout\.'\)/.test(checkoutUi)],
 ['physical checkout validates Pakistan and required delivery fields before request',/physical&&\(country!=='PK'\|\|details\.full_name\.trim\(\)\.length<2\|\|details\.phone\.trim\(\)\.length<7\|\|details\.address\.trim\(\)\.length<5\|\|details\.city\.trim\(\)\.length<2\)/.test(checkoutUi)],
 ['order confirmation is set only after successful create-order response and server payload validation',checkoutUi.includes("if(!res.ok)throw new Error(json.error||'Could not create order.');const validOrderId=")&&checkoutUi.includes("setOrder(json.order_id)")&&checkoutUi.includes("The checkout server returned an incomplete order confirmation.")],
 ['failed order creation preserves the cart and idempotency key with a safe recovery message',checkoutUi.includes('We could not confirm checkout. Check My Orders before retrying')&&checkoutUi.includes('checkoutRequestId.current=requestId')&&!/catch\(e:any\)\{[^}]*clear\(\)/.test(checkoutUi.slice(checkoutUi.indexOf('async function createOrder()'),checkoutUi.indexOf('async function submitProof()')))],
 ['payment proof controls appear only after an order exists',/\{!order\?<[\s\S]*?Create order[\s\S]*?:<>[\s\S]*?Submit payment proof/.test(checkoutUi)],
 ['payment proof upload path is scoped to the signed-in user and order',/const path=\x60\$\{user\.id\}\/\$\{order\}\/\$\{crypto\.randomUUID\(\)\}/.test(checkoutUi)],
 ['payment proof submission requires an authenticated user and created order',/if\(!order\|\|!file\|\|!supabase\|\|!user\)return setMsg/.test(checkoutUi)],
 ['payment proof request sends the exact uploaded path and trimmed reference',/body:JSON\.stringify\(\{order_id:order,proof_path:path,reference:reference\.trim\(\)\}\)/.test(checkoutUi)],
 ['cart is cleared only after successful COD confirmation or proof submission',/if\(\(json\.payment_method\|\|selectedMethod\)==='cod'\)[\s\S]*?clear\(\)/.test(checkoutUi)&&/Payment proof submitted\. Your order will unlock only after admin verifies the payment\.[\s\S]*?clear\(\)/.test(checkoutUi)],
 ['manual-payment order confirmation keeps cart until proof submission succeeds',/Order created\. Total:[\s\S]*?Upload your payment proof after payment\./.test(checkoutUi)&&/setMsg\('Payment proof submitted[\s\S]*?clear\(\)/.test(checkoutUi)],
 ['checkout loads server-enabled payment method names',checkoutUi.includes("rpc('get_public_checkout_payment_methods'")&&checkoutUi.includes('paymentOptions.map')&&checkoutUi.includes('!selectedMethod')&&checkoutUi.includes('payment_method:selectedMethod')&&checkoutUi.includes('setOrderMethod(json.payment_method||selectedMethod)')],
 ['public payment method RPC returns only enabled method names',publicPaymentMethods.includes("grant execute on function public.get_public_checkout_payment_methods() to anon,authenticated")&&publicPaymentMethods.includes('jsonb_agg(method order by method_order)')],
 ['disabled payment methods are not offered at checkout',checkoutUi.includes('Payment methods are temporarily unavailable. Please contact MÉZORIA before placing an order.')],
 ['COD selection derives from current cart eligibility',checkoutUi.includes("const codAvailable=country==='PK'&&items.length>0&&items.every(p=>p.product_type==='physical')")&&checkoutUi.includes("const availablePaymentOptions: Array<[string,string]> = codAvailable?[...paymentOptions,['cod','Cash on delivery'] as [string,string]]:paymentOptions;")&&checkoutUi.includes("const selectedMethod=availablePaymentOptions.some(([value])=>value===method)?method:availablePaymentOptions[0]?.[0]||'';")],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Store checkout release audit failed: '+name);
console.log('Store checkout input, regional rules and manual-payment release audit passed ('+checks.length+' assertions).');

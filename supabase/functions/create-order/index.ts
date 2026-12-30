import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const cors={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const MAX_BODY_BYTES=16*1024;
class PayloadTooLarge extends Error {}
class UnsupportedMediaType extends Error {}
class CheckoutValidationError extends Error {}
async function readBoundedJson(req:Request):Promise<unknown>{
 const type=req.headers.get("Content-Type")||"";
 if(!/^application\/json(?:;|$)/i.test(type))throw new UnsupportedMediaType();
 const declared=Number(req.headers.get("Content-Length")||0);
 if(Number.isFinite(declared)&&declared>MAX_BODY_BYTES)throw new PayloadTooLarge();
 if(!req.body)throw new Error("Request body is required.");
 const reader=req.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY_BYTES){await reader.cancel();throw new PayloadTooLarge();}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
Deno.serve(withCors(async (req: Request) => {
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return json({error:"Authentication required"},401);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`} }});
  const {data:{user},error:authErr}=await userClient.auth.getUser(token);
  if(authErr||!user)return json({error:"Invalid session"},401);
  const parsed=await readBoundedJson(req);
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return json({error:"Invalid checkout request."},400);
  const body=parsed as Record<string,any>;
  const checkoutRequestId=String(body.checkout_request_id||"");
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(checkoutRequestId))return json({error:"Refresh checkout and try again. A valid checkout request key is required."},400);
  const items=Array.isArray(body.items)?body.items:[];const method=String(body.payment_method||"");const rawReferralCode=body.referral_code;const referralCode=typeof rawReferralCode==="string"?rawReferralCode.trim():"";const rawCampaignCode=body.campaign_code;const campaignCode=typeof rawCampaignCode==="string"?rawCampaignCode.trim().toUpperCase():"";if(campaignCode&&!/^[A-Z0-9_-]{3,32}$/.test(campaignCode))return json({error:"Affiliate campaign code is invalid."},400);if(rawReferralCode!==undefined&&rawReferralCode!==null&&rawReferralCode!==""&&(typeof rawReferralCode!=="string"||referralCode.length<3||referralCode.length>64||!/^[a-zA-Z0-9_-]+$/.test(referralCode)))return json({error:"Enter a valid affiliate referral code."},400);const country=String(body.country_code||"PK").toUpperCase();
  if(!/^[A-Z]{2}$/.test(country))return json({error:"Select a valid country."},400);
  const currency=country==="PK"?"PKR":"USD";
  if(!items.length||items.length>30)return json({error:"Add at least one product to your order."},400);
  const normalized=new Map<string,{product_id:string;variant_id:string|null;quantity:number}>();for(const item of items){const id=String(item?.product_id||"");const variantId=item?.variant_id?String(item.variant_id):null;const raw=Number(item?.quantity??1);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!Number.isInteger(raw)||raw<1||raw>20||(variantId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(variantId)))return json({error:"Each product needs a valid quantity and hoodie variant selection."},400);const key=id+"::"+(variantId||"base");const existing=normalized.get(key);normalized.set(key,{product_id:id,variant_id:variantId,quantity:(existing?.quantity||0)+raw});}if([...normalized.values()].some(item=>item.quantity>20))return json({error:"Maximum 20 units per product variant per order."},400);const ids=[...new Set([...normalized.values()].map(item=>item.product_id))];const variantIds=[...new Set([...normalized.values()].map(item=>item.variant_id).filter(Boolean) as string[])];
  const admin=createClient(url,service);
  const {error:expiryError}=await admin.rpc("expire_checkout_inventory_reservations");
  if(expiryError)return json({error:"Checkout inventory service is temporarily unavailable. Please try again shortly."},503);
  const [currencySettingsResult,paymentSettingsResult]=await Promise.all([
   admin.from("site_settings").select("value").eq("key","currency_settings").maybeSingle(),
   admin.from("site_settings").select("value").eq("key","payment_settings").maybeSingle()
  ]);
  if(currencySettingsResult.error||paymentSettingsResult.error)return json({error:"Checkout settings could not be verified. Please try again shortly."},503);
  const rate=Number(currencySettingsResult.data?.value?.usd_to_pkr_rate);
  if(!Number.isFinite(rate)||rate<1)return json({error:"Currency conversion is not configured. Please contact MÉZORIA before placing an order."},503);
  const pay=paymentSettingsResult.data?.value||{};
  const paymentInstructions=(selectedMethod:string)=>{
   if(selectedMethod==="cod")return "Cash on delivery: pay the courier in cash when your parcel arrives. Admin will confirm collection before the order is marked paid.";
   if(selectedMethod==="jazzcash")return `JazzCash: Send payment to ${pay.jazzcash}. Use order ID as payment reference.`;
   if(selectedMethod==="easypaisa")return `Easypaisa: Send payment to ${pay.easypaisa}. Use order ID as payment reference.`;
   if(selectedMethod==="bank_transfer")return pay.bank_instructions||"Bank transfer details are not configured yet. Contact MÉZORIA before sending payment.";
   if(selectedMethod==="payoneer")return pay.payoneer_instructions||"Payoneer details are not configured yet. Contact MÉZORIA before sending payment.";
   return "Payment instructions are not configured. Contact MÉZORIA support before sending payment.";
  };
  const {data:existingOrder,error:existingOrderError}=await admin.from("orders")
   .select("id,user_id,status,total,currency,payment_provider,metadata,inventory_reservation_released_at")
   .eq("checkout_request_id",checkoutRequestId).maybeSingle();
  if(existingOrderError)return json({error:"Could not verify the previous checkout attempt. Please contact MÉZORIA support."},503);
  if(existingOrder){
   if(existingOrder.user_id!==user.id)return json({error:"This checkout request key cannot be reused."},409);
   if(existingOrder.inventory_reservation_released_at||existingOrder.status==="failed")return json({error:"This checkout reservation has expired. Start a new checkout."},409);
   if(existingOrder.status!=="pending")return json({error:`This order is already ${existingOrder.status}. Open your orders to continue.`},409);
   const existingMethod=String(existingOrder.payment_provider||method);
   return json({order_id:existingOrder.id,total:Number(existingOrder.total),shipping_amount:Number(existingOrder.metadata?.shipping_amount||0),currency:existingOrder.currency,status:existingOrder.status,country_code:existingOrder.metadata?.country_code||country,payment_method:existingMethod,payment_instructions:paymentInstructions(existingMethod),exchange_rate:Number(existingOrder.metadata?.exchange_rate||rate),replayed:true});
  }
  const allowed=country==="PK"?[
   ...(pay.jazzcash_enabled&&String(pay.jazzcash||"").trim()?["jazzcash"]:[]),
   ...(pay.easypaisa_enabled&&String(pay.easypaisa||"").trim()?["easypaisa"]:[]),
   ...(pay.bank_enabled&&String(pay.bank_instructions||"").trim()?["bank_transfer"]:[]),"cod"
  ]:(pay.payoneer_enabled&&String(pay.payoneer_instructions||"").trim()?["payoneer"]:[]);
  if(!allowed.includes(method))return json({error:"This payment method is not enabled for the selected country. Please choose another method or contact MÉZORIA."},400);
  const {data:products,error:pErr}=await admin.from("products").select("id,title,price,sale_price,currency,status,product_type,download_object_path,track_inventory,stock_quantity").in("id",ids);
  if(pErr||!products||products.length!==ids.length)return json({error:"One or more products are unavailable"},400);
  const {data:variantRows,error:variantError}=variantIds.length?await admin.from("product_variants").select("id,product_id,size,color,sku,price,stock_quantity,is_active").in("id",variantIds):{data:[],error:null};
  if(variantError||!variantRows||variantRows.length!==variantIds.length)return json({error:"A selected hoodie size or colour is no longer available. Refresh the product page."},409);
  const variantsById=new Map((variantRows||[]).map((variant:any)=>[variant.id,variant]));
  let affiliate:any=null;let affiliateCampaign:any=null;const visitorId=typeof body.visitor_id==="string"?body.visitor_id.trim():"";if(referralCode&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)){const {data:found,error:affiliateError}=await admin.from("affiliates").select("id,user_id,referral_code,commission_rate,status").eq("referral_code",referralCode).eq("status","approved").maybeSingle();if(affiliateError)return json({error:"Could not verify referral code. Please retry."},503);if(found&&found.user_id!==user.id){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(visitorId));const visitorHash=Array.from(new Uint8Array(digest),(byte)=>byte.toString(16).padStart(2,"0")).join("");const {data:attribution,error:attributionError}=await admin.from("affiliate_referral_sessions").select("campaign_id,campaign_code,campaign_rate,campaign_eligible_types").eq("affiliate_id",found.id).eq("visitor_hash",visitorHash).gt("expires_at",new Date().toISOString()).maybeSingle();if(attributionError)return json({error:"Referral attribution could not be verified."},503);if(attribution){affiliate=found;if(attribution.campaign_id)affiliateCampaign={id:attribution.campaign_id,campaign_code:attribution.campaign_code,commission_rate:attribution.campaign_rate,eligible_product_types:attribution.campaign_eligible_types};}}}
  const byId=new Map(products.map((p:any)=>[p.id,p]));
  const orderItems=[...normalized.values()].map(({product_id:productId,variant_id:variantId,quantity})=>{const p:any=byId.get(productId);if(!p||p.status!=="published")throw new CheckoutValidationError("A selected product is not available.");if(country!=="PK"&&p.product_type==="physical")throw new Error("Hoodies and physical products are currently available in Pakistan only.");const variant:any=variantId?variantsById.get(variantId):null;if(variantId&&(!variant||variant.product_id!==p.id||variant.is_active!==true))throw new CheckoutValidationError("The selected hoodie size or colour is no longer available.");let price=Number(variant?.price??p.sale_price??p.price??0);const base=String(p.currency||"USD").toUpperCase();if(base!=="USD"&&base!=="PKR")throw new CheckoutValidationError("This product has an unsupported currency.");if(currency==="PKR"&&base==="USD")price*=rate;if(currency==="USD"&&base==="PKR")price/=rate;price=Math.round(price*100)/100;return {product_id:p.id,variant_id:variantId,product_title:p.title,quantity,unit_price:price,line_total:Math.round(price*quantity*100)/100};});
  if(method==="cod"&&(country!=="PK"||products.some((p:any)=>p.product_type!=="physical")))return json({error:"Cash on delivery is only available for physical-product-only orders delivered in Pakistan."},400);
  for(const p of products){if(p.product_type==="physical")continue;const objectPath=String(p.download_object_path||"");if(!objectPath)return json({error:`"${p.title}" is not ready for sale yet: its customer download has not been uploaded.`},409);const parts=objectPath.split("/");const objectName=parts.pop()||"";const folder=parts.join("/");const {data:stored,error:storageError}=await admin.storage.from("product-files").list(folder,{limit:100,search:objectName});if(storageError||!stored?.some((f:any)=>f.name===objectName))return json({error:`"${p.title}" cannot be ordered yet because its private download file is missing.`},409);}
  const details=body.customer_details||{};if(products.some((p:any)=>p.product_type==="physical")){if(country!=="PK")return json({error:"Physical products can only be delivered in Pakistan."},400);if(String(details.full_name||"").trim().length<2||String(details.phone||"").trim().length<7||String(details.address||"").trim().length<5||String(details.city||"").trim().length<2)return json({error:"Complete name, phone, street address and city are required for physical delivery."},400);}
  const total=Math.round(orderItems.reduce((sum:any,x:any)=>sum+x.line_total,0)*100)/100;
  const customerName=String(details.full_name||user.user_metadata?.full_name||"").trim()||null;
  const orderMetadata={payment_method:method,fulfillment:method==="cod"?"cash_on_delivery":"manual",country_code:country,customer_details:products.some((p:any)=>p.product_type==="physical")?{full_name:String(details.full_name).trim(),email:String(details.email||user.email||"").trim(),phone:String(details.phone).trim(),address:String(details.address).trim(),city:String(details.city).trim(),province:String(details.province||"").trim(),postal_code:String(details.postal_code||"").trim(),country_code:country,shipping_method:"standard",shipping_amount:0}:null,exchange_rate:rate,base_currency:"USD",...(affiliate?{affiliate_id:affiliate.id,affiliate_referral_code:affiliate.referral_code,affiliate_commission_rate:Number(affiliateCampaign?.commission_rate??affiliate.commission_rate??10),...(affiliateCampaign?{affiliate_campaign_id:affiliateCampaign.id,affiliate_campaign_code:affiliateCampaign.campaign_code,affiliate_campaign_eligible_types:affiliateCampaign.eligible_product_types}: {})}:{})};
  const {data:createdOrder,error:orderError}=await admin.rpc("create_order_atomic",{
   p_checkout_request_id:checkoutRequestId,p_user_id:user.id,p_customer_email:user.email||"",p_customer_name:customerName,
   p_currency:currency,p_total:total,p_payment_provider:method,p_metadata:orderMetadata,
   p_order_items:orderItems,p_payment_event_type:method==="cod"?"cash_on_delivery":"manual_payment"
  });
  if(orderError||!createdOrder?.success){
   const message=orderError?.message||"Could not create order";
   const stockConflict=/has only \d+ unit\(s\) currently in stock|selected product is no longer available|selected hoodie|size and colour|product price changed during checkout|checkout reservation has expired|checkout request key belongs to another customer/i.test(message);
   const shippingConfiguration=/standard delivery pricing is being configured|shipping settings are invalid/i.test(message);
   return json({error:stockConflict||shippingConfiguration?message:"Could not create your order safely. Please try again or contact MÉZORIA support."},stockConflict?409:shippingConfiguration?503:500);
  }
  const effectiveMethod=String(createdOrder.payment_method||method);
  let confirmedShippingAmount=Number(createdOrder.shipping_amount||0);
  if(createdOrder.replayed===true){
   const {data:replayedOrder,error:replayReadError}=await admin.from("orders").select("metadata").eq("id",createdOrder.order_id).maybeSingle();
   if(replayReadError||!replayedOrder)return json({error:"Your order was created, but its saved delivery total could not be reloaded. Open your orders or contact MÉZORIA support."},503);
   confirmedShippingAmount=Number(replayedOrder.metadata?.shipping_amount||0);
  }
  return json({order_id:createdOrder.order_id,total:Number(createdOrder.total),shipping_amount:confirmedShippingAmount,currency:createdOrder.currency,status:"pending",country_code:country,payment_method:effectiveMethod,payment_instructions:paymentInstructions(effectiveMethod),exchange_rate:rate,replayed:createdOrder.replayed===true});
 }catch(e){
  if(e instanceof PayloadTooLarge)return json({error:"Checkout request is too large."},413);
  if(e instanceof UnsupportedMediaType)return json({error:"Send checkout details as JSON."},415);
  if(e instanceof CheckoutValidationError)return json({error:e.message},400);
  console.error("Order creation failed",e);
  return json({error:"Could not create your order. Please try again or contact MÉZORIA support."},500);
 }
}));
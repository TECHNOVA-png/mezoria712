import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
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
Deno.serve(async(req:Request)=>{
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
  const items=Array.isArray(body.items)?body.items:[];const method=String(body.payment_method||"");const referralCode=String(body.referral_code||"").trim().slice(0,80);const country=String(body.country_code||"PK").toUpperCase();
  if(!/^[A-Z]{2}$/.test(country))return json({error:"Select a valid country."},400);
  const currency=country==="PK"?"PKR":"USD";
  if(!items.length||items.length>30)return json({error:"Add at least one product to your order."},400);
  const normalized=new Map<string,number>();for(const item of items){const id=String(item?.product_id||"");const raw=Number(item?.quantity??1);if(!id||!Number.isInteger(raw)||raw<1||raw>20)return json({error:"Each product needs a valid quantity from 1 to 20."},400);normalized.set(id,(normalized.get(id)||0)+raw);}if([...normalized.values()].some(q=>q>20))return json({error:"Maximum 20 units per product per order."},400);const ids=[...normalized.keys()];
  const admin=createClient(url,service);
  const [{data:settings},{data:paymentSettings}]=await Promise.all([
   admin.from("site_settings").select("value").eq("key","currency_settings").maybeSingle(),
   admin.from("site_settings").select("value").eq("key","payment_settings").maybeSingle()
  ]);
  const rate=Number(settings?.value?.usd_to_pkr_rate||276.8);
  if(!Number.isFinite(rate)||rate<1)return json({error:"Currency conversion is not configured"},503);
  const pay=paymentSettings?.value||{};
  const allowed=country==="PK"?[
   ...(pay.jazzcash_enabled&&pay.jazzcash?["jazzcash"]:[]),
   ...(pay.easypaisa_enabled?["easypaisa"]:[]),
   ...(pay.bank_enabled?["bank_transfer"]:[]),"cod"
  ]:(pay.payoneer_enabled?["payoneer"]:[]);
  if(!allowed.includes(method))return json({error:"This payment method is not enabled for the selected country. Please choose another method or contact MÉZORIA."},400);
  const {data:products,error:pErr}=await admin.from("products").select("id,title,price,sale_price,currency,status,product_type,download_object_path,track_inventory,stock_quantity").in("id",ids);
  if(pErr||!products||products.length!==ids.length)return json({error:"One or more products are unavailable"},400);
  let affiliate:any=null;if(referralCode){const {data:found}=await admin.from("affiliates").select("id,referral_code,commission_rate,status").eq("referral_code",referralCode).eq("status","approved").maybeSingle();if(found)affiliate=found;}
  const byId=new Map(products.map((p:any)=>[p.id,p]));
  const orderItems=[...normalized.entries()].map(([productId,quantity])=>{const p:any=byId.get(productId);if(!p||p.status!=="published")throw new CheckoutValidationError("A selected product is not available.");if(country!=="PK"&&p.product_type==="physical")throw new Error("Hoodies and physical products are currently available in Pakistan only.");if(p.track_inventory&&Number(p.stock_quantity)<quantity)throw new CheckoutValidationError(p.title+" has only "+Number(p.stock_quantity)+" unit(s) currently in stock.");let price=Number(p.sale_price??p.price??0);const base=String(p.currency||"USD").toUpperCase();if(base!=="USD"&&base!=="PKR")throw new CheckoutValidationError("This product has an unsupported currency.");if(currency==="PKR"&&base==="USD")price*=rate;if(currency==="USD"&&base==="PKR")price/=rate;price=Math.round(price*100)/100;return {product_id:p.id,product_title:p.title,quantity,unit_price:price,line_total:Math.round(price*quantity*100)/100};});
  if(method==="cod"&&(country!=="PK"||products.some((p:any)=>p.product_type!=="physical")))return json({error:"Cash on delivery is only available for physical-product-only orders delivered in Pakistan."},400);
  for(const p of products){if(p.product_type==="physical")continue;const objectPath=String(p.download_object_path||"");if(!objectPath)return json({error:`"${p.title}" is not ready for sale yet: its customer download has not been uploaded.`},409);const parts=objectPath.split("/");const objectName=parts.pop()||"";const folder=parts.join("/");const {data:stored,error:storageError}=await admin.storage.from("product-files").list(folder,{limit:100,search:objectName});if(storageError||!stored?.some((f:any)=>f.name===objectName))return json({error:`"${p.title}" cannot be ordered yet because its private download file is missing.`},409);}
  const details=body.customer_details||{};if(products.some((p:any)=>p.product_type==="physical")){if(country!=="PK")return json({error:"Physical products can only be delivered in Pakistan."},400);if(String(details.full_name||"").trim().length<2||String(details.phone||"").trim().length<7||String(details.address||"").trim().length<5||String(details.city||"").trim().length<2)return json({error:"Complete name, phone, street address and city are required for physical delivery."},400);}
  const total=Math.round(orderItems.reduce((sum:any,x:any)=>sum+x.line_total,0)*100)/100;
  const instructions=method==="cod"?"Cash on delivery: pay the courier in cash when your parcel arrives. Admin will confirm collection before the order is marked paid.":method==="jazzcash"?`JazzCash: Send payment to ${pay.jazzcash}. Use order ID as payment reference.`:method==="easypaisa"?`Easypaisa: Send payment to ${pay.easypaisa}. Use order ID as payment reference.`:method==="bank_transfer"?(pay.bank_instructions||"Bank transfer details are not configured yet. Contact MÉZORIA before sending payment."):(method==="payoneer"?(pay.payoneer_instructions||"Payoneer details are not configured yet. Contact MÉZORIA before sending payment."):"Payment instructions are not configured. Contact MÉZORIA support before sending payment.");
  const {data:order,error:oErr}=await admin.from("orders").insert({user_id:user.id,customer_email:user.email,customer_name:String(details.full_name||user.user_metadata?.full_name||"").trim()||null,status:"pending",currency,subtotal:total,discount_total:0,total,payment_provider:method,metadata:{payment_method:method,fulfillment:method==="cod"?"cash_on_delivery":"manual",country_code:country,customer_details:products.some((p:any)=>p.product_type==="physical")?{full_name:String(details.full_name).trim(),email:String(details.email||user.email||"").trim(),phone:String(details.phone).trim(),address:String(details.address).trim(),city:String(details.city).trim(),province:String(details.province||"").trim(),postal_code:String(details.postal_code||"").trim(),country_code:country,shipping_method:"standard",shipping_amount:0}:null,exchange_rate:rate,base_currency:"USD",...(affiliate?{affiliate_id:affiliate.id,affiliate_referral_code:affiliate.referral_code,affiliate_commission_rate:Number(affiliate.commission_rate??10)}:{})}}).select("id").single();
  if(oErr||!order)return json({error:oErr?.message||"Could not create order"},500);
  const {error:iErr}=await admin.from("order_items").insert(orderItems.map((x:any)=>({...x,order_id:order.id})));
  if(iErr){await admin.from("orders").delete().eq("id",order.id);return json({error:"Could not save order items"},500);}
  const {error:payErr}=await admin.from("payments").insert({order_id:order.id,provider:method,status:"pending",amount:total,currency,event_type:method==="cod"?"cash_on_delivery":"manual_payment"});
  if(payErr){await admin.from("order_items").delete().eq("order_id",order.id);await admin.from("orders").delete().eq("id",order.id);return json({error:"Could not create payment record"},500);}
  return json({order_id:order.id,total,currency,status:"pending",country_code:country,payment_method:method,payment_instructions:instructions,exchange_rate:rate});
 }catch(e){
  if(e instanceof PayloadTooLarge)return json({error:"Checkout request is too large."},413);
  if(e instanceof UnsupportedMediaType)return json({error:"Send checkout details as JSON."},415);
  if(e instanceof CheckoutValidationError)return json({error:e.message},400);
  console.error("Order creation failed",e);
  return json({error:"Could not create your order. Please try again or contact MÉZORIA support."},500);
 }
});
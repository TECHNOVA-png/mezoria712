import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const cors = {"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(withCors(async (req: Request) => {
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return json({error:"Sign in to enrol in this course."},401);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:{user},error:authError}=await userClient.auth.getUser(token);
  if(authError||!user)return json({error:"Your session is invalid. Please sign in again."},401);
  const body=await req.json();const courseId=String(body.course_id||"");const method=String(body.payment_method||"jazzcash");const referralCode=String(body.referral_code||"").trim().slice(0,64);
  const country=String(body.country_code||"PK").toUpperCase();
  if(!courseId)return json({error:"Choose a course first."},400);
  if(country!=="PK")return json({error:"Course checkout is currently configured for Pakistan. Contact MÉZORIA for international enrolment."},400);
  const admin=createClient(url,service);
  let affiliate:any=null;if(referralCode){if(!/^[a-zA-Z0-9_-]{3,64}$/.test(referralCode))return json({error:"Referral code is invalid."},400);const {data:found,error:affiliateError}=await admin.from("affiliates").select("id,user_id,referral_code,commission_rate,status").eq("referral_code",referralCode).eq("status","approved").maybeSingle();if(affiliateError)return json({error:"Could not verify referral code. Please retry."},503);if(found&&found.user_id!==user.id)affiliate=found;}
  const [{data:course,error:courseError},{data:settings},{data:paymentSettings}] = await Promise.all([
   admin.from("courses").select("id,title,price,currency,status").eq("id",courseId).maybeSingle(),
   admin.from("site_settings").select("value").eq("key","currency_settings").maybeSingle(),
   admin.from("site_settings").select("value").eq("key","payment_settings").maybeSingle()
  ]);
  if(courseError||!course||course.status!=="published")return json({error:"This course is not currently available for enrolment."},404);
  const {data:existingEnrollment,error:enrollmentCheckError}=await admin.from("enrollments").select("id,status").eq("user_id",user.id).eq("course_id",course.id).eq("status","active").maybeSingle();
  if(enrollmentCheckError)return json({error:"Could not verify existing course access."},500);
  if(existingEnrollment)return json({error:"You are already enrolled in this course. Open My Learning to continue."},409);
  const pay=paymentSettings?.value||{};
  const allowed=[...(pay.jazzcash_enabled&&pay.jazzcash?["jazzcash"]:[]),...(pay.easypaisa_enabled&&String(pay.easypaisa||"").trim()?["easypaisa"]:[]),...(pay.bank_enabled&&String(pay.bank_instructions||"").trim()?["bank_transfer"]:[])];
  if(!allowed.includes(method))return json({error:"This payment method is not enabled or its payment instructions are incomplete. Contact MÉZORIA for current payment instructions."},400);
  const rate=Number(settings?.value?.usd_to_pkr_rate||276.8);
  if(!Number.isFinite(rate)||rate<1)return json({error:"Currency conversion is not configured."},503);
  let price=Number(course.price||0);const base=String(course.currency||"PKR").toUpperCase();
  if(base==="USD")price*=rate;else if(base!=="PKR")return json({error:"Unsupported course currency."},400);
  const total=Math.round(price*100)/100;
  if(total<=0)return json({error:"Course price is not configured."},409);
  const instructions=method==="jazzcash"?`JazzCash: Send payment to ${pay.jazzcash}. Use order ID as payment reference.`:method==="bank_transfer"?String(pay.bank_instructions).trim():`Easypaisa: Send payment to ${pay.easypaisa}. Use order ID as payment reference.`;
  const {data:order,error:orderError}=await admin.from("orders").insert({
   user_id:user.id,customer_email:user.email,customer_name:String(user.user_metadata?.full_name||"").trim()||null,
   status:"pending",currency:"PKR",subtotal:total,discount_total:0,total,payment_provider:method,
   metadata:{payment_method:method,fulfillment:"course_enrolment",country_code:"PK",course_id:course.id,...(affiliate?{affiliate_id:affiliate.id,affiliate_referral_code:affiliate.referral_code,affiliate_commission_rate:Number(affiliate.commission_rate??10)}:{})}
  }).select("id").single();
  if(orderError||!order)return json({error:orderError?.message||"Could not create course order."},500);
  const {error:itemError}=await admin.from("order_items").insert({order_id:order.id,course_id:course.id,product_title:course.title,quantity:1,unit_price:total,line_total:total});
  if(itemError){await admin.from("orders").delete().eq("id",order.id);return json({error:"Could not save course order."},500);}
  const {error:paymentError}=await admin.from("payments").insert({order_id:order.id,provider:method,status:"pending",amount:total,currency:"PKR",event_type:"manual_course_payment"});
  if(paymentError){await admin.from("order_items").delete().eq("order_id",order.id);await admin.from("orders").delete().eq("id",order.id);return json({error:"Could not create course payment record."},500);}
  return json({order_id:order.id,total,currency:"PKR",payment_instructions:instructions,status:"pending"});
 }catch(e){return json({error:e instanceof Error?e.message:"Unexpected error"},400);}
}));
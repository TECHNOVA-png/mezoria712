import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return json({error:"Administrator sign-in is required."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Service refund review is not configured."},503);
  const user=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await user.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const {data:role,error:roleError}=await user.from("user_roles").select("role").eq("user_id",auth.user.id).maybeSingle();
  if(roleError)return json({error:"Administrator permissions could not be checked."},500);
  if(role?.role!=="admin")return json({error:"Administrator access required."},403);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>4096)return json({error:"Request is too large."},413);
  const body=JSON.parse(raw);
  if(!body||typeof body!=="object"||Array.isArray(body))return json({error:"A JSON object is required."},400);
  if(typeof body.enquiry_id!=="string"||!UUID.test(body.enquiry_id))return json({error:"A valid service enquiry is required."},400);
  const reference=typeof body.refund_reference==="string"?body.refund_reference.trim():"";
  const reason=typeof body.reason==="string"?body.reason.trim():"";
  if(reference.length<4||reference.length>120||/[\\u0000-\\u001f\\u007f]/.test(reference))return json({error:"Enter the verified refund transaction reference (4–120 characters)."},400);
  if(reason.length<10||reason.length>500)return json({error:"Provide a refund reason between 10 and 500 characters."},400);
  if(body.refund_confirmed!==true)return json({error:"Confirm that the full customer refund has actually been sent."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:enquiry,error:lookupError}=await admin.from("contact_messages").select("id,service_paid_at,service_refunded_at,quoted_amount,quoted_currency,affiliate_id").eq("id",body.enquiry_id).maybeSingle();
  if(lookupError)return json({error:"Service enquiry could not be checked."},500);
  if(!enquiry||!enquiry.affiliate_id||!enquiry.service_paid_at)return json({error:"A paid affiliate-attributed service enquiry is required."},409);
  if(enquiry.service_refunded_at)return json({error:"This service payment has already been refunded."},409);
  const {data,error}=await admin.rpc("record_affiliate_service_refund",{p_enquiry_id:body.enquiry_id,p_refund_reference:reference,p_reason:reason,p_admin_user_id:auth.user.id});
  if(error)return json({error:error.message||"Verified service refund could not be recorded."},409);
  return json({success:true,result:data,message:"Verified full service refund recorded. Any unpaid commission was reversed; paid or payout-reserved commission is flagged for reconciliation."});
 }catch(error){return json({error:error instanceof Error&&error.message==="Unexpected end of JSON input"?"A valid JSON request is required.":"Service refund review could not be completed." ,status:400});}
}));
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return json({error:"Sign in before verifying a domain."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Domain verification is not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>1024)return json({error:"Request is too large."},413);
  let body:Record<string,unknown>;try{body=JSON.parse(raw)}catch{return json({error:"A valid JSON request is required."},400)}
  if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.domain_id!=="string"||!/^[0-9a-f-]{36}$/i.test(body.domain_id))return json({error:"A valid domain ID is required."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:domain,error:domainError}=await admin.from("seller_store_domains").select("id,store_id,domain,verification_token,status").eq("id",body.domain_id).maybeSingle();
  if(domainError||!domain)return json({error:"Domain request was not found."},404);
  const {data:membership,error:membershipError}=await admin.from("seller_store_memberships").select("role,is_active").eq("store_id",domain.store_id).eq("user_id",auth.user.id).eq("is_active",true).maybeSingle();
  if(membershipError||!membership||!["owner","manager"].includes(membership.role))return json({error:"Active store owner or manager access is required."},403);
  if(domain.status==="verified"||domain.status==="active")return json({success:true,status:domain.status,message:"This domain has already been verified."});
  if(domain.status!=="pending_verification")return json({error:"This domain request is no longer awaiting verification."},409);
  const recordName="_mezoria-verification."+domain.domain;
  const dns=await fetch("https://cloudflare-dns.com/dns-query?"+new URLSearchParams({name:recordName,type:"TXT"}),{headers:{accept:"application/dns-json"},signal:AbortSignal.timeout(8000)});
  if(!dns.ok)return json({error:"DNS lookup is temporarily unavailable. Try again shortly."},502);
  const answer=await dns.json() as {Answer?:{type?:number;data?:string}[]};
  const expected="mezoria-verification="+domain.verification_token;
  const found=(answer.Answer||[]).some(item=>item.type===16&&(item.data||"").replace(/^"|"$/g,"").replace(/"\\s*"/g,"")===expected);
  if(!found)return json({success:false,verified:false,message:"DNS TXT record was not found yet. Check the record name and value, then try again."},200);
  const {data:updated,error:updateError}=await admin.from("seller_store_domains").update({status:"verified",verified_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",domain.id).eq("status","pending_verification").select("id,status,verified_at").maybeSingle();
  if(updateError||!updated)return json({error:"Domain verification could not be saved. Refresh and try again."},409);
  await admin.from("seller_store_events").insert({store_id:domain.store_id,actor_user_id:auth.user.id,event_type:"custom_domain_verified",metadata:{domain:domain.domain}});
  return json({success:true,verified:true,status:"verified",message:"DNS ownership verified. MÉZORIA still needs to provision host routing and SSL before this domain can go live."});
 }catch(error){console.error("Seller domain verification failed:",error);return json({error:"Domain verification could not be completed."},500);}
}));

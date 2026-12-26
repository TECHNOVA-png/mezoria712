import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
  if(!token)return json({error:"Sign in before applying."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Affiliate applications are not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>8192)return json({error:"Application is too large."},413);
  let body:Record<string,unknown>;try{const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error();body=parsed;}catch{return json({error:"A valid JSON object is required."},400);}
  const display=typeof body.display_name==="string"?body.display_name.trim():"";
  const followers=body.follower_count;
  const proof=typeof body.follower_proof_url==="string"?body.follower_proof_url.trim():"";
  const primaryPlatform=typeof body.primary_platform==="string"?body.primary_platform.trim():"";
  if(!["Instagram","TikTok","YouTube","Pinterest","Facebook"].includes(primaryPlatform))return json({error:"Choose the primary social account used for follower verification."},400);
  if(!display||display.length>120)return json({error:"Display name is required (max 120 characters)."},400);
  if(body.promotional_rules_accepted!==true)return json({error:"Accept the MÉZORIA promotional rules before applying."},400);
  if(!Number.isSafeInteger(followers)||Number(followers)<500||Number(followers)>100000000)return json({error:"At least 500 genuine followers are required."},400);
  let proofUrl:URL;try{proofUrl=new URL(proof);if(proofUrl.protocol!=="https:"&&proofUrl.protocol!=="http:")throw new Error();}catch{return json({error:"A valid public profile or audience-proof URL is required."},400);}
  const urlFields=["instagram_url","tiktok_url","youtube_url","pinterest_url","facebook_url","website_url","blog_url"] as const;
  const cleanUrls:Record<string,string|null>={};
  for(const key of urlFields){const value=typeof body[key]==="string"?String(body[key]).trim():"";if(!value){cleanUrls[key]=null;continue;}try{const parsed=new URL(value);if(!["https:","http:"].includes(parsed.protocol))throw new Error();cleanUrls[key]=parsed.toString().slice(0,1000);}catch{return json({error:`Invalid ${key.replace("_url","")} URL.`},400);}}
  const primaryUrlKey:Record<string,string>={Instagram:"instagram_url",TikTok:"tiktok_url",YouTube:"youtube_url",Pinterest:"pinterest_url",Facebook:"facebook_url"};
  if(!cleanUrls[primaryUrlKey[primaryPlatform]])return json({error:"Add the profile URL for your selected primary social account."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:existing,error:lookupError}=await admin.from("affiliates").select("id,status").eq("user_id",auth.user.id).maybeSingle();
  if(lookupError)return json({error:"Existing application could not be checked."},500);
  if(existing)return json({error:existing.status==="rejected"?"An application already exists. Contact support if you need it reviewed again.":"An application already exists for this account.",application:existing},409);
  const code=`MZ${crypto.randomUUID().replace(/-/g,"").slice(0,10).toUpperCase()}`;
  const record={user_id:auth.user.id,display_name:display,email:(auth.user.email||"").slice(0,254),phone:typeof body.phone==="string"?body.phone.trim().slice(0,40):null,status:"pending",referral_code:code,public_id:null,follower_count:Number(followers),primary_platform:primaryPlatform,follower_proof_url:proofUrl.toString().slice(0,1000),follower_verified:false,application_note:typeof body.application_note==="string"?body.application_note.trim().slice(0,1500):null,promotional_rules_accepted_at:new Date().toISOString(),preferred_contact:typeof body.preferred_contact==="string"?body.preferred_contact.slice(0,40):"email",payout_method:typeof body.payout_method==="string"?body.payout_method.slice(0,60):null,payout_details:typeof body.payout_details==="string"?body.payout_details.trim().slice(0,500):null,...cleanUrls};
  const {data:application,error:insertError}=await admin.from("affiliates").insert(record).select("id,status,display_name,referral_code,public_id,follower_count,follower_verified,commission_rate,created_at").single();
  if(insertError){if(insertError.code==="23505")return json({error:"An application already exists for this account."},409);console.error("Affiliate application insert failed:",insertError.message);return json({error:"Application could not be saved."},500);}
  return json({success:true,application,message:"Application submitted for manual review."},201);
 }catch(error){console.error("Affiliate application failed:",error);return json({error:"Application could not be submitted."},500);}
}));
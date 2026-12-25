import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return json({error:"Sign in before requesting a payout."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!anon)return json({error:"Payout requests are not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>1024)return json({error:"Request is too large."},413);
  if(raw.trim()){try{const body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==0)return json({error:"Payout amount and bank details are managed from your verified partner profile."},400);}catch{return json({error:"A valid empty JSON object is required."},400);}}
  const {data,error}=await userClient.rpc("request_affiliate_payout");
  if(error){const message=error.message||"";const safe=message.includes("Approved affiliate")||message.includes("payout method")||message.includes("No approved commission")?message:"Payout request could not be created. Please refresh and try again.";return json({error:safe},400);}
  const payout=Array.isArray(data)?data[0]:data;
  if(!payout?.id)return json({error:"Payout request returned no confirmation. Refresh your payout history before retrying."},500);
  return json({success:true,payout,message:"Payout request submitted for admin review."},201);
 }catch(error){console.error("Affiliate payout request failed:",error);return json({error:"Payout request could not be completed."},500);}
}));
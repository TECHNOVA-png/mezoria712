import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();if(!token)return json({error:"Authentication required."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!anon||!service)return json({error:"Affiliate review is not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const {data:role,error:roleError}=await userClient.from("user_roles").select("role").eq("user_id",auth.user.id).maybeSingle();if(roleError)return json({error:"Administrator permissions could not be checked."},500);if(role?.role!=="admin")return json({error:"Administrator access required."},403);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>4096)return json({error:"Request is too large."},413);
  let body:Record<string,unknown>;try{const p=JSON.parse(raw);if(!p||typeof p!=="object"||Array.isArray(p))throw new Error();body=p;}catch{return json({error:"A valid JSON object is required."},400);}
  const id=body.affiliate_id,decision=body.decision;if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["approve","reject","verify_followers"].includes(String(decision)))return json({error:"Valid affiliate_id and decision are required."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:affiliate,error:lookupError}=await admin.from("affiliates").select("id,status,follower_count,follower_proof_url,follower_verified,user_id,commission_rate").eq("id",id).maybeSingle();if(lookupError)return json({error:"Application could not be loaded."},500);if(!affiliate)return json({error:"Application not found."},404);if(affiliate.status!=="pending")return json({error:"Only pending applications can be reviewed."},409);
  if(decision==="approve"&&(Number(affiliate.follower_count)<500||!affiliate.follower_verified||!affiliate.follower_proof_url))return json({error:"Verify the public audience proof and confirm at least 500 followers before approval."},422);
  let patch:Record<string,unknown>;
  if(decision==="verify_followers")patch={follower_verified:true,follower_verified_at:new Date().toISOString()};
  else if(decision==="approve"){
   // Partners below 1,000 verified followers receive a MÉZORIA promotional
   // username. Partners with 1,000+ use their verified social account instead.
   let publicId:string|null=null;
   if(Number(affiliate.follower_count)<1000){
    const {data:nextId,error:sequenceError}=await admin.rpc("next_mezoria_affiliate_id");
    if(sequenceError||!nextId)return json({error:"Could not allocate the next MÉZORIA promotional username."},500);
    publicId=String(nextId);
   }
   patch={status:"approved",approved_at:new Date().toISOString(),public_id:publicId,commission_rate:affiliate.commission_rate==null?10:Number(affiliate.commission_rate),updated_at:new Date().toISOString()};
  }else patch={status:"rejected",updated_at:new Date().toISOString()};
  const {data:updated,error:updateError}=await admin.from("affiliates").update(patch).eq("id",id).eq("status","pending").select("id,status,follower_count,follower_verified,referral_code,public_id,approved_at,commission_rate").maybeSingle();
  if(updateError)return json({error:"Application status could not be updated."},500);if(!updated)return json({error:"Application was already reviewed. Refresh the list."},409);
  return json({success:true,application:updated});
 }catch(error){console.error("Affiliate review failed:",error);return json({error:"Affiliate review could not be completed."},500);}
}));
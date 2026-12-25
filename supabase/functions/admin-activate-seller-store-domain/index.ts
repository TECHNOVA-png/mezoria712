import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token)return json({error:"Authentication required."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Domain activation is not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const {data:role,error:roleError}=await userClient.from("user_roles").select("role").eq("user_id",auth.user.id).maybeSingle();
  if(roleError)return json({error:"Administrator permissions could not be checked."},500);
  if(role?.role!=="admin")return json({error:"Administrator access required."},403);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>2048)return json({error:"Request is too large."},413);
  let body:Record<string,unknown>;try{const value=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))throw new Error();body=value;}catch{return json({error:"A valid JSON object is required."},400);}
  const id=body.domain_id,primary=body.make_primary===true;
  if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return json({error:"A valid domain ID is required."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:domain,error:lookupError}=await admin.from("seller_store_domains").select("id,domain,status").eq("id",id).maybeSingle();
  if(lookupError)return json({error:"Domain request could not be loaded."},500);
  if(!domain)return json({error:"Domain request not found."},404);
  if(domain.status!=="verified")return json({error:"Only DNS-verified domains can be activated."},409);
  const {data:result,error:activationError}=await admin.rpc("activate_seller_store_domain",{p_domain_id:id,p_make_primary:primary});
  if(activationError||!result?.success)return json({error:"Domain activation could not be saved. Confirm the host and SSL configuration first."},409);
  return json({success:true,domain:result.domain,primary:result.primary,message:"Domain status activated in MÉZORIA. Host routing and SSL must already be provisioned separately before it can serve traffic."});
 }catch(error){console.error("Admin seller domain activation failed:",error);return json({error:"Domain activation could not be completed."},500);}
}));

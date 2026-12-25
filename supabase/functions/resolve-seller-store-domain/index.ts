import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"public, max-age=60"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Storefront resolver is unavailable."},503);
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>512)return json({error:"Request is too large."},413);
  let body:Record<string,unknown>;try{body=JSON.parse(raw)}catch{return json({error:"A valid JSON request is required."},400)}
  const host=typeof body?.hostname==="string"?body.hostname.toLowerCase().trim().replace(/\.$/,""):"";
  if(!/^[a-z0-9.-]{4,253}$/.test(host)||host.includes("..")||host.includes("/")||host.includes(":"))return json({matched:false},200);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:domain,error:domainError}=await admin.from("seller_store_domains").select("store_id").eq("domain",host).eq("status","active").maybeSingle();
  if(domainError||!domain)return json({matched:false},200);
  const {data:store,error:storeError}=await admin.from("seller_stores").select("slug").eq("id",domain.store_id).eq("status","published").maybeSingle();
  if(storeError||!store?.slug)return json({matched:false},200);
  return json({matched:true,slug:store.slug},200);
 }catch(error){console.error("Seller storefront host resolution failed:",error);return json({matched:false},200);}
}));

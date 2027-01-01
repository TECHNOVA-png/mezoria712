import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const origins = new Set<string>();
  for (const entry of (raw || "").split(/[\n,]/).map((value) => value.trim()).filter(Boolean)) {
    try {
      const parsed = new URL(entry);
      const localHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
      if ((parsed.protocol !== "https:" && !localHttp) || parsed.origin !== entry || parsed.username || parsed.password) continue;
      origins.add(parsed.origin);
    } catch { /* Ignore malformed configuration; never widen access. */ }
  }
  return origins;
}
function appendVary(headers: Headers, value: string) {
  const values = (headers.get("Vary") || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) values.push(value);
  headers.set("Vary", values.join(", "));
}
export function withCors(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS"));
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(JSON.stringify({ error: "This website origin is not allowed." }), {
        status: 403,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Origin" },
      });
    }
    const response = await handler(request);
    const headers = new Headers(response.headers);
    headers.delete("Access-Control-Allow-Origin");
    appendVary(headers, "Origin");
    if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}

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
  const sourceIp=req.headers.get("cf-connecting-ip")?.trim()||"unknown";
  const ipDigest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sourceIp));
  const ipKey="seller-domain:" + Array.from(new Uint8Array(ipDigest),b=>b.toString(16).padStart(2,"0")).join("");
  const {data:allowed,error:limitError}=await admin.schema("private").rpc("consume_edge_rate_limit",{
   p_rate_key:ipKey,p_limit:60,p_window_seconds:60
  });
  if(limitError)return json({error:"Storefront resolver is temporarily unavailable."},503);
  if(allowed!==true)return json({matched:false},429);
  const {data:domain,error:domainError}=await admin.from("seller_store_domains").select("store_id").eq("domain",host).eq("status","active").maybeSingle();
  if(domainError||!domain)return json({matched:false},200);
  const {data:store,error:storeError}=await admin.from("seller_stores").select("slug").eq("id",domain.store_id).eq("status","published").maybeSingle();
  if(storeError||!store?.slug)return json({matched:false},200);
  return json({matched:true,slug:store.slug},200);
 }catch(error){console.error("Seller storefront host resolution failed:",error);return json({matched:false},200);}
}));

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const headers={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(withCors(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();if(!token)return json({error:"Authentication required."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!anon||!service)return json({error:"Payout review is not configured."},503);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);if(authError||!auth.user)return json({error:"Session is invalid or expired."},401);
  const {data:role,error:roleError}=await userClient.from("user_roles").select("role").eq("user_id",auth.user.id).maybeSingle();if(roleError)return json({error:"Administrator permissions could not be checked."},500);if(role?.role!=="admin")return json({error:"Administrator access required."},403);
  const contentType=req.headers.get("content-type")||"";if(!/^application\/json(?:;|$)/i.test(contentType))return json({error:"A JSON request is required."},415);
  const declaredLength=Number(req.headers.get("content-length")||0);if(Number.isFinite(declaredLength)&&declaredLength>4096)return json({error:"Request is too large."},413);
  let raw="";if(req.body){const reader=req.body.getReader();const chunks:Uint8Array[]=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>4096){await reader.cancel();return json({error:"Request is too large."},413);}chunks.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}try{raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{return json({error:"Request body must be valid UTF-8."},400);}}
  let body:Record<string,unknown>;try{const p=JSON.parse(raw);if(!p||typeof p!=="object"||Array.isArray(p))throw new Error();body=p;}catch{return json({error:"A valid JSON object is required."},400);}
  const id=body.payout_id,action=body.action,reference=typeof body.payout_reference==="string"?body.payout_reference.trim():"",note=typeof body.admin_note==="string"?body.admin_note.trim().slice(0,1000):"";
  if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["approve","reject","mark_paid"].includes(String(action)))return json({error:"Valid payout_id and action are required."},400);
  if(action==="mark_paid"&&(reference.length<4||reference.length>120))return json({error:"A payout transaction reference (4–120 characters) is required."},400);
  if(action==="mark_paid"&&/[\u0000-\u001f\u007f]/.test(reference))return json({error:"Payout transaction reference cannot contain control characters."},400);
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:payout,error:lookupError}=await admin.from("affiliate_payouts").select("id,status,amount,currency").eq("id",id).maybeSingle();if(lookupError)return json({error:"Payout request could not be loaded."},500);if(!payout)return json({error:"Payout request not found."},404);
  if(action==="mark_paid"){
    const {data:reserved,error:reservationError}=await admin.from("affiliate_payout_commissions")
      .select("commission_id,amount,currency").eq("payout_id",id);
    if(reservationError)return json({error:"Reserved commission rows could not be verified."},503);
    if(!reserved?.length)return json({error:"This payout has no auditable commission reservation. Reconcile it before marking paid."},409);
    const payoutAmount=Number(payout.amount);
    const reservedTotal=reserved.reduce((sum:number,row:any)=>sum+Number(row.amount),0);
    const commissionIds=reserved.map((row:any)=>row.commission_id);
    const hasDuplicateReservations=new Set(commissionIds).size!==commissionIds.length;
    const amountsAreValid=Number.isFinite(payoutAmount)&&payoutAmount>0&&reserved.every((row:any)=>Number.isFinite(Number(row.amount))&&Number(row.amount)>0);
    if(!amountsAreValid||hasDuplicateReservations||Math.abs(reservedTotal-payoutAmount)>0.01||reserved.some((row:any)=>row.currency!==payout.currency))
      return json({error:"Reserved commission amounts do not reconcile to this payout. Resolve the ledger discrepancy before marking paid."},409);
    const {data:flagged,error:flagError}=await admin.from("affiliate_commissions")
      .select("id").in("id",reserved.map((row:any)=>row.commission_id)).eq("reversal_required",true).limit(1);
    if(flagError)return json({error:"Commission reversal status could not be verified."},503);
    if(flagged?.length)return json({error:"This payout contains a refunded/cancelled commission. Resolve the reversal or reject this payout before recording payment."},409);
  }
  const allowed=action==="approve"?["requested"]:action==="reject"?["requested","approved"]:["approved"];
  if(!allowed.includes(payout.status))return json({error:"This payout is not in a reviewable state."},409);
  const reviewedAt=new Date().toISOString();
  let updated:any=null;
  if(action==="reject"){
    const {data,error}=await admin.rpc("reject_affiliate_payout",{
      p_payout_id:id,p_admin_user_id:auth.user.id,p_admin_note:note||null
    });
    if(error){
      if(error.code==="P0001")return json({error:"Payout rejection could not be completed because its status changed or reservations need reconciliation. Refresh and retry."},409);
      return json({error:"Payout rejection and commission release could not be completed atomically."},500);
    }
    updated=data;
    if(!updated?.id||updated.status!=="rejected")return json({error:"Payout rejection returned an invalid result. Refresh the payout history."},500);
  }else{
    const reviewAudit={reviewed_by:auth.user.id,reviewed_at:reviewedAt};
    const patch=action==="approve"?{status:"approved",admin_note:note||null,...reviewAudit}:{status:"paid",payout_reference:reference,admin_note:note||null,paid_at:reviewedAt,...reviewAudit};
    const {data,error}=await admin.from("affiliate_payouts").update(patch).eq("id",id).eq("status",payout.status).select("id,status,amount,currency,payout_reference,paid_at,admin_note").maybeSingle();
    if(error){if(action==="mark_paid"&&error.code==="P0001")return json({error:"Database payout reconciliation blocked settlement. Refresh the payout and resolve any flagged commission."},409);return json({error:"Payout status could not be updated."},500);}
    if(!data)return json({error:"Payout was updated by another administrator. Refresh and retry."},409);
    updated=data;
  }
  return json({success:true,payout:updated,message:action==="mark_paid"?"Payout recorded as paid. No transfer was initiated by MÉZORIA.":"Payout request "+(action==="approve"?"approved":"rejected")+". No money was transferred."});
 }catch(error){console.error("Affiliate payout review failed:",error);return json({error:"Payout review could not be completed."},500);}
}));
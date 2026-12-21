import { useEffect,useState } from 'react';
import { supabase } from '../../config/supabase';
type Partner={id:string;display_name:string|null;email:string|null;phone:string|null;status:string;referral_code:string|null;commission_rate:number|null;created_at:string;application_note:string|null};
type Metrics={clicks:number;conversions:number;commissionTotal:number;pending:number;approved:number;currency:string;};
export function AffiliateAdmin(){
 const [rows,setRows]=useState<Partner[]>([]);const [metrics,setMetrics]=useState<Record<string,Metrics>>({});const [ordersByPartner,setOrdersByPartner]=useState<Record<string,any[]>>({});const [rates,setRates]=useState<Record<string,string>>({});const [message,setMessage]=useState('');const [busy,setBusy]=useState('');
 async function load(){
  if(!supabase)return;
  const {data,error}=await supabase.from('affiliates').select('id,display_name,email,phone,status,referral_code,commission_rate,created_at,application_note').order('created_at',{ascending:false});
  if(error){setMessage(error.message);return;}
  const partners=(data||[]) as Partner[];setRows(partners);
  const next:Record<string,Metrics>={};const orderRows:Record<string,any[]>={};const nextRates:Record<string,string>={};
  await Promise.all(partners.map(async p=>{
   const [clicks,conversions,commissions]=await Promise.all([
    supabase!.from('affiliate_clicks').select('id',{count:'exact',head:true}).eq('affiliate_id',p.id),
    supabase!.from('affiliate_conversions').select('*').eq('affiliate_id',p.id).order('created_at',{ascending:false}),
    supabase!.from('affiliate_commissions').select('amount,currency,status').eq('affiliate_id',p.id)
   ]);
   const list=commissions.data||[];orderRows[p.id]=conversions.data||[];nextRates[p.id]=String(p.commission_rate??10);
   next[p.id]={clicks:clicks.count||0,conversions:conversions.data?.length||0,commissionTotal:list.reduce((n:any,c:any)=>n+Number(c.amount||0),0),pending:list.filter((c:any)=>c.status==='pending').reduce((n:any,c:any)=>n+Number(c.amount||0),0),approved:list.filter((c:any)=>c.status==='approved'||c.status==='paid').reduce((n:any,c:any)=>n+Number(c.amount||0),0),currency:list[0]?.currency||'USD'};
  }));
  setMetrics(next);setOrdersByPartner(orderRows);setRates(nextRates);
 }
 useEffect(()=>{void load()},[]);
 async function decide(id:string,status:'approved'|'rejected'){
  if(!supabase)return;setBusy(id);setMessage('');
  const {data,error}=await supabase.functions.invoke('admin-review-affiliate',{body:{affiliate_id:id,decision:status==='approved'?'approve':'reject'}});
  setBusy('');if(error||data?.error)setMessage(error?.message||data?.error||'Affiliate review failed.');else{setMessage('Affiliate application '+status+'.');await load();}
 }
 async function saveRate(id:string){const value=Number(rates[id]);if(!supabase||!Number.isFinite(value)||value<0||value>100){setMessage('Commission rate must be between 0 and 100%.');return;}setBusy(id);setMessage('');const {error}=await supabase.from('affiliates').update({commission_rate:value}).eq('id',id);setBusy('');if(error)setMessage(error.message);else{setMessage('Commission rate updated. This applies to future eligible commissions.');await load();}}
 return <section className="admin-module"><h2>Affiliate partners & performance</h2><p>Review applications, referral traffic, conversions and commission balances.</p>{message&&<p role="status">{message}</p>}
 {rows.length?rows.map(p=>{const m=metrics[p.id];return <article className="order-card" key={p.id}><div><strong>{p.display_name||'New applicant'} · {p.status}</strong><p>{p.email||'No email'} · {p.phone||'No phone'}</p><small>Code: {p.referral_code||'Not assigned'} · Applied: {new Date(p.created_at).toLocaleDateString()}</small><div className="admin-actions"><label>Commission rate <input aria-label={`Commission rate for ${p.display_name||p.email||p.id}`} type="number" min="0" max="100" step="0.5" value={rates[p.id]??String(p.commission_rate??10)} onChange={e=>setRates(old=>({...old,[p.id]:e.target.value}))}/>%</label><button className="small-button" disabled={busy===p.id} onClick={()=>saveRate(p.id)}>Save rate</button></div>{p.application_note&&<p>{p.application_note}</p>}
 <p><b>Traffic:</b> {m?.clicks??'—'} clicks · <b>Conversions:</b> {m?.conversions??'—'}</p><p><b>Commission:</b> {m?m.commissionTotal.toFixed(2)+' '+m.currency:'Loading…'} · <b>Pending:</b> {m?m.pending.toFixed(2)+' '+m.currency:'—'} · <b>Approved/paid:</b> {m?m.approved.toFixed(2)+' '+m.currency:'—'}</p><details><summary>View referred orders ({ordersByPartner[p.id]?.length||0})</summary>{(ordersByPartner[p.id]||[]).length?(ordersByPartner[p.id]||[]).map((c:any,i:number)=><p key={c.id||i}>Order: {c.order_id||c.order?.id||'Recorded conversion'} · {c.status||'Recorded'} · {c.created_at?new Date(c.created_at).toLocaleString():'Date unavailable'}</p>):<p>No conversion records are currently available.</p>}</details>
 {p.status==='approved'&&p.referral_code&&<p>Referral link: <code>{window.location.origin}/?ref={p.referral_code}</code></p>}
 </div><div className="admin-actions"><button className="small-button" disabled={busy===p.id||p.status==='approved'} onClick={()=>decide(p.id,'approved')}>{busy===p.id?'Saving…':'Approve'}</button><button className="small-button" disabled={busy===p.id||p.status==='rejected'} onClick={()=>decide(p.id,'rejected')}>Reject</button></div></article>}):<p>No affiliate applications yet.</p>}</section>;
}

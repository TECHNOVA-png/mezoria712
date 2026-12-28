import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';
type Plan={id:string;title:string;description:string|null;price:number|null;currency:string;billing_period_days:number|null;features:string[];checkout_url:string|null};
type Membership={id:string;status:string;starts_at:string|null;ends_at:string|null;auto_renew:boolean;payment_method:string|null;plan:Plan|null};
const money=(v:number|null,c:string)=>v==null?'Contact MÉZORIA':new Intl.NumberFormat('en-US',{style:'currency',currency:c||'PKR',maximumFractionDigits:2}).format(Number(v));
export function MembershipCentre(){const [plans,setPlans]=useState<Plan[]>([]),[mine,setMine]=useState<Membership[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let alive=true;
  async function load(){
   if(!supabase){setError('Membership service is not configured.');setLoading(false);return;}
   setLoading(true);setError('');
   try{
    const [{data:{user},error:authError},{data:planRows,error:planError}]=await Promise.all([
     supabase.auth.getUser(),
     supabase.from('membership_plans').select('id,title,description,price,currency,billing_period_days,features,checkout_url').eq('is_active',true).order('sort_order')
    ]);
    if(!alive)return;
    if(planError)throw planError;
    setPlans((planRows||[]) as Plan[]);
    if(authError)throw authError;
    if(user){
     const {data,error:memberError}=await supabase.from('memberships').select('id,status,starts_at,ends_at,auto_renew,payment_method,membership_plans(id,title,description,price,currency,billing_period_days,features,checkout_url)').eq('user_id',user.id).order('created_at',{ascending:false});
     if(memberError)throw memberError;
     if(!alive)return;
     setMine((data||[]).map((x:any)=>({...x,plan:Array.isArray(x.membership_plans)?x.membership_plans[0]||null:x.membership_plans||null})));
    }else{
     setMine([]);
    }
   }catch(e){
    if(alive)setError(e instanceof Error?e.message:'Could not load membership details. Please try again.');
   }finally{
    if(alive)setLoading(false);
   }
  }
  void load();
  return()=>{alive=false};
 },[]);
 return <main className="content-section" style={{minHeight:'65vh'}}><span className="eyebrow">MÉZORIA MEMBERSHIP</span><h1 style={{color:'#4B1024',margin:'6px 0'}}>Your membership.</h1><p style={{color:'#786970'}}>See your current access and available membership plans.</p><section className="membership-explainer"><div><span className="eyebrow">HOW MÉZORIA MEMBERSHIP WORKS</span><h2>One subscription. Ongoing access.</h2><p>A membership is a recurring plan that can bundle selected learning resources, member benefits or services for a defined billing period. The exact price, renewal interval, included benefits and cancellation terms are shown on each published plan before you join.</p></div><div className="membership-explainer-note"><strong>Before subscribing</strong><p>Check the billing period, benefits, payment instructions and end date. MÉZORIA does not charge automatically unless a plan explicitly supports and confirms recurring billing.</p></div></section>{error&&<div className="notice" role="alert">{error}</div>}{loading?<div className="glass-panel info-panel">Loading membership details…</div>:<><section className="glass-panel info-panel" style={{marginTop:16}}><h2>My memberships</h2>{mine.length?mine.map(m=><article key={m.id} className="order-card"><div><strong>{m.plan?.title||'MÉZORIA membership'}</strong><p>Status: {m.status.replaceAll('_',' ')}</p><small>Starts: {m.starts_at?new Date(m.starts_at).toLocaleDateString():'Not started'} · Ends: {m.ends_at?new Date(m.ends_at).toLocaleDateString():'No end date recorded'}</small><small style={{display:'block'}}>Payment: {m.payment_method||'Not recorded'} · Auto-renew: {m.auto_renew?'On':'Off'}</small></div></article>):<p>You do not have an active or previous membership on this account yet.</p>}</section><section style={{marginTop:18}}><h2>Available plans</h2>{plans.length?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:14}}>{plans.map(p=><article className="glass-panel info-panel" key={p.id}><span className="eyebrow">MÉZORIA PLAN</span><h3>{p.title}</h3><p>{p.description}</p><strong style={{fontSize:25,color:'#4B1024'}}>{money(p.price,p.currency)}</strong><p>{p.billing_period_days?'Every '+p.billing_period_days+' days':'Billing period confirmed at checkout'}</p><ul>{(p.features||[]).map(f=><li key={f}>{f}</li>)}</ul>{p.checkout_url?<a className="pill-button" href={p.checkout_url} target="_blank" rel="noreferrer">Continue to checkout ↗</a>:<Link className="pill-button" to="/contact">Ask about this plan</Link>}</article>)}</div>:<div className="glass-panel info-panel"><h3>Membership plans are being prepared.</h3><p>There are currently no active plans published. Real plan details will appear here once they are approved in the MÉZORIA admin panel. No sample prices or placeholder checkout buttons are shown.</p><Link className="pill-button" to="/contact">Contact MÉZORIA</Link></div>}</section></>}<p style={{marginTop:18}}><Link to="/dashboard">← Back to dashboard</Link></p></main>;
}
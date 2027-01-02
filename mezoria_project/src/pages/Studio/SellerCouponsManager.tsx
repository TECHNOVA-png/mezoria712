import { useEffect,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Coupon={id:string;code:string;discount_type:'percent'|'fixed';discount_value:number;currency:'PKR'|'USD';minimum_subtotal:number;maximum_discount:number|null;usage_limit:number|null;per_customer_limit:number|null;starts_at:string;ends_at:string|null;is_active:boolean;created_at:string};
const money=(value:number,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value)||0);
const localDateTime=()=>{const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16);};
const toLocalInput=(value:string)=>{const d=new Date(new Date(value).getTime()-new Date(value).getTimezoneOffset()*60000);return d.toISOString().slice(0,16);};
export function SellerCouponsManager(){
 const {storeId=''}=useParams();
 const [coupons,setCoupons]=useState<Coupon[]>([]);
 const [usageCounts,setUsageCounts]=useState<Record<string,number>>({});
 const [editingId,setEditingId]=useState<string|null>(null);
 const [role,setRole]=useState('');
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [code,setCode]=useState(''),[kind,setKind]=useState<'percent'|'fixed'>('percent'),[value,setValue]=useState('10');
 const [currency,setCurrency]=useState<'PKR'|'USD'>('PKR'),[minimum,setMinimum]=useState('0'),[maximum,setMaximum]=useState('');
 const [limit,setLimit]=useState(''),[perCustomer,setPerCustomer]=useState('1'),[starts,setStarts]=useState(localDateTime()),[ends,setEnds]=useState('');
 const canManage=['owner','manager'].includes(role);
 async function refresh(){if(!supabase){setError('Coupon manager is unavailable because Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');try{const {data:m,error:me}=await supabase.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();if(me)throw me;if(!m||!['owner','manager'].includes(m.role))throw new Error('You do not have access to this store’s coupons.');setRole(m.role);
   const [{data,error:e},{data:redemptions,error:re}]=await Promise.all([supabase.from('seller_store_coupons').select('id,code,discount_type,discount_value,currency,minimum_subtotal,maximum_discount,usage_limit,per_customer_limit,starts_at,ends_at,is_active,created_at').eq('store_id',storeId).order('created_at',{ascending:false}),supabase.from('seller_store_coupon_redemptions').select('coupon_id').eq('store_id',storeId)]);if(e)throw e;if(re)throw re;setCoupons((data||[]) as Coupon[]);const counts:Record<string,number>={};(redemptions||[]).forEach((row:any)=>{counts[row.coupon_id]=(counts[row.coupon_id]||0)+1;});setUsageCounts(counts);
  }catch(e){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setLoading(false);}}
 useEffect(()=>{void refresh();},[storeId]);
 async function save(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setError('');setNotice('');
  try{const n=Number(value),min=Number(minimum),max=maximum.trim()?Number(maximum):null,usage=limit.trim()?Number(limit):null,per=perCustomer.trim()?Number(perCustomer):null;
   if(!/^[A-Za-z0-9_-]{3,32}$/.test(code.trim()))throw new Error('Coupon code must be 3–32 letters, numbers, hyphens or underscores.');\n   const startTime=new Date(starts).getTime(),endTime=ends?new Date(ends).getTime():null;if(!Number.isFinite(startTime)||(endTime!==null&&(!Number.isFinite(endTime)||endTime<=startTime)))throw new Error('End time must be later than the start time.');
   if(!Number.isFinite(n)||n<=0||(kind==='percent'&&n>100)||!Number.isFinite(min)||min<0||(max!==null&&(!Number.isFinite(max)||max<=0))||(usage!==null&&(!Number.isInteger(usage)||usage<1))||(per!==null&&(!Number.isInteger(per)||per<1)))throw new Error('Check discount and usage values.');
   const {data,error:e}=await supabase.rpc('save_seller_store_coupon',{p_store_id:storeId,p_coupon_id:editingId,p_code:code.trim().toUpperCase(),p_discount_type:kind,p_discount_value:n,p_currency:currency,p_minimum_subtotal:min,p_maximum_discount:kind==='percent'?max:null,p_usage_limit:usage,p_per_customer_limit:per,p_starts_at:new Date(starts).toISOString(),p_ends_at:ends?new Date(ends).toISOString():null,p_is_active:true});
   if(e)throw e;if(!data?.success)throw new Error('Coupon could not be saved.');setCode('');setEditingId(null);setNotice(editingId?'Coupon updated.':'Coupon created. It will be checked by the server at checkout.');await refresh();
  }catch(e){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function toggle(c:Coupon){if(!supabase||!canManage)return;setBusy(true);setError('');try{const {error:e}=await supabase.rpc('save_seller_store_coupon',{p_store_id:storeId,p_coupon_id:c.id,p_code:c.code,p_discount_type:c.discount_type,p_discount_value:c.discount_value,p_currency:c.currency,p_minimum_subtotal:c.minimum_subtotal,p_maximum_discount:c.maximum_discount,p_usage_limit:c.usage_limit,p_per_customer_limit:c.per_customer_limit,p_starts_at:c.starts_at,p_ends_at:c.ends_at,p_is_active:!c.is_active});if(e)throw e;setNotice(c.is_active?'Coupon deactivated.':'Coupon activated.');await refresh();}catch(e){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 return <main className="content-section" style={{maxWidth:1120,margin:'0 auto'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><div><span className="eyebrow">MÉZORIA / SELLER COMMERCE</span><h1>Coupons & discounts</h1><p>Create controlled promotions for this store. Checkout validates every rule on the server.</p><p style={{margin:'8px 0 0',fontSize:13,color:'#6d5a61'}}>Plan the code, currency, discount, minimum spend and validity window before activating. Deactivate a promotion when the campaign ends; existing order records remain unchanged.</p></div><Link className="small-button" to="/seller-dashboard">Back to stores</Link></div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  {canManage&&<section className="glass-panel info-panel" style={{margin:'18px 0'}}><h2>Create coupon</h2><form className="form-panel" onSubmit={save}>
   <label>Coupon code<input required minLength={3} maxLength={32} value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,''))} placeholder="WELCOME10"/></label>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12}}>
    <label>Discount type<select value={kind} onChange={e=>{const next=e.target.value as 'percent'|'fixed';setKind(next);if(next==='fixed')setMaximum('');}}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label>
    <label>Discount value<input required type="number" min="0.01" max={kind==='percent'?100:10000000} step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></label>
    <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value as 'PKR'|'USD')}><option value="PKR">PKR</option><option value="USD">USD</option></select></label>
    <label>Minimum subtotal<input type="number" min="0" step="0.01" value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
    {kind==='percent'&&<label>Maximum discount (optional)<input type="number" min="0.01" step="0.01" value={maximum} onChange={e=>setMaximum(e.target.value)}/></label>}
    <label>Total uses limit (optional)<input type="number" min="1" step="1" value={limit} onChange={e=>setLimit(e.target.value)} placeholder="Unlimited"/></label>
    <label>Uses per customer<input type="number" min="1" step="1" value={perCustomer} onChange={e=>setPerCustomer(e.target.value)} placeholder="Unlimited"/></label>
    <label>Starts at<input type="datetime-local" required value={starts} onChange={e=>setStarts(e.target.value)}/></label>
    <label>Ends at (optional)<input type="datetime-local" value={ends} onChange={e=>setEnds(e.target.value)}/></label>
   </div>
   <small>Fixed discounts cannot exceed the order subtotal. Percentage discounts are capped at 100%; optional maximum discount limits high-value orders. Coupon currency must match the order.</small>
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="pill-button" disabled={busy}>{busy?'Saving…':editingId?'Save coupon changes':'Create coupon'}</button>{editingId&&<button className="small-button" type="button" disabled={busy} onClick={()=>{setEditingId(null);setCode('');}}>Cancel edit</button>}</div>
  </form></section>}
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><h2>Store coupons</h2><button className="small-button" type="button" onClick={()=>void refresh()} disabled={loading||busy}>Refresh</button></div>
  {loading?<p>Loading coupons…</p>:coupons.length===0?<section className="glass-panel info-panel"><p>No coupons created for this store yet.</p></section>:<div style={{display:'grid',gap:12}}>{coupons.map(c=><article key={c.id} className="glass-panel info-panel" style={{display:'flex',justifyContent:'space-between',gap:16,alignItems:'center',flexWrap:'wrap'}}>
   <div><span className="eyebrow">{c.is_active?'ACTIVE':'INACTIVE'} · {c.currency}</span><h3 style={{margin:'5px 0'}}>{c.code}</h3><strong>{c.discount_type==='percent'?c.discount_value+'% off':money(c.discount_value,c.currency)+' off'}</strong><p style={{margin:'5px 0'}}><small>Minimum {money(c.minimum_subtotal,c.currency)} · {usageCounts[c.id]||0} recorded uses / {c.usage_limit??'Unlimited'} total · {c.per_customer_limit??'Unlimited'} per customer</small></p><small>Starts {new Date(c.starts_at).toLocaleString()}{c.ends_at?' · Ends '+new Date(c.ends_at).toLocaleString():''}</small></div>
   {canManage&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="small-button" type="button" disabled={busy} onClick={()=>{setEditingId(c.id);setCode(c.code);setKind(c.discount_type);setValue(String(c.discount_value));setCurrency(c.currency);setMinimum(String(c.minimum_subtotal));setMaximum(c.maximum_discount==null?'':String(c.maximum_discount));setLimit(c.usage_limit==null?'':String(c.usage_limit));setPerCustomer(c.per_customer_limit==null?'':String(c.per_customer_limit));setStarts(toLocalInput(c.starts_at));setEnds(c.ends_at?toLocalInput(c.ends_at):'');window.scrollTo({top:0,behavior:'smooth'});}}>Edit</button><button className="small-button" type="button" disabled={busy} onClick={()=>void toggle(c)}>{c.is_active?'Deactivate':'Activate'}</button></div>}
  </article>)}</div>}

 </main>;
}

import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {Link,useParams} from 'react-router-dom';
import {supabase} from '../../config/supabase';
type Shipping={enabled:boolean;fee_currency:'PKR'|'USD';flat_fee:number;free_shipping_threshold:number|null;allowed_countries:string[]};
export function SellerShippingSettings(){
 const {storeId=''}=useParams();const [data,setData]=useState<Shipping>({enabled:false,fee_currency:'PKR',flat_fee:0,free_shipping_threshold:null,allowed_countries:[]});
 const [fee,setFee]=useState('0'),[feeCurrency,setFeeCurrency]=useState<'PKR'|'USD'>('PKR'),[threshold,setThreshold]=useState(''),[countries,setCountries]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const load=useCallback(async()=>{const client=supabase;if(!client){setError('Supabase is unavailable.');setLoading(false);return;}setLoading(true);
 try{const {data:u}=await client.auth.getUser();if(!u.user)throw new Error('Sign in to manage shipping.');const {data:m,error:me}=await client.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('user_id',u.user.id).eq('is_active',true).maybeSingle();if(me)throw me;if(m?.role!=='owner')throw new Error('Only the active store owner can manage shipping.');
 const {data:s,error:se}=await client.from('seller_store_shipping_settings').select('enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries').eq('store_id',storeId).maybeSingle();if(se)throw se;if(s){const v=s as Shipping;setData(v);setFeeCurrency(v.fee_currency||'PKR');setFee(String(v.flat_fee));setThreshold(v.free_shipping_threshold==null?'':String(v.free_shipping_threshold));setCountries((v.allowed_countries||[]).join(', '));}
 }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setLoading(false);}},[storeId]);
 useEffect(()=>{void Promise.resolve().then(()=>load());},[load]);
 async function save(e:FormEvent){e.preventDefault();const client=supabase;if(!client||busy)return;setBusy(true);setError('');setNotice('');
 try{const parsed=fee.trim()===''?NaN:Number(fee),free=threshold.trim()===''?null:Number(threshold);if(!Number.isFinite(parsed)||parsed<0)throw new Error('Enter a valid flat shipping fee.');if(free!==null&&(!Number.isFinite(free)||free<=0))throw new Error('Free-shipping threshold must be greater than zero.');
 const allowed=countries.trim()?countries.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean):[];if(allowed.some(x=>! /^[A-Z]{2}$/.test(x)))throw new Error('Use comma-separated ISO 2-letter country codes, e.g. PK, US, GB.');
 const {data:r,error:re}=await client.rpc('save_seller_store_shipping_settings',{p_store_id:storeId,p_enabled:data.enabled,p_fee_currency:feeCurrency,p_flat_fee:parsed,p_free_shipping_threshold:free,p_allowed_countries:allowed});if(re)throw re;if(!r?.success)throw new Error('Shipping settings were not saved.');setNotice('Shipping settings saved. Checkout calculates shipping on the server.');await load();
 }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 if(loading)return <main className="content-section"><p>Loading shipping settings…</p></main>;
 return <main className="content-section" style={{maxWidth:760,margin:'0 auto'}}><span className="eyebrow">MÉZORIA SELLER SPACE</span><h1>Shipping & delivery.</h1><p>Set a flat delivery fee, free-shipping threshold and countries you serve. Use ISO country codes.</p><section aria-label="Shipping setup guidance" style={{margin:'16px 0',padding:15,borderRadius:14,background:'#eaf3ff',border:'1px solid #cbdcf1'}}><strong style={{color:'#244A7B'}}>Set up delivery in three steps</strong><ol style={{margin:'8px 0 0',paddingLeft:20}}><li>Choose whether this store charges a delivery fee.</li><li>Set the fee currency and optional free-shipping threshold.</li><li>Enter the two-letter country codes you can actually serve.</li></ol><small>Leave the country list blank only if you can fulfil orders worldwide. Checkout totals are recalculated by the database.</small></section>
 {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 <form className="glass-panel info-panel form-panel" onSubmit={save} style={{display:'grid',gap:14}}>
 <label><input type="checkbox" checked={data.enabled} onChange={e=>setData(x=>({...x,enabled:e.target.checked}))}/> Charge shipping on orders</label>
 <label>Shipping fee currency<select value={feeCurrency} onChange={e=>setFeeCurrency(e.target.value as 'PKR'|'USD')}><option value="PKR">PKR</option><option value="USD">USD</option></select></label>
 <label>Flat shipping fee<input type="number" min="0" max="10000000" step="0.01" value={fee} onChange={e=>setFee(e.target.value)}/></label>
 <label>Free shipping above subtotal (optional)<input type="number" min="0.01" max="100000000" step="0.01" value={threshold} onChange={e=>setThreshold(e.target.value)} placeholder="Leave blank to disable"/></label>
 <label>Allowed countries (ISO codes, comma separated)<input value={countries} onChange={e=>setCountries(e.target.value)} placeholder="PK, US, GB"/></label>
 <small>Leave countries blank for worldwide delivery. The fee is added only when shipping is enabled. If a free-shipping threshold is met, the delivery fee becomes zero. Checkout total is recalculated securely by the database.</small>
 <button className="pill-button" disabled={busy}>{busy?'Saving…':'Save shipping settings'}</button>
 </form><p><Link to="/seller-dashboard">Back to seller dashboard ↗</Link></p></main>;
}

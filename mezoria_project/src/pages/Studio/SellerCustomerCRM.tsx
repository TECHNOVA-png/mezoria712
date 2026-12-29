import { useEffect,useMemo,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type CustomerProfile={notes:string;tags:string[]};
type Customer={customer_email:string;customer_name:string|null;phone:string|null;city:string|null;region:string|null;country:string|null;currency:'PKR'|'USD';order_count:number;paid_orders:number;verified_spend:number;refunded_total:number;last_order_at:string;open_orders:number;customer_segment:'new'|'repeat'|'vip'};
const money=(value:number,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value)||0);
const csvCell=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';

export function SellerCustomerCRM(){
 const {storeId=''}=useParams();
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [search,setSearch]=useState('');
 const [segment,setSegment]=useState('all');
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [storeName,setStoreName]=useState('');
 const [profiles,setProfiles]=useState<Record<string,CustomerProfile>>({});
 const [drafts,setDrafts]=useState<Record<string,CustomerProfile>>({});
 const [canManage,setCanManage]=useState(false);
 const [saving,setSaving]=useState<Record<string,boolean>>({});
 const profileKey=(email:string,currency:string)=>email.toLowerCase()+'|'+currency;
 useEffect(()=>{let active=true;async function load(){if(!supabase){setError('Customer CRM is unavailable because Supabase is not configured.');setLoading(false);return;}setLoading(true);setError('');
  try{const {data:membership,error:memberError}=await supabase.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();if(memberError)throw memberError;if(!membership||!['owner','manager'].includes(membership.role))throw new Error('You do not have permission to view this store’s customers.');
   const [{data:store,error:storeError},{data,error:crmError}]=await Promise.all([
    supabase.from('seller_stores').select('name').eq('id',storeId).maybeSingle(),
    supabase.rpc('get_seller_store_customer_crm',{p_store_id:storeId,p_search:search.trim()||null,p_segment:segment,p_limit:250})
   ]);if(storeError)throw storeError;if(crmError)throw crmError;if(active){setStoreName(store?.name||'Seller store');setCustomers((data||[]) as Customer[]);setCanManage(['owner','manager'].includes(membership.role));
    const {data:profileRows,error:profileError}=await supabase.from('seller_store_customer_profiles').select('customer_email_key,currency,notes,tags').eq('store_id',storeId);if(profileError)throw profileError;
    const next:Record<string,CustomerProfile>={};(profileRows||[]).forEach((row:any)=>{next[profileKey(row.customer_email_key,row.currency)]={notes:row.notes||'',tags:row.tags||[]};});setProfiles(next);setDrafts(next);}
  }catch{if(active)setError('Customer records could not be loaded. Please refresh and try again.');}
  finally{if(active)setLoading(false);}
 }void load();return()=>{active=false;};},[storeId,search,segment]);
 const summary=useMemo(()=>({total:customers.length,repeat:customers.filter(c=>c.customer_segment==='repeat').length,vip:customers.filter(c=>c.customer_segment==='vip').length,open:customers.reduce((sum,c)=>sum+Number(c.open_orders),0)}),[customers]);
 async function saveProfile(customer:Customer){const key=profileKey(customer.customer_email,customer.currency);const draft=drafts[key]||{notes:'',tags:[]};if(!supabase)return;setSaving(old=>({...old,[key]:true}));setError('');try{const {error:saveError}=await supabase.rpc('save_seller_store_customer_profile',{p_store_id:storeId,p_customer_email:customer.customer_email,p_currency:customer.currency,p_notes:draft.notes,p_tags:draft.tags});if(saveError)throw saveError;setProfiles(old=>({...old,[key]:{notes:draft.notes,tags:draft.tags}}));}catch{setError('Customer profile could not be saved. Please try again.');}finally{setSaving(old=>({...old,[key]:false}));}}
 function exportCsv(){const headers=['Customer','Email','Phone','City','Region','Country','Currency','Orders','Paid orders','Verified spend','Refunded total','Open orders','Segment','Last order'];const rows=customers.map(c=>[c.customer_name,c.customer_email,c.phone,c.city,c.region,c.country,c.currency,c.order_count,c.paid_orders,c.verified_spend,c.refunded_total,c.open_orders,c.customer_segment,c.last_order_at]);const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='mezoria-customer-crm.csv';a.click();URL.revokeObjectURL(url);}
 return <main className="content-section" style={{maxWidth:1180,margin:'0 auto'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:14,alignItems:'center',flexWrap:'wrap'}}><div><span className="eyebrow">MÉZORIA / CUSTOMER RELATIONSHIPS</span><h1 style={{margin:'8px 0'}}>{storeName} customers</h1><p>Store-scoped customer insights from order records. Spending is separated by currency.</p><p style={{margin:'8px 0 0',fontSize:13,color:'#6d5a61'}}>Use search and segments to find customers, keep notes relevant to support, and export only when you have a legitimate business need. Customer records are private store data.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Link className="small-button" to="/seller-dashboard">Back to stores</Link><button className="small-button" type="button" onClick={exportCsv} disabled={!customers.length}>Export CSV</button></div></div>
  <div className="admin-stats-grid" style={{margin:'20px 0'}}><article className="admin-stat-card"><span>Customer records</span><strong>{summary.total}</strong></article><article className="admin-stat-card"><span>Repeat customers</span><strong>{summary.repeat}</strong></article><article className="admin-stat-card"><span>VIP customers</span><strong>{summary.vip}</strong></article><article className="admin-stat-card"><span>Open orders</span><strong>{summary.open}</strong></article></div>
  <section className="glass-panel info-panel" style={{marginBottom:16}}><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12}}><label>Search customers<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, email or phone"/></label><label>Customer segment<select value={segment} onChange={e=>setSegment(e.target.value)}><option value="all">All customers</option><option value="new">New</option><option value="repeat">Repeat</option><option value="vip">VIP</option></select></label></div><small>VIP uses payment-verified purchases. Customer notes and tags are private to this store; only owners and managers can edit them.</small></section>
  {error&&<p className="notice" role="alert">{error}</p>}
  {loading?<p>Loading customer records…</p>:customers.length===0?<section className="glass-panel info-panel"><h2>No matching customers</h2><p>Customer records will appear after this store receives orders.</p></section>:<div style={{display:'grid',gap:12}}>{customers.map((customer,index)=><article key={customer.customer_email+'-'+customer.currency+'-'+index} className="glass-panel info-panel" style={{padding:16}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><span className="eyebrow">{customer.customer_segment.toUpperCase()} · {customer.currency}</span><h3 style={{margin:'6px 0'}}>{customer.customer_name||'Customer'}</h3><p style={{margin:'4px 0'}}>{customer.customer_email}</p><small>{customer.phone||'No phone'} · {[customer.city,customer.region,customer.country].filter(Boolean).join(', ')||'Location not provided'}</small></div><div><strong>{money(customer.verified_spend,customer.currency)}</strong><p style={{margin:'4px 0'}}><small>Verified spend · {customer.order_count} orders</small></p></div></div>
   <div style={{display:'flex',gap:18,flexWrap:'wrap',marginTop:12,paddingTop:12,borderTop:'1px solid rgba(75,16,36,.12)'}}><small>Paid: {customer.paid_orders}</small><small>Refunded: {money(customer.refunded_total,customer.currency)}</small><small>Open: {customer.open_orders}</small><small>Last order: {new Date(customer.last_order_at).toLocaleDateString()}</small></div>
   {(()=>{const key=profileKey(customer.customer_email,customer.currency);const draft=drafts[key]||profiles[key]||{notes:'',tags:[]};return <section style={{marginTop:14,paddingTop:12,borderTop:'1px solid rgba(75,16,36,.12)'}}><h4 style={{margin:'0 0 8px'}}>Private customer notes</h4><label style={{display:'block'}}>Notes<textarea rows={2} maxLength={2000} disabled={!canManage} value={draft.notes} onChange={e=>setDrafts(old=>({...old,[key]:{notes:e.target.value,tags:draft.tags}}))} placeholder="Follow-up context, preferences or support history"/></label><label style={{display:'block',marginTop:8}}>Tags <input disabled={!canManage} value={draft.tags.join(', ')} onChange={e=>setDrafts(old=>({...old,[key]:{notes:draft.notes,tags:e.target.value.split(',').map(tag=>tag.trim()).filter(Boolean).slice(0,10)}}))} placeholder="VIP, wholesale, follow-up"/></label><small>Up to 10 tags, 32 characters each. Tags are comma-separated.</small>{canManage&&<div style={{marginTop:10}}><button className="small-button" type="button" disabled={!!saving[key]} onClick={()=>void saveProfile(customer)}>{saving[key]?'Saving…':'Save customer profile'}</button></div>}</section>})()}
  </article>)}</div>}
 </main>;
}

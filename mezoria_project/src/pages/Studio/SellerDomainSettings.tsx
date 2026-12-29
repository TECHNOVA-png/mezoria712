import { useCallback,useEffect,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Store={id:string;name:string;slug:string;status:string};
type Domain={id:string;domain:string;status:'pending_verification'|'verified'|'active'|'failed'|'removed';is_primary:boolean;created_at:string;verified_at:string|null;activated_at:string|null};
type Challenge={id:string;domain:string;status:string;record_name:string;record_value:string};

const statusLabel:Record<Domain['status'],string>={pending_verification:'Awaiting DNS verification',verified:'DNS verified · setup pending',active:'Active',failed:'Needs attention',removed:'Removed'};

export function SellerDomainSettings(){
 const {storeId=''}=useParams();
 const [store,setStore]=useState<Store|null>(null);
 const [domains,setDomains]=useState<Domain[]>([]);
 const [domain,setDomain]=useState('');
 const [challenge,setChallenge]=useState<Challenge|null>(null);
 const [notice,setNotice]=useState('');
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{
  if(!supabase){setNotice('Seller workspace is unavailable.');setLoading(false);return;}
  setLoading(true);
  try{
   const [storeResult,domainResult]=await Promise.all([
    supabase.from('seller_stores').select('id,name,slug,status').eq('id',storeId).maybeSingle(),
    supabase.from('seller_store_domains').select('id,domain,status,is_primary,created_at,verified_at,activated_at').eq('store_id',storeId).order('created_at',{ascending:false})
   ]);
   if(storeResult.error)throw storeResult.error;if(!storeResult.data)throw new Error('Store not found or you do not have access.');
   if(domainResult.error)throw domainResult.error;
   setStore(storeResult.data as Store);setDomains((domainResult.data||[]) as Domain[]);
  }catch(error){setNotice('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setLoading(false);}
 },[storeId]);
 useEffect(()=>{void refresh();},[refresh]);
 async function requestDomain(event:FormEvent){
  event.preventDefault();if(!supabase)return;
  setBusy(true);setNotice('');setChallenge(null);
  try{
   const {data,error}=await supabase.rpc('request_seller_store_domain',{p_store_id:storeId,p_domain:domain.trim()});
   if(error)throw error;
   if(!data?.id||!data?.record_name||!data?.record_value)throw new Error('Domain request did not return DNS instructions.');
   setChallenge(data as Challenge);setDomain('');setNotice('Domain request created. Add this TXT record at your domain provider.');
   await refresh();
  }catch(error){setNotice('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 async function showChallenge(id:string){
  if(!supabase)return;setBusy(true);setNotice('');
  try{const {data,error}=await supabase.rpc('get_seller_store_domain_challenge',{p_domain_id:id});if(error)throw error;if(!data?.record_name||!data?.record_value)throw new Error('DNS instructions are not available for this request.');setChallenge(data as Challenge);setNotice('DNS instructions loaded.');}
  catch(error){setNotice('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 async function verifyDomain(id:string){
  if(!supabase)return;setBusy(true);setNotice('');
  try{
   const {data,error}=await supabase.functions.invoke('verify-seller-store-domain',{body:{domain_id:id}});
   if(error)throw error;
   setNotice(data?.message||'Verification check completed.');await refresh();
  }catch(error){setNotice('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 async function removeDomain(id:string){
  if(!supabase||!window.confirm('Remove this domain request? It will no longer be eligible for activation.'))return;
  setBusy(true);setNotice('');
  try{const {error}=await supabase.rpc('remove_seller_store_domain',{p_domain_id:id});if(error)throw error;setChallenge(null);setNotice('Domain removed.');await refresh();}
  catch(error){setNotice('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 if(loading)return <main className="content-section"><p>Loading custom-domain settings…</p></main>;
 if(!store)return <main className="content-section"><div className="notice" role="alert">{notice||'Store unavailable.'}</div><Link to="/seller-dashboard">Back to seller dashboard</Link></main>;
 return <main className="content-section" style={{maxWidth:1000,margin:'0 auto'}}>
  <div className="page-intro" style={{textAlign:'left'}}><span className="eyebrow">MÉZORIA · SELLER WEBSITE</span><h1>Connect your domain.</h1><p>Manage the public domain for <strong>{store.name}</strong>. Your existing MÉZORIA store URL remains available.</p></div>
  {notice&&<div className="notice" role="status" aria-live="polite">{notice}</div>}
  <section className="glass-panel info-panel" style={{marginBottom:20}}>
   <h2>Use a domain you own</h2>
   <p>Enter a domain such as <strong>yourbrand.com</strong> or <strong>shop.yourbrand.com</strong>. You must own or control its DNS settings.</p><ol style={{paddingLeft:20,lineHeight:1.7}}><li>Enter the exact domain or subdomain you control.</li><li>Generate the TXT verification record and copy its host and value into your DNS provider.</li><li>Return here and refresh verification after the DNS record has propagated.</li></ol><small>Do not remove existing MX, website or other DNS records. Add the verification TXT record alongside them.</small>
   <form className="form-panel" onSubmit={requestDomain}>
    <label>Custom domain<input required type="text" autoComplete="url" maxLength={253} value={domain} onChange={event=>setDomain(event.target.value.toLowerCase().trim())} placeholder="yourbrand.com"/></label>
    <button className="pill-button" disabled={busy||store.status!=='published'}>{busy?'Please wait…':'Generate DNS verification record'}</button>
    {store.status!=='published'&&<small>Your store must be approved and published before connecting a custom domain.</small>}
   </form>
  </section>
  {challenge&&<section className="glass-panel info-panel" style={{marginBottom:20}}>
   <h2>Add this DNS TXT record</h2>
   <p>Open your domain provider’s DNS settings and create this TXT record exactly as shown.</p>
   <div style={{display:'grid',gap:12}}>
    <label>Record type<input readOnly value="TXT"/></label>
    <label>Host / Name<input readOnly value={challenge.record_name}/></label>
    <label>Value<input readOnly value={challenge.record_value}/></label>
   </div>
   <p><small>DNS updates can take time to appear. Keep this page open until you have saved the record.</small></p>
  </section>}
  <section className="glass-panel info-panel">
   <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><h2>Your domains</h2><button type="button" className="small-button" onClick={()=>void refresh()} disabled={busy}>Refresh</button></div>
   {domains.length===0?<p>No custom domains have been requested yet.</p>:<div style={{display:'grid',gap:12}}>{domains.map(item=><article key={item.id} style={{borderTop:'1px solid var(--border-color,rgba(75,16,36,.15))',paddingTop:14}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><div><strong>{item.domain}</strong><p style={{margin:'5px 0'}}>{statusLabel[item.status]}{item.is_primary?' · Primary':''}</p></div>
     <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{item.status==='pending_verification'&&<><button type="button" className="small-button" disabled={busy} onClick={()=>void showChallenge(item.id)}>Show DNS record</button><button type="button" className="small-button" disabled={busy} onClick={()=>void verifyDomain(item.id)}>Check DNS</button></>}{item.status!=='removed'&&<button type="button" className="small-button" disabled={busy} onClick={()=>void removeDomain(item.id)}>Remove</button>}</div>
    </div>
    {item.status==='verified'&&<p><small>Ownership is verified. MÉZORIA still needs to provision host routing and SSL before this domain can go live.</small></p>}
    {item.status==='active'&&<p><small>Domain is activated by the platform host.</small></p>}
   </article>)}</div>}
  </section>
  <section className="glass-panel info-panel" style={{marginTop:20}}><h2>Important before launch</h2><p>DNS verification proves domain ownership only. A verified domain is not automatically a live website. MÉZORIA must configure the hosting provider’s domain routing and SSL certificate before visitors can use it. Until then, your storefront remains at <strong>mezoria.store/{store.slug}</strong>.</p></section>
  <p style={{marginTop:20}}><Link to="/seller-dashboard">← Back to seller dashboard</Link></p>
 </main>;
}

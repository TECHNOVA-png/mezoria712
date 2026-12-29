import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, supabaseProjectUrl } from '../../config/supabase';
type Item={id:string;product_title:string;variant_label?:string|null;variant_sku?:string|null;quantity:number;unit_price:number;line_total:number};
type Payment={id:string;status:string;provider:string;amount:number|null;currency:string;created_at:string};
type RefundRequest={id:string;status:string;reason:string;admin_note:string|null;refund_reference:string|null;processed_at:string|null;created_at:string};
type Order={id:string;status:string;total:number;currency:string;metadata?:Record<string,any>|null;created_at:string;paid_at:string|null;payment_provider:string;fulfilment_status:string;shipping_provider:string|null;tracking_number:string|null;shipped_at:string|null;delivered_at:string|null;order_items:Item[];payments:Payment[];refund_requests:RefundRequest[]};
const money=(v:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c||'USD',maximumFractionDigits:2}).format(Number(v||0));
const date=(v:string|null)=>v?new Date(v).toLocaleString():'Not recorded';
const fulfilmentSteps=['unfulfilled','processing','packed','shipped','delivered'] as const;
const fulfilmentLabels=['Order received','Processing','Packed','Shipped','Delivered'];
const fulfilmentTime=(order:Order,step:string)=>step==='shipped'?order.shipped_at:step==='delivered'?order.delivered_at:null;
export function CustomerOrders(){
 const [orders,setOrders]=useState<Order[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(''),[busy,setBusy]=useState(''),[proofFile,setProofFile]=useState<File|null>(null),[reference,setReference]=useState('');
 const loadSequence=useRef(0);
 const load=useCallback(async()=>{
  const requestSequence=++loadSequence.current;
  if(!supabase){if(requestSequence===loadSequence.current){setError('Store connection is unavailable.');setLoading(false);}return;}
  setLoading(true);setError('');
  try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user){if(requestSequence===loadSequence.current)setOrders([]);throw new Error('Sign in to view your orders.');}
   const {data,error:queryError}=await supabase.from('orders').select('id,status,total,currency,metadata,created_at,paid_at,payment_provider,fulfilment_status,shipping_provider,tracking_number,shipped_at,delivered_at,order_items(id,product_title,variant_label,variant_sku,quantity,unit_price,line_total),payments(id,status,provider,amount,currency,created_at),refund_requests(id,status,reason,admin_note,refund_reference,processed_at,created_at)').eq('user_id',user.id).order('created_at',{ascending:false});
   if(queryError)throw queryError;
   const rows=(data||[]) as unknown as Order[];
   if(requestSequence!==loadSequence.current)return;
   setOrders(rows);setSelected(current=>current&&rows.some(x=>x.id===current)?current:rows[0]?.id||'');
  }catch(e){if(requestSequence===loadSequence.current)setError('Your order request could not be completed. Please refresh and try again.');}
  finally{if(requestSequence===loadSequence.current)setLoading(false);}
 },[]);
 useEffect(()=>{void load();return()=>{loadSequence.current+=1;};},[load]);
 useEffect(()=>{
  if(!supabase)return;
  let active=true;
  let channel:ReturnType<NonNullable<typeof supabase>['channel']>|null=null;
  void (async()=>{
   const {data:{user},error}=await supabase.auth.getUser();
   if(!active||error||!user)return;
   channel=supabase.channel('customer-orders-live-'+user.id)
    .on('postgres_changes',{event:'*',schema:'public',table:'orders',filter:'user_id=eq.'+user.id},()=>{if(active)void load();})
    .on('postgres_changes',{event:'*',schema:'public',table:'refund_requests',filter:'user_id=eq.'+user.id},()=>{if(active)void load();})
    .subscribe();
  })();
  return()=>{active=false;if(channel)void supabase?.removeChannel(channel);};
 },[load]);
 const active=orders.find(o=>o.id===selected)||null;
 async function cancel(o:Order){if(!supabase||busy||!window.confirm('Cancel this unpaid order?'))return;setBusy(o.id);setError('');try{const {error}=await supabase.rpc('cancel_unpaid_customer_order',{p_order_id:o.id,p_reason:'Customer cancelled from order details'});if(error)throw error;await load();}catch(e){setError('Your order request could not be completed. Please refresh and try again.');}finally{setBusy('');}}
 async function submitProof(o:Order){
  if(!supabase||!proofFile||busy)return;
  const allowed=['image/png','image/jpeg','image/webp','application/pdf'];
  if(!allowed.includes(proofFile.type)){setError('Choose a PNG, JPG, WEBP or PDF payment proof.');return;}
  if(proofFile.size===0){setError('The selected payment proof file is empty.');return;}
  if(proofFile.size>10*1024*1024){setError('Payment proof must be 10 MB or smaller.');return;}
  if(reference.trim().length<4||reference.trim().length>120){setError('Transaction reference must be 4–120 characters.');return;}
  setBusy(o.id);setError('');
  let uploadedPath:string|null=null;
  let submissionRequestStarted=false;
  try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user)throw new Error('Your session expired. Please sign in again.');
   const extension=proofFile.name.split('.').pop()?.toLowerCase()||'jpg';
   const path=`${user.id}/${o.id}/${crypto.randomUUID()}.${extension}`;
   const upload=await supabase.storage.from('payment-proofs').upload(path,proofFile,{upsert:false,contentType:proofFile.type});
   if(upload.error)throw upload.error;
   uploadedPath=path;
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw new Error('Your session expired. Please sign in again.');
   submissionRequestStarted=true;
   const response=await fetch(`${supabaseProjectUrl}/functions/v1/submit-payment-proof`,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},
    body:JSON.stringify({order_id:o.id,proof_path:path,reference:reference.trim()})
   });
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Could not submit payment proof.');
   uploadedPath=null;
   setProofFile(null);setReference('');
   await load();
   setError('Payment proof submitted. MÉZORIA will review it before confirming your order.');
  }catch(e:any){
   if(uploadedPath&&!submissionRequestStarted){
    try{
     const cleanup=await supabase.storage.from('payment-proofs').remove([uploadedPath]);
     if(cleanup.error)console.warn('Could not clean up an unsubmitted payment proof upload.',cleanup.error);
    }catch(cleanupError){console.warn('Could not clean up an unsubmitted payment proof upload.',cleanupError);}
   }else if(uploadedPath&&submissionRequestStarted){
    try{
     const {data:paymentState,error:stateError}=await supabase.from('payments').select('status').eq('order_id',o.id).order('created_at',{ascending:false}).limit(1).maybeSingle();
     if(!stateError&&paymentState?.status==='proof_submitted'){
      const {data:orderState,error:orderStateError}=await supabase.from('orders').select('metadata').eq('id',o.id).maybeSingle();
      if(!orderStateError&&orderState?.metadata?.payment_proof_path!==uploadedPath){
       const cleanup=await supabase.storage.from('payment-proofs').remove([uploadedPath]);
       if(cleanup.error)console.warn('Could not remove the duplicate retry upload.',cleanup.error);
      }
      uploadedPath=null;setProofFile(null);setReference('');await load();
      setError('Payment proof received. MÉZORIA will review it before confirming your order.');
      return;
     }
    }catch(reconciliationError){console.warn('Could not reconcile the payment proof response.',reconciliationError);}
    console.warn('Payment proof submission outcome is uncertain; keeping the private file for safe admin reconciliation.');
   }
   setError('Your payment proof could not be submitted. Please try again.');
  }
  finally{setBusy('');}
 }
 async function refund(o:Order){if(!supabase||busy)return;const reason=window.prompt('Tell us why you are requesting a refund (at least 10 characters):');if(!reason)return;if(reason.trim().length<10){setError('Please provide at least 10 characters.');return;}setBusy(o.id);setError('');try{const {error}=await supabase.rpc('request_order_refund',{p_order_id:o.id,p_reason:reason.trim()});if(error)throw error;await load();setError('Refund request submitted. Its review status is now shown in this order.');}catch(e){setError('Your order request could not be completed. Please refresh and try again.');}finally{setBusy('');}}
 return <main className="content-section" style={{minHeight:'65vh'}}><header className="customer-orders-heading" style={{display:'flex',justifyContent:'space-between',gap:14,alignItems:'end',flexWrap:'wrap',marginBottom:20}}><div><span className="eyebrow">YOUR MÉZORIA ACCOUNT</span><h1 style={{color:'#4B1024',margin:'6px 0'}}>Orders & delivery.</h1><p style={{margin:0,color:'#786970'}}>Open an order to see its items, payment review and delivery progress.</p></div><button className="small-button" type="button" onClick={()=>void load()} disabled={loading}>Refresh orders</button></header>
 {error&&<div className="notice" role="status">{error}</div>}{loading?<div className="glass-panel info-panel">Loading your orders…</div>:!orders.length?<div className="glass-panel info-panel"><h2>No orders yet.</h2><p>Your MÉZORIA purchases and payment updates will appear here.</p><Link className="pill-button" to="/shop">Explore the shop</Link></div>:
 <div className="customer-orders-layout" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:16,alignItems:'start'}}><section className="glass-panel info-panel customer-order-history" style={{padding:14}}><h2 style={{fontSize:24}}>Order history</h2>{orders.map(o=><button type="button" key={o.id} className="order-card" aria-pressed={selected===o.id} onClick={()=>setSelected(o.id)} style={{display:'block',width:'100%',textAlign:'left',cursor:'pointer',border:selected===o.id?'1px solid #4B1024':undefined,background:selected===o.id?'#f8eee8':undefined}}><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><strong>#{o.id.slice(0,8).toUpperCase()}</strong><strong>{o.status.replaceAll('_',' ')}</strong></div><small>{new Date(o.created_at).toLocaleDateString()} · {o.order_items?.length||0} item(s)</small><strong style={{display:'block',marginTop:8}}>{money(o.total,o.currency)}</strong></button>)}</section>
 {active&&<section className="glass-panel info-panel customer-order-detail" style={{padding:18,minWidth:0}}><span className="eyebrow">ORDER DETAILS</span><h2 style={{fontSize:25}}>#{active.id.toUpperCase()}</h2><p role="status" aria-live="polite">{active.status.replaceAll('_',' ')} · {active.fulfilment_status?.replaceAll('_',' ')||'unfulfilled'}</p><small>Placed: {date(active.created_at)}</small><h3>Items</h3>{(active.order_items||[]).map(i=><article key={i.id} className="order-card"><div><strong>{i.product_title}</strong><small style={{display:'block'}}>Quantity {i.quantity} · {money(i.unit_price,active.currency)} each{i.variant_label?' · '+i.variant_label:''}{i.variant_sku?' · SKU '+i.variant_sku:''}</small></div><strong>{money(i.line_total,active.currency)}</strong></article>)}{active.metadata?.customer_details&&<div className="cart-row"><span>Standard delivery</span><strong>{Number(active.metadata.shipping_amount??active.metadata.customer_details?.shipping_amount??0)===0?'Free':money(Number(active.metadata.shipping_amount??active.metadata.customer_details?.shipping_amount),active.currency)}</strong></div>}<div className="cart-total"><strong>Order total</strong><strong>{money(active.total,active.currency)}</strong></div><h3>Payment</h3><p>Method: {active.payment_provider?.toLowerCase()==='cod'||active.payments?.some(p=>p.provider?.toLowerCase()==='cod')?'Cash on delivery':active.payment_provider||'Not recorded'}</p>{(active.payment_provider?.toLowerCase()==='cod'||active.payments?.some(p=>p.provider?.toLowerCase()==='cod'))&&<p>Pay the courier in cash when your parcel arrives. No advance payment or payment screenshot is required.</p>}{active.payments?.length?active.payments.map(p=><article className="order-card" key={p.id}><div><strong>{p.status.replaceAll('_',' ')}</strong><small style={{display:'block'}}>{p.provider} · {date(p.created_at)}</small></div>{p.amount!=null&&<strong>{money(p.amount,p.currency||active.currency)}</strong>}</article>):<p>Payment record is not available yet.</p>}{active.paid_at&&<p><small>Paid at: {date(active.paid_at)}</small></p>}{active.payment_provider?.toLowerCase()!=='cod'&&!active.payments?.some(p=>p.provider?.toLowerCase()==='cod')&&['pending','awaiting_payment'].includes(active.status)&&active.payments?.[0]?.status==='pending'&&<section style={{margin:'16px 0',padding:16,border:'1px solid #decfc6',borderRadius:14,background:'#fff9f4'}}><h3 style={{marginTop:0}}>Submit or replace payment proof</h3><p>Upload your payment receipt and enter its transaction reference. Files stay in private payment storage for admin review.</p><label>Payment proof (PNG, JPG, WEBP or PDF, max 10 MB)<input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf" onChange={e=>setProofFile(e.target.files?.[0]||null)}/></label><label style={{display:'block',marginTop:10}}>Transaction reference<input required minLength={4} maxLength={120} autoComplete="off" value={reference} onChange={e=>setReference(e.target.value)} placeholder="Enter payment transaction ID" /></label><button type="button" className="pill-button" style={{marginTop:12}} disabled={!!busy||!proofFile||reference.trim().length<4||reference.trim().length>120} onClick={()=>void submitProof(active)}>{busy===active.id?'Submitting…':'Submit payment proof'}</button></section>}<h3>Refund requests</h3>{active.refund_requests?.length?active.refund_requests.map(r=><article className="order-card" key={r.id}><div><strong>{r.status.replaceAll('_',' ')}</strong><small style={{display:'block'}}>Requested: {date(r.created_at)}</small><p style={{whiteSpace:'pre-wrap'}}>{r.reason}</p>{r.admin_note&&<p><small>Admin update: {r.admin_note}</small></p>}{r.refund_reference&&<p><small>Refund reference: {r.refund_reference}</small></p>}{r.processed_at&&<p><small>Processed: {date(r.processed_at)}</small></p>}</div></article>):<p>No refund request has been submitted for this order.</p>}<h3>Delivery tracking</h3>{(['cancelled','returned','return_requested'].includes(active.fulfilment_status||'')||active.status==='cancelled')?<p role="status">This order is {active.fulfilment_status||active.status}. Contact support if you need help.</p>:<><p>Status: <strong>{(active.fulfilment_status||'unfulfilled').replaceAll('_',' ')}</strong></p><ol aria-label="Order delivery progress" style={{listStyle:'none',padding:0,margin:'14px 0',display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:6}}>{fulfilmentSteps.map((step,index)=>{const current=fulfilmentSteps.indexOf((active.fulfilment_status||'unfulfilled') as typeof fulfilmentSteps[number]);const complete=index<=current;return <li key={step} aria-current={index===current?'step':undefined} style={{minWidth:0,textAlign:'center',fontSize:11,color:complete?'#4B1024':'#8b7d82'}}><span aria-hidden="true" style={{display:'block',height:5,borderRadius:8,marginBottom:7,background:complete?'#4B1024':'#e6ddd8'}}/><strong style={{display:'block',overflowWrap:'anywhere'}}>{fulfilmentLabels[index]}</strong>{fulfilmentTime(active,step)&&<small style={{display:'block',marginTop:4}}>{date(fulfilmentTime(active,step))}</small>}</li>})}</ol></>}{active.tracking_number?<p>Courier: {active.shipping_provider||'Courier'}<br/>Tracking number: <strong>{active.tracking_number}</strong><br/>Shipped: {date(active.shipped_at)}<br/>Delivered: {date(active.delivered_at)}</p>:<p>Tracking details will appear after dispatch. Digital products are available in <Link to="/downloads">Downloads library</Link> after payment approval.</p>}{['pending','awaiting_payment'].includes(active.status)&&active.fulfilment_status==='unfulfilled'&&active.payments?.[0]?.status==='pending'&&<button type="button" className="small-button" disabled={!!busy} onClick={()=>void cancel(active)}>{busy===active.id?'Please wait…':'Cancel unpaid order'}</button>}{['paid','fulfilled','completed'].includes(active.status)&&!active.refund_requests?.some(r=>['requested','under_review','approved','processed'].includes(r.status))&&<button type="button" className="small-button" disabled={!!busy} onClick={()=>void refund(active)}>{busy===active.id?'Submitting…':'Request refund review'}</button>}</section>}</div>}
 <p style={{marginTop:18}}><Link to="/dashboard">← Back to dashboard</Link></p></main>;
}
import {useCallback,useEffect,useMemo,useState} from 'react';
import {supabase} from '../../config/supabase';

type Payment={id:string;provider:string;status:string;amount:number|string|null;currency:string;provider_payment_id:string|null;created_at:string};
type Order={id:string;customer_name:string|null;customer_email:string|null;status:string;fulfilment_status:string;total:number|string;currency:string;payment_provider:string;paid_at:string|null;created_at:string;tracking_number:string|null;shipping_provider:string|null;metadata:Record<string,unknown>;payments:Payment[]};
type Audit={id:string;order_id:string|null;payment_id:string|null;affiliate_payout_id:string|null;event_source:string;event_name:string;previous_value:Record<string,unknown>;new_value:Record<string,unknown>;actor_id:string|null;created_at:string};

const money=(value:number|string|null,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:currency||'PKR',maximumFractionDigits:2}).format(Number(value||0));
const stamp=(value:string|null)=>value?new Date(value).toLocaleString():'—';

export function PaymentAuditLog(){
 const [orders,setOrders]=useState<Order[]>([]);
 const [rows,setRows]=useState<Audit[]>([]);
 const [filter,setFilter]=useState('');
 const [status,setStatus]=useState('all');
 const [fulfilment,setFulfilment]=useState('all');
 const [source,setSource]=useState('all');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [proofBusy,setProofBusy]=useState('');

 const load=useCallback(async()=>{
  if(!supabase){setError('Supabase is not configured.');setBusy(false);return;}
  setBusy(true);setError('');
  try{
   const [orderResult,auditResult]=await Promise.all([
    supabase.from('orders').select('id,customer_name,customer_email,status,fulfilment_status,total,currency,payment_provider,paid_at,created_at,tracking_number,shipping_provider,metadata,payments(id,provider,status,amount,currency,provider_payment_id,created_at)').order('created_at',{ascending:false}).limit(250),
    supabase.from('payment_audit_log').select('id,order_id,payment_id,affiliate_payout_id,event_source,event_name,previous_value,new_value,actor_id,created_at').order('created_at',{ascending:false}).limit(150)
   ]);
   if(orderResult.error||auditResult.error)setError('Financial records could not be loaded. Please refresh and try again.');
   setOrders((orderResult.data||[]) as unknown as Order[]);
   setRows((auditResult.data||[]) as Audit[]);
  }catch{setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 },[]);

 useEffect(()=>{void load();if(!supabase)return;const channel=supabase.channel('admin-financial-monitor').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>void load()).on('postgres_changes',{event:'*',schema:'public',table:'payments'},()=>void load()).on('postgres_changes',{event:'INSERT',schema:'public',table:'payment_audit_log'},()=>void load()).subscribe();return()=>{void supabase?.removeChannel(channel)}},[load]);

 const visible=useMemo(()=>orders.filter(order=>{
  const term=filter.trim().toLowerCase();
  const matchesTerm=!term||[order.id,order.customer_name||'',order.customer_email||'',order.tracking_number||'',...order.payments.map(p=>p.provider_payment_id||'')].some(v=>v.toLowerCase().includes(term));
  return matchesTerm&&(status==='all'||order.status===status)&&(fulfilment==='all'||order.fulfilment_status===fulfilment);
 }),[orders,filter,status,fulfilment]);
 const visibleAudit=rows.filter(row=>source==='all'||row.event_source===source);
 const counts={total:orders.length,pending:orders.filter(o=>o.status==='pending').length,paid:orders.filter(o=>['paid','processing','fulfilled'].includes(o.status)).length,unfulfilled:orders.filter(o=>o.status==='paid'&&o.fulfilment_status==='unfulfilled').length};

 async function openProof(order:Order){
  const path=order.metadata?.payment_proof_path;
  if(typeof path!=='string'||!path||!supabase)return;
  setProofBusy(order.id);setError('');
  try{
   const {data,error}=await supabase.storage.from('payment-proofs').createSignedUrl(path,300);
   if(error){setError('Financial records could not be loaded. Please refresh and try again.');return;}
   if(data?.signedUrl)window.open(data.signedUrl,'_blank','noopener,noreferrer');
  }catch{setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setProofBusy('');}
 }

 return <section className="admin-module" id="payment-audit">
  <div className="admin-section-heading"><div><span className="blog-kicker">FINANCIAL CONTROL</span><h2>Orders, payments & audit</h2><p>Monitor order state, manual payment records, delivery tracking and immutable event history. Payment decisions remain in the Orders review queue.</p></div><button className="small-button" disabled={busy} onClick={()=>void load()}>{busy?'Loading…':'Refresh records'}</button></div>
  {error&&<p role="alert" className="notice">{error}</p>}
  <div className="admin-stats-grid">
   <article className="admin-stat-card"><span>Recent orders</span><strong>{busy?'—':counts.total}</strong></article>
   <article className="admin-stat-card"><span>Awaiting payment</span><strong>{busy?'—':counts.pending}</strong></article>
   <article className="admin-stat-card"><span>Paid / processing</span><strong>{busy?'—':counts.paid}</strong></article>
   <article className="admin-stat-card"><span>Ready for fulfilment</span><strong>{busy?'—':counts.unfulfilled}</strong></article>
  </div>
  <h3>Order & payment monitor</h3>
  <div className="form-grid">
   <label>Search order, customer, tracking or transaction<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search records…"/></label>
   <label>Order status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{['pending','paid','processing','fulfilled','cancelled','refunded','failed'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
   <label>Fulfilment status<select value={fulfilment} onChange={e=>setFulfilment(e.target.value)}><option value="all">All fulfilment</option>{['unfulfilled','processing','packed','shipped','delivered','cancelled','returned'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
  </div>
  {visible.length?visible.map(order=><article className="order-card" key={order.id}>
   <div style={{minWidth:0,flex:1}}>
    <strong>{order.customer_name||order.customer_email||'Customer'} · {money(order.total,order.currency)}</strong>
    <p>{order.id} · {order.status.replaceAll('_',' ')} · {order.fulfilment_status.replaceAll('_',' ')}</p>
    <p>{order.payments?.length?order.payments.map(p=>p.provider+' · '+p.status+' · '+money(p.amount,p.currency)+' · '+(p.provider_payment_id||'No provider reference')).join(' | '):'No payment row recorded'} </p>
    <p>{order.shipping_provider||'No courier'}{order.tracking_number?' · Tracking '+order.tracking_number:''}</p>
    <small>Created {stamp(order.created_at)} · {order.paid_at?'Paid '+stamp(order.paid_at):'Not marked paid'}</small>
    {order.payments?.map(p=><small key={p.id} style={{display:'block'}}>Payment {p.id} · {stamp(p.created_at)}</small>)}
   </div>
   {typeof order.metadata?.payment_proof_path==='string'&&<button className="small-button" disabled={proofBusy===order.id} onClick={()=>void openProof(order)}>{proofBusy===order.id?'Opening…':'Open private proof'}</button>}
  </article>):<p>{busy?'Loading orders…':'No orders match these filters.'}</p>}
  <div className="admin-section-heading" style={{marginTop:30}}><div><span className="blog-kicker">READ-ONLY EVENT HISTORY</span><h3>Payment & order audit history</h3><p>Records of order, payment, fulfilment and affiliate payout transitions.</p></div></div>
  <label>Event source<select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All event sources</option><option value="order">Orders</option><option value="payment">Payments</option><option value="affiliate_payout">Affiliate payouts</option></select></label>
  {visibleAudit.length?visibleAudit.map(row=><article className="order-card" key={row.id}><div style={{minWidth:0}}><strong>{row.event_name.replaceAll('_',' ')}</strong><p>{row.event_source} · Order {row.order_id||'—'}{row.payment_id?' · Payment '+row.payment_id:''}{row.affiliate_payout_id?' · Affiliate payout '+row.affiliate_payout_id:''}</p><p style={{overflowWrap:'anywhere'}}>Before: {JSON.stringify(row.previous_value)} → After: {JSON.stringify(row.new_value)}</p><small>{stamp(row.created_at)} · Actor: {row.actor_id||'System / external process'}</small></div></article>):<p>{busy?'Loading audit history…':'No audit events found for this source.'}</p>}
 </section>;
}

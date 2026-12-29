import { useCallback,useEffect,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import {SellerStoreNotificationInbox} from './SellerStoreNotificationInbox';

type OrderRow={id:string;order_number:string;buyer_email:string;currency:'PKR'|'USD';subtotal:number;shipping_fee:number;total:number;status:string;payment_status:string;payment_method:string|null;created_at:string;reservation_expires_at:string|null;tracking_reference:string|null;tracking_url:string|null;fulfillment_note:string|null;cancellation_reason:string|null};
type ItemRow={id:string;order_id:string;product_snapshot:{title?:string};variant_snapshot?:{sku?:string;options?:Record<string,string>}|null;quantity:number;unit_price:number;line_total:number};
type ProofRow={id:string;order_id:string;transaction_reference:string;amount:number;currency:string;status:string;created_at:string;review_note:string|null};
type StoreRow={id:string;name:string;status:string};
type RefundRow={id:string;order_id:string;amount:number;currency:'PKR'|'USD';refund_method:string;refund_reference:string|null;reason:string;created_at:string};
type ReturnRow={id:string;order_id:string;reason:string;details:string;status:string;seller_response:string|null;created_at:string};
type ReturnActivity={id:string;return_request_id:string;event_type:string;note:string|null;created_at:string};
type DisputeRow={id:string;return_request_id:string;status:string;reason:string;seller_response:string|null;resolution_note:string|null};
type OrderEvent={id:string;order_id:string;old_status:string|null;new_status:string;old_payment_status:string|null;new_payment_status:string;created_at:string};
const money=(amount:number,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(amount);
const label=(value:string)=>value.replaceAll('_',' ').replace(/\\b\\w/g,c=>c.toUpperCase());

export function SellerOrdersManager(){
 const {storeId=''}=useParams();
 const [store,setStore]=useState<StoreRow|null>(null);
 const [orders,setOrders]=useState<OrderRow[]>([]);
 const [items,setItems]=useState<ItemRow[]>([]);
 const [proofs,setProofs]=useState<ProofRow[]>([]);
 const [refunds,setRefunds]=useState<RefundRow[]>([]);
 const [returns,setReturns]=useState<ReturnRow[]>([]);
 const [returnActivity,setReturnActivity]=useState<ReturnActivity[]>([]);
 const [disputes,setDisputes]=useState<DisputeRow[]>([]);
 const [disputeBusy,setDisputeBusy]=useState<string|null>(null);
 const [events,setEvents]=useState<OrderEvent[]>([]);
 const [returnBusy,setReturnBusy]=useState<string|null>(null);
 const [refundBusy,setRefundBusy]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [role,setRole]=useState('');
 const [updating,setUpdating]=useState<string|null>(null);
 const refresh=useCallback(async()=>{
  if(!supabase){setError('Seller orders are unavailable because Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');
  try{
   const {data:membership,error:membershipError}=await supabase.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();
   if(membershipError)throw membershipError;
   if(!membership||!['owner','manager','support_readonly'].includes(membership.role))throw new Error('You do not have permission to view this store’s orders.');
   const {data:storeData,error:storeError}=await supabase.from('seller_stores').select('id,name,status').eq('id',storeId).maybeSingle();
   if(storeError)throw storeError;if(!storeData)throw new Error('Store not found.');
   const {data:orderRows,error:ordersError}=await supabase.from('seller_store_orders').select('id,order_number,buyer_email,currency,subtotal,shipping_fee,total,status,payment_status,payment_method,created_at,reservation_expires_at,tracking_reference,tracking_url,fulfillment_note,cancellation_reason').eq('store_id',storeId).order('created_at',{ascending:false}).limit(100);
   if(ordersError)throw ordersError;
   const orderIds=(orderRows||[]).map(row=>row.id);
   let itemRows:ItemRow[]=[];let proofRows:ProofRow[]=[];let refundRows:RefundRow[]=[];let returnRows:ReturnRow[]=[];let eventRows:OrderEvent[]=[];let returnActivityRows:ReturnActivity[]=[];let disputeRows:DisputeRow[]=[];
   if(orderIds.length){
    const [itemResult,proofResult,refundResult,returnResult,eventResult]=await Promise.all([
     supabase.from('seller_store_order_items').select('id,order_id,product_snapshot,variant_snapshot,quantity,unit_price,line_total').in('order_id',orderIds),
     supabase.from('seller_store_payment_proofs').select('id,order_id,transaction_reference,amount,currency,status,created_at,review_note').in('order_id',orderIds).order('created_at',{ascending:false}),
     supabase.from('seller_store_order_refunds').select('id,order_id,amount,currency,refund_method,refund_reference,reason,created_at').in('order_id',orderIds).order('created_at',{ascending:false}),
     supabase.from('seller_store_return_requests').select('id,order_id,reason,details,status,seller_response,created_at').in('order_id',orderIds).order('created_at',{ascending:false}),
     supabase.from('seller_store_order_status_events').select('id,order_id,old_status,new_status,old_payment_status,new_payment_status,created_at').in('order_id',orderIds).order('created_at',{ascending:false})
    ]);
    if(itemResult.error)throw itemResult.error;if(proofResult.error)throw proofResult.error;if(refundResult.error)throw refundResult.error;if(returnResult.error)throw returnResult.error;if(eventResult.error)throw eventResult.error;
    itemRows=(itemResult.data||[]) as ItemRow[];proofRows=(proofResult.data||[]) as ProofRow[];refundRows=(refundResult.data||[]) as RefundRow[];returnRows=(returnResult.data||[]) as ReturnRow[];eventRows=(eventResult.data||[]) as OrderEvent[];const returnIds=returnRows.map(row=>row.id);if(returnIds.length){const [activityResult,disputeResult]=await Promise.all([supabase.from('seller_store_return_events').select('id,return_request_id,event_type,note,created_at').in('return_request_id',returnIds).order('created_at',{ascending:true}),supabase.from('seller_store_return_disputes').select('id,return_request_id,status,reason,seller_response,resolution_note').in('return_request_id',returnIds)]);if(activityResult.error)throw activityResult.error;if(disputeResult.error)throw disputeResult.error;returnActivityRows=(activityResult.data||[]) as ReturnActivity[];disputeRows=(disputeResult.data||[]) as DisputeRow[];}
   }
   setStore(storeData as StoreRow);setRole(membership.role);setOrders((orderRows||[]) as OrderRow[]);setItems(itemRows);setProofs(proofRows);setRefunds(refundRows);setReturns(returnRows);setEvents(eventRows);setReturnActivity(returnActivityRows);setDisputes(disputeRows);
  }catch{setError('Orders could not be loaded. Please refresh and try again.');}
  finally{setLoading(false);}
 },[storeId]);
 async function recordRefund(event:FormEvent<HTMLFormElement>,orderId:string){
  event.preventDefault();if(!supabase)return;const form=new FormData(event.currentTarget);
  setRefundBusy(orderId);setError('');
  try{
   const {error}=await supabase.rpc('record_seller_store_order_refund',{p_store_id:storeId,p_order_id:orderId,p_amount:Number(form.get('amount')),p_refund_method:String(form.get('refund_method')||''),p_reason:String(form.get('reason')||'').trim(),p_refund_reference:String(form.get('refund_reference')||'').trim()||null});
   if(error)throw error;await refresh();
  }catch{setError('Refund record could not be saved. Please try again.');}
  finally{setRefundBusy(null);}
 }
 async function reviewReturn(event:FormEvent<HTMLFormElement>,requestId:string){
  event.preventDefault();if(!supabase)return;const form=new FormData(event.currentTarget);const submitter=(event.nativeEvent as SubmitEvent).submitter;const decision=submitter instanceof HTMLButtonElement&&submitter.name==='decision'?submitter.value:'';if(!['approved','rejected'].includes(decision))return;setReturnBusy(requestId);setError('');
  try{const {error}=await supabase.rpc('review_seller_store_return_request',{p_request_id:requestId,p_decision:decision,p_response:String(form.get('seller_response')||'').trim()||null});if(error)throw error;await refresh();}
  catch{setError('Return review failed. Please refresh and try again.');}finally{setReturnBusy(null);}
 }
 async function respondToDispute(event:FormEvent<HTMLFormElement>,disputeId:string){event.preventDefault();if(!supabase)return;const form=new FormData(event.currentTarget);setDisputeBusy(disputeId);setError('');try{const {error}=await supabase.rpc('respond_seller_store_return_dispute',{p_dispute_id:disputeId,p_response:String(form.get('response')||'').trim()});if(error)throw error;await refresh();}catch{setError('Dispute response failed. Please try again.');}finally{setDisputeBusy(null);}}
 async function updateFulfillment(event:FormEvent<HTMLFormElement>,orderId:string){
  event.preventDefault();if(!supabase)return;const form=new FormData(event.currentTarget);
  setUpdating(orderId);setError('');
  try{
   const {error}=await supabase.rpc('seller_update_store_order_fulfillment',{
    p_order_id:orderId,p_status:String(form.get('status')||''),
    p_tracking_reference:String(form.get('tracking_reference')||'').trim()||null,
    p_tracking_url:String(form.get('tracking_url')||'').trim()||null,
    p_fulfillment_note:String(form.get('fulfillment_note')||'').trim()||null
   });
   if(error)throw error;await refresh();
  }catch{setError('Fulfilment update failed. Please refresh and try again.');}
  finally{setUpdating(null);}
 }
 useEffect(()=>{void refresh();},[refresh]);
 const paid=orders.filter(order=>order.payment_status==='verified').length;
 const review=orders.filter(order=>['proof_submitted','under_review'].includes(order.payment_status)).length;
 const verifiedTotals=orders.filter(order=>order.payment_status==='verified').reduce<Record<string,number>>((totals,order)=>{totals[order.currency]=(totals[order.currency]||0)+Number(order.total);return totals;},{});const totalLabel=Object.entries(verifiedTotals).map(([currency,amount])=>money(amount,currency)).join(' · ')||money(0,orders[0]?.currency||'USD');
 if(loading)return <main className="content-section"><p>Loading seller orders…</p></main>;
 if(!store)return <main className="content-section"><p className="notice" role="alert">{error||'Store unavailable.'}</p><Link to="/seller-dashboard">Back to stores</Link></main>;
 return <main className="content-section" style={{maxWidth:1180,margin:'0 auto',color:'#24151b'}}>
  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
   <div><span className="eyebrow">MÉZORIA / SELLER ORDERS</span><h1 style={{margin:'8px 0'}}>{store.name} orders</h1><p style={{margin:0}}>Private orders and manual payment-review status for this store.</p><p style={{margin:'8px 0 0',fontSize:13,color:'#6d5a61'}}>Review each order, wait for MÉZORIA to verify payment, then move fulfilment forward and add an HTTPS courier tracking link when shipped.</p></div>
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Link className="small-button" to="/seller-dashboard">Back to stores</Link><button className="small-button" type="button" onClick={()=>void refresh()}>Refresh orders</button></div>
  </div>
  <SellerStoreNotificationInbox storeId={storeId}/>
  {error&&<p className="notice" role="alert">{error}</p>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,margin:'20px 0'}}>
   {[['Orders',orders.length],['Payment verified',paid],['Awaiting review',review],['Verified order value',totalLabel]].map(([title,value])=><article key={String(title)} style={{background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:16,padding:16}}><small>{title}</small><h2 style={{margin:'8px 0 0'}}>{value}</h2></article>)}
  </div>
  {orders.length===0?<div className="glass-panel info-panel"><h2>No seller orders yet</h2><p>New orders for this store will appear here when seller checkout is enabled.</p></div>:<div style={{display:'grid',gap:14}}>
   {orders.map(order=>{
    const orderItems=items.filter(item=>item.order_id===order.id);
    const orderEvents=events.filter(event=>event.order_id===order.id);
    const orderProofs=proofs.filter(proof=>proof.order_id===order.id);
    const orderRefunds=refunds.filter(refund=>refund.order_id===order.id);
    const refundedTotal=orderRefunds.reduce((sum,refund)=>sum+Number(refund.amount),0);
    const refundable=Math.max(0,Number(order.total)-refundedTotal);
    const timeline=<section style={{marginTop:12,paddingTop:12,borderTop:'1px solid rgba(75,16,36,.14)'}}><strong>Order activity</strong>{orderEvents.length?orderEvents.map(event=><p key={event.id}><small>{new Date(event.created_at).toLocaleString()} · {event.old_status?event.old_status.replaceAll('_',' ')+' → ':''}{event.new_status.replaceAll('_',' ')} · payment: {event.new_payment_status.replaceAll('_',' ')}</small></p>):<p><small>No status changes recorded yet.</small></p>}</section>;
    return <article key={order.id} className="glass-panel info-panel" style={{padding:18}}>
     <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
      <div><span className="eyebrow">{order.order_number}</span><h2 style={{margin:'6px 0'}}>{money(Number(order.total),order.currency)}</h2><p style={{margin:'4px 0'}}>{order.buyer_email}</p><small>{new Date(order.created_at).toLocaleString()}</small></div>
      <div style={{display:'flex',gap:6,flexWrap:'wrap',alignContent:'flex-start'}}><span className="small-button">{label(order.status)}</span><span className="small-button">{label(order.payment_status)}</span></div>
     </div>
     <div style={{borderTop:'1px solid rgba(75,16,36,.12)',marginTop:14,paddingTop:12}}><strong>Items</strong>
      {orderItems.map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'7px 0'}}><span>{item.product_snapshot?.title||'Seller product'}{item.variant_snapshot?.options?' · '+Object.entries(item.variant_snapshot.options).map(([key,value])=>key+': '+value).join(' / '):''}{item.variant_snapshot?.sku?' · SKU '+item.variant_snapshot.sku:''} × {item.quantity}</span><strong>{money(Number(item.line_total),order.currency)}</strong></div>)}
      <p><small>Payment method: {label(order.payment_method||'not selected')} · Subtotal: {money(Number(order.subtotal),order.currency)}</small></p>
      {order.reservation_expires_at&&order.payment_status!=='verified'&&<p><small>Inventory reservation expiry: {new Date(order.reservation_expires_at).toLocaleString()}</small></p>}
     </div>
     {order.tracking_reference&&<p><small>Tracking reference: {order.tracking_reference}</small></p>}
     {order.tracking_url&&<p><a href={order.tracking_url} target="_blank" rel="noreferrer">Open courier tracking ↗</a></p>}
     {order.fulfillment_note&&<p><small>Fulfillment note: {order.fulfillment_note}</small></p>}
     {timeline}
     {order.cancellation_reason&&<p><small>Buyer cancellation reason: {order.cancellation_reason}</small></p>}
     {orderProofs.length>0&&<div style={{borderTop:'1px solid rgba(75,16,36,.12)',marginTop:12,paddingTop:12}}><strong>Payment proof history</strong>{orderProofs.map(proof=><p key={proof.id} style={{margin:'8px 0'}}><small>{label(proof.status)} · {proof.transaction_reference} · {money(Number(proof.amount),proof.currency)} · {new Date(proof.created_at).toLocaleString()}{proof.review_note?' · '+proof.review_note:''}</small></p>)}</div>}
     {returns.filter(request=>request.order_id===order.id).map(request=>{const dispute=disputes.find(item=>item.return_request_id===request.id);return <section key={request.id} style={{borderTop:'1px solid rgba(75,16,36,.12)',marginTop:12,paddingTop:12}}><strong>Buyer return request · {label(request.status)}</strong><p><small>{label(request.reason)} · {request.details}</small></p>{request.seller_response&&<p><small>Seller response: {request.seller_response}</small></p>}<strong>Return activity</strong>{returnActivity.filter(item=>item.return_request_id===request.id).map(item=><p key={item.id}><small>{new Date(item.created_at).toLocaleString()} · {label(item.event_type)}{item.note?' · '+item.note:''}</small></p>)}{['owner','manager'].includes(role)&&request.status==='submitted'&&<form onSubmit={event=>void reviewReturn(event,request.id)} style={{display:'grid',gap:8}}><label>Response (optional)<input name="seller_response" maxLength={1000}/></label><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="pill-button" type="submit" name="decision" value="approved" disabled={returnBusy===request.id}>Approve return</button><button className="small-button" type="submit" name="decision" value="rejected" disabled={returnBusy===request.id}>Reject return</button></div></form>}{dispute&&<div style={{marginTop:10,padding:10,border:'1px solid rgba(75,16,36,.16)',borderRadius:10}}><strong>Buyer dispute · {label(dispute.status)}</strong><p><small>{dispute.reason}</small></p>{dispute.seller_response&&<p><small>Your response: {dispute.seller_response}</small></p>}{dispute.resolution_note&&<p><small>Admin resolution: {dispute.resolution_note}</small></p>}{['owner','manager'].includes(role)&&['open','seller_responded'].includes(dispute.status)&&<form onSubmit={event=>void respondToDispute(event,dispute.id)} style={{display:'grid',gap:8}}><label>Response to buyer<textarea name='response' minLength={10} maxLength={2000} required rows={3}/></label><button className='small-button' disabled={disputeBusy===dispute.id}>{disputeBusy===dispute.id?'Saving…':'Send dispute response'}</button></form>}</div>}</section>;})}
     <div style={{borderTop:'1px solid rgba(75,16,36,.12)',marginTop:12,paddingTop:12}}><strong>Refund ledger</strong><p><small>Recorded refunds: {money(refundedTotal,order.currency)} · Remaining refundable: {money(refundable,order.currency)}</small></p>{orderRefunds.map(refund=><p key={refund.id} style={{margin:'7px 0'}}><small>{money(Number(refund.amount),refund.currency)} · {label(refund.refund_method)} · {refund.reason}{refund.refund_reference?' · '+refund.refund_reference:''} · {new Date(refund.created_at).toLocaleString()}</small></p>)}
      {['owner','manager'].includes(role)&&order.payment_status==='verified'&&refundable>0&&<form onSubmit={event=>void recordRefund(event,order.id)} style={{display:'grid',gap:9,marginTop:10}}><strong>Record a refund already paid to the buyer</strong><label>Amount<input name="amount" type="number" min="0.01" max={refundable.toFixed(2)} step="0.01" required/></label><label>Refund method<select name="refund_method" required><option value="bank_transfer">Bank transfer</option><option value="mobile_wallet">Mobile wallet</option><option value="cash">Cash</option><option value="card_processor">Card processor</option><option value="store_credit">Store credit</option><option value="other">Other</option></select></label><label>Reason<input name="reason" required minLength={3} maxLength={1000}/></label><label>Reference (optional)<input name="refund_reference" maxLength={160}/></label><button className="pill-button" disabled={refundBusy===order.id}>{refundBusy===order.id?'Saving…':'Save refund record'}</button></form>}
      <small>Ledger entry only. The seller must complete the actual refund through their payment provider or chosen method; MÉZORIA does not transfer funds.</small></div>
     <div style={{borderTop:'1px solid rgba(75,16,36,.12)',marginTop:12,paddingTop:12}}><strong>Refund ledger</strong><p><small>Recorded refunds: {money(refundedTotal,order.currency)} · Remaining refundable: {money(refundable,order.currency)}</small></p>{orderRefunds.map(refund=><p key={refund.id} style={{margin:'7px 0'}}><small>{money(Number(refund.amount),refund.currency)} · {label(refund.refund_method)} · {refund.reason}{refund.refund_reference?' · '+refund.refund_reference:''} · {new Date(refund.created_at).toLocaleString()}</small></p>)}
      {['owner','manager'].includes(role)&&order.payment_status==='verified'&&refundable>0&&<form onSubmit={event=>void recordRefund(event,order.id)} style={{display:'grid',gap:9,marginTop:10}}><strong>Record a refund already paid to the buyer</strong><label>Amount<input name="amount" type="number" min="0.01" max={refundable.toFixed(2)} step="0.01" required/></label><label>Refund method<select name="refund_method" required><option value="bank_transfer">Bank transfer</option><option value="mobile_wallet">Mobile wallet</option><option value="cash">Cash</option><option value="card_processor">Card processor</option><option value="store_credit">Store credit</option><option value="other">Other</option></select></label><label>Reason<input name="reason" required minLength={3} maxLength={1000}/></label><label>Reference (optional)<input name="refund_reference" maxLength={160}/></label><button className="pill-button" disabled={refundBusy===order.id}>{refundBusy===order.id?'Saving…':'Save refund record'}</button></form>}
      <small>Ledger entry only. The seller must complete the actual refund through their payment provider or chosen method; MÉZORIA does not transfer funds.</small></div>
     {['owner','manager'].includes(role)&&order.payment_status==='verified'&&(['paid','processing','shipped'].includes(order.status))&&<form onSubmit={event=>void updateFulfillment(event,order.id)} style={{display:'grid',gap:10,borderTop:'1px solid rgba(75,16,36,.12)',marginTop:12,paddingTop:12}}>
      <strong>Update fulfillment</strong>
      <label>Next status<select name="status" defaultValue={order.status==='paid'?'processing':order.status==='processing'?'shipped':'completed'}><option value="processing" disabled={order.status!=='paid'}>Processing</option><option value="shipped" disabled={order.status!=='processing'}>Shipped</option><option value="completed" disabled={order.status!=='shipped'}>Completed</option></select></label>
      <label>Tracking reference (optional)<input name="tracking_reference" maxLength={120} defaultValue={order.tracking_reference||''}/></label>
      <label>Courier tracking URL (HTTPS only)<input name="tracking_url" type="url" pattern="https://.*" maxLength={500} defaultValue={order.tracking_url||''}/></label>
      <label>Buyer note (optional)<input name="fulfillment_note" maxLength={500} defaultValue={order.fulfillment_note||''}/></label>
      <button className="pill-button" disabled={updating===order.id}>{updating===order.id?'Saving…':'Save fulfillment update'}</button>
     </form>}
    </article>;
   })}
  </div>}
  <p style={{marginTop:18}}><small>Seller order workspace. Only store owners/managers can update fulfillment after admin verifies payment. Payment decisions and payouts remain admin-controlled. Access role: {label(role)}. Showing at most 100 newest orders.</small></p>
 </main>;
}

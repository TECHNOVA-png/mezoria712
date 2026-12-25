import { useCallback,useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Order={id:string;order_number:string;currency:'PKR'|'USD';subtotal:number;shipping_fee:number;total:number;status:string;payment_status:string;payment_method:string|null;created_at:string;updated_at:string;shipping_snapshot:Record<string,string>;tracking_reference:string|null;tracking_url:string|null;fulfillment_note:string|null};
type Item={id:string;order_id:string;product_snapshot:{title?:string};quantity:number;line_total:number};
type Proof={id:string;order_id:string;status:string;transaction_reference:string;review_note:string|null;created_at:string};
type OrderEvent={id:string;order_id:string;old_status:string|null;new_status:string;old_payment_status:string|null;new_payment_status:string;created_at:string};
const money=(n:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:2}).format(Number(n));
const label=(s:string)=>s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
export function BuyerSellerOrders(){
 const [orders,setOrders]=useState<Order[]>([]),[items,setItems]=useState<Item[]>([]),[proofs,setProofs]=useState<Proof[]>([]),[events,setEvents]=useState<OrderEvent[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 const refresh=useCallback(async()=>{const client=supabase;if(!client){setError('Orders are unavailable.');setLoading(false);return;}setLoading(true);setError('');
 try{const {data:{user},error:ue}=await client.auth.getUser();if(ue)throw ue;if(!user)throw new Error('Sign in to view your seller-store orders.');
  const {data,error:oe}=await client.from('seller_store_orders').select('id,order_number,currency,subtotal,shipping_fee,total,status,payment_status,payment_method,created_at,updated_at,shipping_snapshot,tracking_reference,tracking_url,fulfillment_note').eq('buyer_user_id',user.id).order('created_at',{ascending:false}).limit(100);
  if(oe)throw oe;const rows=(data||[]) as Order[];const ids=rows.map(x=>x.id);let itemRows:Item[]=[],proofRows:Proof[]=[],eventRows:OrderEvent[]=[];
  if(ids.length){const [ir,pr,er]=await Promise.all([client.from('seller_store_order_items').select('id,order_id,product_snapshot,quantity,line_total').in('order_id',ids),client.from('seller_store_payment_proofs').select('id,order_id,status,transaction_reference,review_note,created_at').in('order_id',ids).order('created_at',{ascending:false}),client.from('seller_store_order_status_events').select('id,order_id,old_status,new_status,old_payment_status,new_payment_status,created_at').in('order_id',ids).order('created_at',{ascending:false})]);if(ir.error)throw ir.error;if(pr.error)throw pr.error;if(er.error)throw er.error;itemRows=(ir.data||[]) as Item[];proofRows=(pr.data||[]) as Proof[];eventRows=(er.data||[]) as OrderEvent[];}
  setOrders(rows);setItems(itemRows);setProofs(proofRows);setEvents(eventRows);
 }catch(e){setError(e instanceof Error?e.message:'Could not load your orders.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 return <main className="content-section" style={{maxWidth:1040,margin:'0 auto'}}><div className="page-intro" style={{textAlign:'left'}}><span className="eyebrow">YOUR ACCOUNT / SELLER STORES</span><h1>Your store orders.</h1><p>Follow payment review and order status for purchases made from independent MÉZORIA seller stores.</p></div>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><Link to="/dashboard">Back to account</Link><button className="small-button" type="button" onClick={()=>void refresh()} disabled={loading}>Refresh orders</button></div>
  {error&&<p className="notice" role="alert">{error} <Link to="/login">Sign in ↗</Link></p>}
  {loading?<p>Loading orders…</p>:orders.length===0?<div className="glass-panel info-panel"><h2>No seller-store orders yet</h2><p>Orders from independent seller storefronts will appear here.</p><Link to="/website-builder">Explore MÉZORIA Studio</Link></div>:<div style={{display:'grid',gap:14,marginTop:18}}>
   {orders.map(o=><article className="glass-panel info-panel" key={o.id}><div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><span className="eyebrow">{o.order_number}</span><h2>{money(o.total,o.currency)}</h2><small>Subtotal {money(o.subtotal,o.currency)} · Shipping {money(o.shipping_fee||0,o.currency)}</small><small>Placed {new Date(o.created_at).toLocaleString()}</small></div><div style={{display:'flex',gap:6,flexWrap:'wrap',alignContent:'flex-start'}}><span className="small-button">{label(o.status)}</span><span className="small-button">{label(o.payment_status)}</span></div></div>
    <div style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:10,marginTop:10}}><strong>Items</strong>{items.filter(i=>i.order_id===o.id).map(i=><div key={i.id} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'6px 0'}}><span>{i.product_snapshot?.title||'Seller product'} × {i.quantity}</span><strong>{money(i.line_total,o.currency)}</strong></div>)}
     <p><small>Payment method: {label(o.payment_method||'not selected')} · Last updated: {new Date(o.updated_at).toLocaleString()}</small></p>
     {o.shipping_snapshot&&<p><small>Delivery to: {[o.shipping_snapshot.full_name,o.shipping_snapshot.city,o.shipping_snapshot.country].filter(Boolean).join(', ')}</small></p>}{o.tracking_reference&&<p><small>Tracking reference: {o.tracking_reference}</small></p>}{o.tracking_url&&<p><a href={o.tracking_url} target="_blank" rel="noreferrer">Track shipment ↗</a></p>}{o.fulfillment_note&&<p><small>Seller update: {o.fulfillment_note}</small></p>}
     <div style={{marginTop:12}}><strong>Order timeline</strong>{events.filter(ev=>ev.order_id===o.id).map(ev=><p key={ev.id}><small>{new Date(ev.created_at).toLocaleString()} · {ev.old_status?label(ev.old_status)+' → ':''}{label(ev.new_status)} · payment: {label(ev.new_payment_status)}</small></p>)}</div>
     {proofs.filter(p=>p.order_id===o.id).map(p=><p key={p.id}><small>Payment proof: {label(p.status)} · Ref {p.transaction_reference}{p.review_note?' · '+p.review_note:''}</small></p>)}
    </div>
   </article>)}
  </div>}
  <p style={{marginTop:18}}><small>Showing up to 100 recent orders. Shipping progress and a seller-provided courier link appear when the seller updates the order. Courier integrations are not automated.</small></p>
 </main>;
}

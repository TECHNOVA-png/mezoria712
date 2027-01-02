import { useCallback,useEffect,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Summary={currency:string;orders:number;gross_sales:number;refunded_orders:number;refunded_total:number;average_order_value:number};
type Daily={day:string;currency:string;orders:number;sales:number};
type Product={title:string;quantity:number;sales:number;currency:string};
type Promotion={code:string;currency:string;redemptions:number;discount_total:number};
type Analytics={summary:Summary[];daily:Daily[];top_products:Product[];order_statuses:Record<string,number>;promotions:Promotion[];from:string;to:string};
const dateInput=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const money=(value:number,currency:string)=>new Intl.NumberFormat('en',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value||0));

export function SellerAnalytics(){
 const {storeId=''}=useParams();
 const today=new Date();const start=new Date();start.setDate(start.getDate()-29);
 const [from,setFrom]=useState(dateInput(start));const [to,setTo]=useState(dateInput(today));
 const [data,setData]=useState<Analytics|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{
  if(!supabase||!storeId){setError('Seller analytics is unavailable.');setLoading(false);return;}
  setLoading(true);setError('');
  try{
   const fromDate=new Date(from+'T00:00:00.000Z');const toDate=new Date(to+'T00:00:00.000Z');toDate.setUTCDate(toDate.getUTCDate()+1);
   if(Number.isNaN(fromDate.getTime())||Number.isNaN(toDate.getTime())||toDate<=fromDate||toDate.getTime()-fromDate.getTime()>93*86400000)throw new Error('Choose a valid date range of up to 93 days.');
   const {data:result,error:rpcError}=await supabase.rpc('get_seller_store_analytics',{p_store_id:storeId,p_from:fromDate.toISOString(),p_to:toDate.toISOString()});
   if(rpcError)throw rpcError;setData(result as Analytics);
  }catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');setData(null);}
  finally{setLoading(false);}
 },[storeId,from,to]);
 useEffect(()=>{void load();},[load]);
 return <main className="content-section" style={{maxWidth:1120,margin:'0 auto'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}>
   <div><span className="eyebrow">SELLER INSIGHTS</span><h1>Store analytics.</h1><p>Verified sales, refunds, order trends and top products.</p><p style={{margin:'8px 0 0',fontSize:13,color:'#6d5a61'}}>Choose a reporting period below. Revenue is based on verified payments, and PKR and USD totals are never combined.</p></div>
   <Link className="small-button" to="/seller-dashboard">Back to stores</Link>
  </div>
  <section className="glass-panel info-panel" style={{marginBottom:20}}>
   <form onSubmit={event=>{event.preventDefault();void load();}} style={{display:'flex',gap:12,alignItems:'end',flexWrap:'wrap'}}>
    <label style={{display:'grid',gap:5}}>From<input type="date" value={from} max={to} onChange={event=>setFrom(event.target.value)} required/></label>
    <label style={{display:'grid',gap:5}}>To<input type="date" value={to} min={from} max={dateInput(today)} onChange={event=>setTo(event.target.value)} required/></label>
    <button className="pill-button" type="submit" disabled={loading}>{loading?'Loading…':'Apply range'}</button>
   </form>
   <small>Only verified payments count as sales. Values stay separated by currency. Maximum range: 93 days.</small>
  </section>
  {error&&<div className="notice" role="alert">{error}</div>}
  {loading?<p>Loading store analytics…</p>:data&&<>
   <h2>Sales summary</h2>
   <div className="admin-stats-grid" style={{marginBottom:24}}>
    {data.summary.length===0?<article className="admin-stat-card"><span>Verified orders</span><strong>0</strong></article>:data.summary.map(item=><article className="admin-stat-card" key={item.currency}><span>{item.currency} verified sales</span><strong>{money(item.gross_sales,item.currency)}</strong><small>{item.orders} orders · Average {money(item.average_order_value,item.currency)}</small><small>Refunded {item.refunded_orders} · {money(item.refunded_total,item.currency)}</small></article>)}
   </div>
   <section className="glass-panel info-panel" style={{marginBottom:20}}><h2>Daily sales</h2>{data.daily.length===0?<p>No verified sales in this period.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'left'}}><thead><tr><th>Day (UTC)</th><th>Currency</th><th>Orders</th><th>Sales</th></tr></thead><tbody>{data.daily.map((row,index)=><tr key={row.day+row.currency+index}><td>{row.day}</td><td>{row.currency}</td><td>{row.orders}</td><td>{money(row.sales,row.currency)}</td></tr>)}</tbody></table></div>}</section>
   <section className="glass-panel info-panel" style={{marginBottom:20}}><h2>Top products</h2>{data.top_products.length===0?<p>No product sales in this period.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'left'}}><thead><tr><th>Product</th><th>Units</th><th>Currency</th><th>Sales</th></tr></thead><tbody>{data.top_products.map((item,index)=><tr key={item.title+item.currency+index}><td>{item.title}</td><td>{item.quantity}</td><td>{item.currency}</td><td>{money(item.sales,item.currency)}</td></tr>)}</tbody></table></div>}</section>
   <section className="glass-panel info-panel" style={{marginBottom:20}}><h2>Coupon performance</h2>{!data.promotions?.length?<p>No verified coupon redemptions in this period.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'left'}}><thead><tr><th>Coupon</th><th>Currency</th><th>Verified uses</th><th>Discount given</th></tr></thead><tbody>{data.promotions.map((item,index)=><tr key={item.code+item.currency+index}><td>{item.code}</td><td>{item.currency}</td><td>{item.redemptions}</td><td>{money(item.discount_total,item.currency)}</td></tr>)}</tbody></table></div>}<small>Only orders with verified payments are included.</small></section>
   <section className="glass-panel info-panel"><h2>Order status</h2>{Object.keys(data.order_statuses).length===0?<p>No orders in this period.</p>:<div style={{display:'flex',gap:16,flexWrap:'wrap'}}>{Object.entries(data.order_statuses).map(([status,count])=><div key={status}><small>{status.replaceAll('_',' ')}</small><strong style={{display:'block'}}>{count}</strong></div>)}</div>}</section>
  </>}
 </main>;
}

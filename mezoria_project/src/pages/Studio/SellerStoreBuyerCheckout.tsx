import { useEffect,useMemo,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Product={id:string;published_data:{title:string;description:string;price:number;currency:'PKR'|'USD';product_type:'physical'|'digital';inventory:number|null}};
type Order={id:string;order_number:string;currency:'PKR'|'USD';total:number;reservation_expires_at:string};
const money=(n:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:2}).format(n);
const field={width:'100%',padding:12,border:'1px solid rgba(75,16,36,.25)',borderRadius:10,background:'#fffaf4',color:'#24151b'} as const;

export function SellerStoreBuyerCheckout(){
 const {slug=''}=useParams();
 const [store,setStore]=useState<{id:string;name:string}|null>(null);
 const [products,setProducts]=useState<Product[]>([]);
 const [config,setConfig]=useState<any>(null);
 const [qty,setQty]=useState<Record<string,number>>({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[proofBusy,setProofBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [method,setMethod]=useState<'manual_wallet'|'manual_bank'|'cash_on_delivery'>('manual_wallet');
 const [shipping,setShipping]=useState({full_name:'',phone:'',address:'',city:'',region:'',postal_code:'',country:'Pakistan'});
 const [note,setNote]=useState('');
 const [order,setOrder]=useState<Order|null>(null);
 const [file,setFile]=useState<File|null>(null),[reference,setReference]=useState(''),[sender,setSender]=useState(''),[proofSent,setProofSent]=useState(false);
 useEffect(()=>{let live=true;async function load(){const client=supabase;if(!client){setError('Storefront is unavailable.');setLoading(false);return;}try{
  const {data:s,error:se}=await client.from('seller_stores').select('id,name,slug').eq('slug',slug).eq('status','published').maybeSingle();if(se)throw se;if(!s)throw new Error('Store not found or not published.');
  const [c,p]=await Promise.all([client.from('seller_storefront_configs').select('published_config').eq('store_id',s.id).maybeSingle(),client.from('seller_store_products').select('id,published_data').eq('store_id',s.id).eq('status','published').order('published_at',{ascending:false}).limit(100)]);
  if(c.error)throw c.error;if(p.error)throw p.error;if(!c.data?.published_config)throw new Error('Storefront is not published.');
  if(live){setStore(s);setConfig(c.data.published_config);setProducts((p.data||[]) as Product[]);}
 }catch(e){if(live)setError(e instanceof Error?e.message:'Could not load store.');}finally{if(live)setLoading(false);}}void load();return()=>{live=false};},[slug]);
 const lines=useMemo(()=>products.filter(p=>(qty[p.id]||0)>0).map(p=>({p,q:qty[p.id]})),[products,qty]);
 const currency=lines[0]?.p.published_data.currency||'PKR',mixed=lines.some(x=>x.p.published_data.currency!==currency),total=lines.reduce((s,x)=>s+Number(x.p.published_data.price)*x.q,0);
 const physical=lines.every(x=>x.p.published_data.product_type==='physical');
 const theme=config?.theme||{background:'#fffaf4',text:'#24151b',accent:'#9b6a45'};
 const change=(k:string,v:string)=>setShipping(s=>({...s,[k]:v}));
 async function place(e:FormEvent){e.preventDefault();const client=supabase;if(!client||!store)return;setBusy(true);setError('');try{
  const {data:{user},error:ue}=await client.auth.getUser();if(ue)throw ue;if(!user)throw new Error('Sign in before checkout.');if(!user.email_confirmed_at)throw new Error('Verify your email before ordering.');
  if(!lines.length||mixed||!physical)throw new Error('Select physical products in one currency from this store.');
  const {data,error:oe}=await client.rpc('create_seller_store_order',{p_store_id:store.id,p_items:lines.map(x=>({product_id:x.p.id,quantity:x.q})),p_shipping_snapshot:shipping,p_payment_method:method,p_buyer_note:note.trim()||null});
  if(error)throw error;if(!data?.success||!data.order_id)throw new Error('Order could not be created.');
  setOrder({id:data.order_id,order_number:data.order_number,currency:data.currency,total:Number(data.total),reservation_expires_at:data.reservation_expires_at});
  setNotice(method==='cash_on_delivery'?'Cash-on-delivery order placed. The seller will contact you to confirm delivery.':'Order created. Obtain payment details from the seller, complete the transfer, then submit your receipt below.');setQty({});
 }catch(e){setError(e instanceof Error?e.message:'Checkout failed.');}finally{setBusy(false);}}
 async function uploadProof(e:FormEvent){e.preventDefault();const client=supabase;if(!client||!order||!file)return;setProofBusy(true);setError('');
  if(file.size>10*1024*1024||!['image/png','image/jpeg','image/webp','application/pdf'].includes(file.type)){setError('Upload PNG, JPG, WEBP or PDF up to 10 MB.');setProofBusy(false);return;}
  const ext=file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8)||'file',path=order.id+'/'+crypto.randomUUID()+'.'+ext;
  try{const {error:up}=await client.storage.from('seller-payment-proofs').upload(path,file,{contentType:file.type,upsert:false});if(up)throw up;
   const {data,error:pe}=await client.rpc('submit_seller_store_payment_proof',{p_order_id:order.id,p_object_path:path,p_transaction_reference:reference.trim(),p_amount:order.total,p_currency:order.currency,p_sender_name:sender.trim()||null});
   if(pe){await client.storage.from('seller-payment-proofs').remove([path]);throw pe;}if(!data?.success)throw new Error('Proof could not be submitted.');
   setProofSent(true);setNotice('Payment proof submitted securely. Your order is awaiting admin verification, not yet approved.');
  }catch(e){setError(e instanceof Error?e.message:'Proof upload failed. Retry before the stock reservation expires.');}finally{setProofBusy(false);}}
 if(loading)return <main className="content-section"><p>Loading store…</p></main>;
 if(!store||!config)return <main className="content-section"><h1>Store unavailable</h1><p role="alert">{error}</p><Link to="/website-builder">Explore MÉZORIA Studio</Link></main>;
 return <main style={{background:theme.background,color:theme.text,minHeight:'70vh'}}><div style={{maxWidth:1120,margin:'0 auto',padding:'28px 20px'}}>
  <header style={{display:'flex',justifyContent:'space-between',gap:12,borderBottom:'1px solid currentColor',paddingBottom:18}}><h1 style={{fontFamily:'Georgia,serif'}}>{store.name}</h1><small>INDEPENDENT STORE</small></header>
  {config.sections.map((s:any)=><section key={s.id} style={{padding:'35px 0'}}><small style={{color:theme.accent,textTransform:'uppercase'}}>{s.kind}</small><h2 style={{fontFamily:'Georgia,serif',fontSize:'clamp(28px,5vw,48px)'}}>{s.title}</h2><p style={{whiteSpace:'pre-wrap',lineHeight:1.7}}>{s.body}</p></section>)}
  <section style={{padding:'24px 0'}}><h2>Shop this store</h2><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14}}>
   {products.map(p=>{const d=p.published_data,available=d.inventory==null||d.inventory>0;return <article key={p.id} style={{border:'1px solid currentColor',borderRadius:14,padding:16}}><h3>{d.title}</h3><p>{d.description}</p><strong>{money(Number(d.price),d.currency)}</strong><p><small>{d.product_type}{d.inventory!=null?' · '+d.inventory+' in stock':''}</small></p><button className="pill-button" disabled={!available||d.product_type!=='physical'||!!order} onClick={()=>setQty(old=>({...old,[p.id]:Math.min(100,(old[p.id]||0)+1)}))}>{d.product_type==='digital'?'Digital delivery coming soon':available?'Add to bag':'Out of stock'}</button></article>})}
  </div></section>
  <section style={{padding:'24px 0',borderTop:'1px solid currentColor'}}><h2>Your bag ({lines.reduce((s,x)=>s+x.q,0)})</h2>
   {!lines.length&&!order&&<p>Add physical products to begin.</p>}
   {lines.map(x=><div key={x.p.id} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'10px 0'}}><span>{x.p.published_data.title} · {money(Number(x.p.published_data.price),x.p.published_data.currency)}</span><span><button className="small-button" onClick={()=>setQty(old=>({...old,[x.p.id]:Math.max(0,x.q-1)}))}>−</button> {x.q} <button className="small-button" onClick={()=>setQty(old=>({...old,[x.p.id]:Math.min(100,x.q+1)}))}>+</button></span></div>)}
   {lines.length>0&&<p><strong>Subtotal: {money(total,currency)}</strong></p>}
   {lines.length>0&&!order&&<form onSubmit={place} style={{maxWidth:700,display:'grid',gap:12,border:'1px solid currentColor',borderRadius:14,padding:18}}>
    <h3>Delivery details</h3>{([['full_name','Full name'],['phone','Phone / WhatsApp'],['address','Street address'],['city','City'],['region','Province / region'],['postal_code','Postal code'],['country','Country']] as const).map(([k,label])=><label key={k} style={{display:'grid',gap:5}}>{label}<input required maxLength={k==='address'?1000:120} style={field} value={shipping[k]} onChange={e=>change(k,e.target.value)}/></label>)}
    <label>Order note (optional)<textarea style={field} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><h3>Payment</h3>
    <label><input type="radio" checked={method==='manual_wallet'} onChange={()=>setMethod('manual_wallet')}/> Manual wallet</label><label><input type="radio" checked={method==='manual_bank'} onChange={()=>setMethod('manual_bank')}/> Bank transfer</label><label><input type="radio" checked={method==='cash_on_delivery'} onChange={()=>setMethod('cash_on_delivery')}/> Cash on delivery</label>
    {method!=='cash_on_delivery'&&<p>Ask the seller for their payment details before transferring. Never share your PIN, password or OTP. Proof submission does not mean payment is approved.</p>}
    <p><small>Physical items only. One currency per order. The server checks the current product prices and stock; inventory is reserved for 20 minutes.</small></p>
    {mixed&&<p role="alert">Remove products in another currency; one order must use one currency.</p>}
    <button className="pill-button" disabled={busy||mixed||!physical}>{busy?'Placing order…':'Place order'}</button>
   </form>}
   {order&&<article style={{maxWidth:700,border:'1px solid currentColor',borderRadius:14,padding:18,marginTop:18}}><small>ORDER CREATED</small><h3>{order.order_number}</h3><p>Total: <strong>{money(order.total,order.currency)}</strong></p><p>{notice}</p>
    {method!=='cash_on_delivery'&&!proofSent&&<form onSubmit={uploadProof} style={{display:'grid',gap:12}}><label>Transaction reference<input required minLength={4} maxLength={120} style={field} value={reference} onChange={e=>setReference(e.target.value)}/></label><label>Sender name (optional)<input style={field} maxLength={120} value={sender} onChange={e=>setSender(e.target.value)}/></label><label>Receipt (PNG/JPG/WEBP/PDF, max 10 MB)<input required type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="pill-button" disabled={proofBusy||!file}>{proofBusy?'Uploading…':'Submit payment proof'}</button><small>Reservation expiry: {new Date(order.reservation_expires_at).toLocaleString()}</small></form>}
    {proofSent&&<p>Proof submitted. Please wait for admin verification.</p>}<p><Link to="/my-store-orders">View all your seller-store orders ↗</Link></p>
   </article>}
   {error&&<p className="notice" role="alert">{error}</p>}
  </section>
  <footer style={{borderTop:'1px solid currentColor',paddingTop:20,fontSize:12}}>Independent storefront · <Link to="/website-builder">Powered by MÉZORIA</Link></footer>
 </div></main>;
}

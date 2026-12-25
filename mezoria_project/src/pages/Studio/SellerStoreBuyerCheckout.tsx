import { useEffect,useMemo,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Product={id:string;published_data:{title:string;description:string;price:number;currency:'PKR'|'USD';product_type:'physical'|'digital';inventory:number|null}};
type ProductVariant={id:string;product_id:string;sku:string;option_values:Record<string,string>;price_override:number|null;inventory:number};
type Order={id:string;order_number:string;currency:'PKR'|'USD';subtotal:number;shipping_fee:number;discount_total:number;coupon_code:string|null;total:number;reservation_expires_at:string};
type ShippingSettings={enabled:boolean;fee_currency:'PKR'|'USD';flat_fee:number;free_shipping_threshold:number|null;allowed_countries:string[]};
type PaySettings={wallet_enabled:boolean;wallet_provider:string|null;wallet_account_title:string|null;wallet_account_reference:string|null;bank_enabled:boolean;bank_name:string|null;bank_account_title:string|null;bank_account_reference:string|null;payment_note:string|null};
const money=(n:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:2}).format(n);
const countryCodes:Record<string,string>={'PAKISTAN':'PK','PK':'PK','UNITED STATES':'US','UNITED STATES OF AMERICA':'US','USA':'US','US':'US','UNITED KINGDOM':'GB','UK':'GB','GB':'GB','UAE':'AE','UNITED ARAB EMIRATES':'AE','SAUDI ARABIA':'SA','CANADA':'CA','AUSTRALIA':'AU','INDIA':'IN','BANGLADESH':'BD','GERMANY':'DE','FRANCE':'FR','TURKEY':'TR','TÜRKIYE':'TR','QATAR':'QA','KUWAIT':'KW','OMAN':'OM','BAHRAIN':'BH','SINGAPORE':'SG','MALAYSIA':'MY','CHINA':'CN','JAPAN':'JP','SOUTH KOREA':'KR','NEW ZEALAND':'NZ','NETHERLANDS':'NL','ITALY':'IT','SPAIN':'ES','SWEDEN':'SE','NORWAY':'NO','SWITZERLAND':'CH','IRELAND':'IE','SOUTH AFRICA':'ZA'};
const toCountryCode=(value:string)=>{const key=value.trim().toUpperCase();return countryCodes[key]||(/^[A-Z]{2}$/.test(key)?key:key);};
const field={width:'100%',padding:12,border:'1px solid rgba(75,16,36,.25)',borderRadius:10,background:'#fffaf4',color:'#24151b'} as const;

export function SellerStoreBuyerCheckout({storeSlug}:{storeSlug?:string}={}){
 const routeParams=useParams();
 const slug=storeSlug||routeParams.slug||'';
 const [store,setStore]=useState<{id:string;name:string}|null>(null);
 const [products,setProducts]=useState<Product[]>([]);
 const [variants,setVariants]=useState<ProductVariant[]>([]);
 const [selectedVariants,setSelectedVariants]=useState<Record<string,string>>({});
 const [config,setConfig]=useState<any>(null),[paymentSettings,setPaymentSettings]=useState<PaySettings|null>(null),[shippingSettings,setShippingSettings]=useState<ShippingSettings|null>(null);
 const [qty,setQty]=useState<Record<string,number>>({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[proofBusy,setProofBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [method,setMethod]=useState<'manual_wallet'|'manual_bank'>('manual_wallet');
 const [shipping,setShipping]=useState({full_name:'',phone:'',address:'',city:'',region:'',postal_code:'',country:'Pakistan'});
 const [note,setNote]=useState('');
 const [couponCode,setCouponCode]=useState('');
 const [order,setOrder]=useState<Order|null>(null);
 const [file,setFile]=useState<File|null>(null),[reference,setReference]=useState(''),[sender,setSender]=useState(''),[proofSent,setProofSent]=useState(false);
 useEffect(()=>{let live=true;async function load(){const client=supabase;if(!client){setError('Storefront is unavailable.');setLoading(false);return;}try{
  const {data:s,error:se}=await client.from('seller_stores').select('id,name,slug').eq('slug',slug).eq('status','published').maybeSingle();if(se)throw se;if(!s)throw new Error('Store not found or not published.');
  const [c,p,pay,ship]=await Promise.all([client.from('seller_storefront_configs').select('published_config').eq('store_id',s.id).maybeSingle(),client.from('seller_store_products').select('id,published_data').eq('store_id',s.id).eq('status','published').order('published_at',{ascending:false}).limit(100),client.from('seller_store_payment_settings').select('wallet_enabled,wallet_provider,wallet_account_title,wallet_account_reference,bank_enabled,bank_name,bank_account_title,bank_account_reference,payment_note').eq('store_id',s.id).maybeSingle(),client.from('seller_store_shipping_settings').select('enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries').eq('store_id',s.id).maybeSingle()]);
  if(c.error)throw c.error;if(p.error)throw p.error;if(pay.error)throw pay.error;if(ship.error)throw ship.error;if(!c.data?.published_config)throw new Error('Storefront is not published.');
  const productRows=(p.data||[]) as Product[];
  const variantResult=productRows.length?await client.from('seller_store_product_variants').select('id,product_id,sku,option_values,price_override,inventory').in('product_id',productRows.map(row=>row.id)).eq('status','published'):{data:[],error:null};
  if(variantResult.error)throw variantResult.error;
  const stockResult=productRows.length?await client.rpc('get_seller_store_variant_stock',{p_store_id:s.id,p_product_ids:productRows.map(row=>row.id)}):{data:[],error:null};
  if(stockResult.error)throw stockResult.error;
  if(live){const stockByVariant=new Map<string,number>((stockResult.data||[]).map((row:any)=>[String(row.variant_id),Number(row.available_stock)] as [string,number]));const activeVariants=((variantResult.data||[]) as ProductVariant[]).map(v=>({...v,inventory:stockByVariant.get(v.id)??v.inventory}));setStore(s);setConfig(c.data.published_config);setProducts(productRows);setVariants(activeVariants);setSelectedVariants(Object.fromEntries(productRows.map(row=>[row.id,activeVariants.find(v=>v.product_id===row.id)?.id||''])));setPaymentSettings(pay.data as PaySettings|null);setShippingSettings(ship.data as ShippingSettings|null);if(pay.data?.wallet_enabled)setMethod('manual_wallet');else if(pay.data?.bank_enabled)setMethod('manual_bank');}
 }catch(e){if(live)setError(e instanceof Error?e.message:'Could not load store.');}finally{if(live)setLoading(false);}}void load();return()=>{live=false};},[slug]);
 const lines=useMemo(()=>products.flatMap(p=>{const options=variants.filter(v=>v.product_id===p.id);const variant=options.length?(options.find(v=>v.id===(selectedVariants[p.id]||options[0].id))||options[0]):null;const key=p.id+':'+(variant?.id||'base');const q=qty[key]||0;return q>0?[{p,q,variant,key}]:[]}),[products,variants,selectedVariants,qty]);
 const unitPrice=(x:{p:Product;variant:ProductVariant|null})=>Number(x.variant?.price_override??x.p.published_data.price);
 const currency=lines[0]?.p.published_data.currency||'PKR',mixed=lines.some(x=>x.p.published_data.currency!==currency),total=lines.reduce((s,x)=>s+unitPrice(x)*x.q,0);
 const physical=lines.every(x=>x.p.published_data.product_type==='physical');
 const countryCode=toCountryCode(shipping.country);
 const countryAllowed=!shippingSettings?.allowed_countries?.length||shippingSettings.allowed_countries.includes(countryCode);
 const shippingCurrencyMatches=!shippingSettings?.enabled||!lines.length||shippingSettings.fee_currency===currency;
 const shippingFee=shippingSettings?.enabled&&countryAllowed&&!(shippingSettings.free_shipping_threshold!=null&&total>=shippingSettings.free_shipping_threshold)?Number(shippingSettings.flat_fee):0;
 const estimatedTotal=total+shippingFee;
 const theme=config?.theme||{background:'#fffaf4',text:'#24151b',accent:'#9b6a45'};
 const change=(k:string,v:string)=>setShipping(s=>({...s,[k]:v}));
 const optionLabel=(v:ProductVariant)=>Object.entries(v.option_values||{}).map(([key,value])=>key+': '+value).join(' / ')||v.sku;
 async function place(e:FormEvent){e.preventDefault();const client=supabase;if(!client||!store)return;setBusy(true);setError('');try{
  const {data:{user},error:ue}=await client.auth.getUser();if(ue)throw ue;if(!user)throw new Error('Sign in before checkout.');if(!user.email_confirmed_at)throw new Error('Verify your email before ordering.');
  if(!lines.length||mixed||!physical)throw new Error('Select physical products in one currency from this store.');if(!countryAllowed)throw new Error('This seller does not ship to the selected country.');if(!shippingCurrencyMatches)throw new Error('This seller shipping fee is configured in a different currency. Contact the store owner.');if(!paymentSettings||(!paymentSettings.wallet_enabled&&!paymentSettings.bank_enabled))throw new Error('This seller has not configured payment instructions yet.');if(method==='manual_wallet'&&!paymentSettings.wallet_enabled||method==='manual_bank'&&!paymentSettings.bank_enabled)throw new Error('Choose a payment method enabled by this seller.');
  const {data,error:oe}=await client.rpc('create_seller_store_order',{p_store_id:store.id,p_items:lines.map(x=>({product_id:x.p.id,quantity:x.q,...(x.variant?{variant_id:x.variant.id}:{})})),p_shipping_snapshot:{...shipping,country_code:countryCode},p_payment_method:method,p_buyer_note:note.trim()||null,p_coupon_code:couponCode.trim().toUpperCase()||null});
  if(oe)throw oe;if(!data?.success||!data.order_id)throw new Error('Order could not be created.');
  setOrder({id:data.order_id,order_number:data.order_number,currency:data.currency,subtotal:Number(data.subtotal),shipping_fee:Number(data.shipping_fee||0),discount_total:Number(data.discount_total||0),coupon_code:data.coupon_code||null,total:Number(data.total),reservation_expires_at:data.reservation_expires_at});
  setNotice('Order created. Obtain payment details from the seller, complete the transfer, then submit your receipt below.');setQty({});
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
   {products.map(p=>{const d=p.published_data,options=variants.filter(v=>v.product_id===p.id),variant=options.find(v=>v.id===(selectedVariants[p.id]||options[0]?.id))||null,price=Number(variant?.price_override??d.price),available=options.length?!!variant&&variant.inventory>0:d.inventory==null||d.inventory>0,key=p.id+':'+(variant?.id||'base');return <article key={p.id} style={{border:'1px solid currentColor',borderRadius:14,padding:16}}><h3>{d.title}</h3><p>{d.description}</p><strong>{money(price,d.currency)}</strong>{options.length>0&&<label style={{display:'grid',gap:6,margin:'12px 0'}}>Choose option<select style={field} value={variant?.id||''} onChange={e=>setSelectedVariants(old=>({...old,[p.id]:e.target.value}))}>{options.map(v=><option key={v.id} value={v.id}>{optionLabel(v)} · {v.inventory} in stock{v.price_override!=null?' · '+money(v.price_override,d.currency):''}</option>)}</select></label>}<p><small>{d.product_type}{options.length?' · '+(variant?.inventory??0)+' selected option stock':(d.inventory!=null?' · '+d.inventory+' in stock':'')}</small></p><button className="pill-button" disabled={!available||d.product_type!=='physical'||!!order} onClick={()=>setQty(old=>({...old,[key]:Math.min(100,(old[key]||0)+1)}))}>{d.product_type==='digital'?'Digital delivery coming soon':available?'Add to bag':'Out of stock'}</button></article>})}
  </div></section>
  <section style={{padding:'24px 0',borderTop:'1px solid currentColor'}}><h2>Your bag ({lines.reduce((s,x)=>s+x.q,0)})</h2>
   {!lines.length&&!order&&<p>Add physical products to begin.</p>}
   {lines.map(x=><div key={x.key} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'10px 0'}}><span>{x.p.published_data.title}{x.variant?' · '+optionLabel(x.variant):''} · {money(unitPrice(x),x.p.published_data.currency)}</span><span><button className="small-button" onClick={()=>setQty(old=>({...old,[x.key]:Math.max(0,x.q-1)}))}>−</button> {x.q} <button className="small-button" onClick={()=>setQty(old=>({...old,[x.key]:Math.min(100,x.q+1)}))}>+</button></span></div>)}
   {lines.length>0&&<div><p>Subtotal: {money(total,currency)}</p><p>Shipping: {shippingSettings?.enabled?(countryAllowed?(shippingCurrencyMatches?money(shippingFee,currency):'Currency not supported'):'Not available for this country'):'Free / not configured'}</p>{shippingSettings?.free_shipping_threshold!=null&&<small>Free shipping on orders above {money(shippingSettings.free_shipping_threshold,currency)}.</small>}<p><strong>Estimated total: {money(estimatedTotal,currency)}</strong></p></div>}
   {lines.length>0&&!order&&<form onSubmit={place} style={{maxWidth:700,display:'grid',gap:12,border:'1px solid currentColor',borderRadius:14,padding:18}}>
    <h3>Delivery details</h3><label>Coupon code (optional)<input style={field} maxLength={32} autoCapitalize="characters" value={couponCode} onChange={e=>setCouponCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,''))} placeholder="Enter seller coupon code"/></label><small>Discount and eligibility are verified securely when your order is placed.</small><p><Link to="/login">Sign in to your MÉZORIA account</Link> before placing an order. Your account email must be verified.</p>{([['full_name','Full name'],['phone','Phone / WhatsApp'],['address','Street address'],['city','City'],['region','Province / region'],['postal_code','Postal code'],['country','Country']] as const).map(([k,label])=><label key={k} style={{display:'grid',gap:5}}>{label}<input required maxLength={k==='address'?1000:120} style={field} placeholder={k==='country'?'Country name or ISO code (e.g. PK, US, GB)':''} value={shipping[k]} onChange={e=>change(k,e.target.value)}/></label>)}
    <label>Order note (optional)<textarea style={field} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><h3>Payment</h3>{paymentSettings?.wallet_enabled&&<label><input type="radio" name="seller-payment" checked={method==='manual_wallet'} onChange={()=>setMethod('manual_wallet')}/> {paymentSettings.wallet_provider==='jazzcash'?'JazzCash':paymentSettings.wallet_provider==='easypaisa'?'Easypaisa':'Mobile wallet'}</label>}{paymentSettings?.bank_enabled&&<label><input type="radio" name="seller-payment" checked={method==='manual_bank'} onChange={()=>setMethod('manual_bank')}/> Bank transfer</label>}{!paymentSettings?.wallet_enabled&&!paymentSettings?.bank_enabled&&<p role="alert">Seller payment instructions are not configured yet. Please contact the store owner before placing an order.</p>}
    <p>Ask the seller for their payment details before transferring. Never share your PIN, password or OTP. Proof submission does not mean payment is approved.</p>
    <p><small>Physical items only. One currency per order. The server checks the current product prices and stock; inventory is reserved for 20 minutes.</small></p>
    {mixed&&<p role="alert">Remove products in another currency; one order must use one currency.</p>}
    <button className="pill-button" disabled={busy||mixed||!physical||!countryAllowed||!shippingCurrencyMatches||!paymentSettings||(!paymentSettings.wallet_enabled&&!paymentSettings.bank_enabled)}>{busy?'Placing order…':'Place order'}</button>
   </form>}
   {order&&<article style={{maxWidth:700,border:'1px solid currentColor',borderRadius:14,padding:18,marginTop:18}}><small>ORDER CREATED</small><h3>{order.order_number}</h3><p>Subtotal: {money(order.subtotal,order.currency)} · Shipping: {money(order.shipping_fee,order.currency)}</p>{order.discount_total>0&&<p>Coupon {order.coupon_code}: −{money(order.discount_total,order.currency)}</p>}<p>Total: <strong>{money(order.total,order.currency)}</strong></p><p>{notice}</p>
    <section style={{border:'1px solid currentColor',borderRadius:10,padding:12,margin:'12px 0'}}><strong>Seller payment instructions</strong>{order&&paymentSettings?.wallet_enabled&&<p><small>{paymentSettings.wallet_provider==='jazzcash'?'JazzCash':paymentSettings.wallet_provider==='easypaisa'?'Easypaisa':'Wallet'} · {paymentSettings.wallet_account_title} · {paymentSettings.wallet_account_reference}</small></p>}{paymentSettings?.bank_enabled&&<p><small>{paymentSettings.bank_name} · {paymentSettings.bank_account_title} · {paymentSettings.bank_account_reference}</small></p>}{paymentSettings?.payment_note&&<p>{paymentSettings.payment_note}</p>}<small>Transfer the exact order total. Never share PIN, OTP or password.</small></section>
    {!proofSent&&<form onSubmit={uploadProof} style={{display:'grid',gap:12}}><label>Transaction reference<input required minLength={4} maxLength={120} style={field} value={reference} onChange={e=>setReference(e.target.value)}/></label><label>Sender name (optional)<input style={field} maxLength={120} value={sender} onChange={e=>setSender(e.target.value)}/></label><label>Receipt (PNG/JPG/WEBP/PDF, max 10 MB)<input required type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="pill-button" disabled={proofBusy||!file}>{proofBusy?'Uploading…':'Submit payment proof'}</button><small>Reservation expiry: {new Date(order.reservation_expires_at).toLocaleString()}</small></form>}
    {proofSent&&<p>Proof submitted. Please wait for admin verification.</p>}<p><Link to="/my-store-orders">View all your seller-store orders ↗</Link></p>
   </article>}
   {error&&<p className="notice" role="alert">{error}</p>}
  </section>
  <footer style={{borderTop:'1px solid currentColor',paddingTop:20,fontSize:12}}>Independent storefront · <Link to="/website-builder">Powered by MÉZORIA</Link></footer>
 </div></main>;
}

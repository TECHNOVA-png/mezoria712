import { useCallback,useEffect,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Supplier={id:string;name:string;contact_name:string|null;email:string|null;phone:string|null;status:'active'|'archived'};
type Product={id:string;draft_data:{title:string;product_type:string};status:string};
type Variant={id:string;product_id:string;sku:string;option_values:Record<string,string>;inventory:number;status:string};
type PurchaseOrder={id:string;supplier_id:string;order_number:string;status:string;expected_at:string|null;notes:string|null;created_at:string};
type PurchaseItem={id:string;purchase_order_id:string;product_id:string;variant_id:string|null;quantity_ordered:number;quantity_received:number;unit_cost:number|null};
type DraftLine={product_id:string;variant_id:string;quantity:string;unit_cost:string};
const newLine=():DraftLine=>({product_id:'',variant_id:'',quantity:'1',unit_cost:''});

export function SellerPurchasingManager(){
 const {storeId=''}=useParams();
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [variants,setVariants]=useState<Variant[]>([]);
 const [orders,setOrders]=useState<PurchaseOrder[]>([]);
 const [items,setItems]=useState<PurchaseItem[]>([]);
 const [supplierName,setSupplierName]=useState('');
 const [supplierContact,setSupplierContact]=useState('');
 const [supplierEmail,setSupplierEmail]=useState('');
 const [supplierPhone,setSupplierPhone]=useState('');
 const [supplierNotes,setSupplierNotes]=useState('');
 const [selectedSupplier,setSelectedSupplier]=useState('');
 const [orderNumber,setOrderNumber]=useState('');
 const [expectedAt,setExpectedAt]=useState('');
 const [orderNotes,setOrderNotes]=useState('');
 const [lines,setLines]=useState<DraftLine[]>([newLine()]);
 const [receiving,setReceiving]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const refresh=useCallback(async()=>{if(!supabase){setError('Purchasing is unavailable because Supabase is not configured.');setLoading(false);return;}setLoading(true);setError('');
  try{const {data:membership,error:me}=await supabase.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();if(me)throw me;if(!membership||!['owner','manager'].includes(membership.role))throw new Error('Only store owners and managers can access supplier and purchasing records.');
   const [supplierResult,productResult,variantResult,orderResult]=await Promise.all([
    supabase.from('seller_store_suppliers').select('id,name,contact_name,email,phone,status').eq('store_id',storeId).order('name').limit(250),
    supabase.from('seller_store_products').select('id,draft_data,status').eq('store_id',storeId).neq('status','archived').limit(250),
    supabase.from('seller_store_product_variants').select('id,product_id,sku,option_values,inventory,status').eq('store_id',storeId).neq('status','archived').limit(500),
    supabase.from('seller_store_purchase_orders').select('id,supplier_id,order_number,status,expected_at,notes,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(100)
   ]);
   if(supplierResult.error)throw supplierResult.error;if(productResult.error)throw productResult.error;if(variantResult.error)throw variantResult.error;if(orderResult.error)throw orderResult.error;
   const orderRows=(orderResult.data||[]) as PurchaseOrder[];let itemRows:PurchaseItem[]=[];
   if(orderRows.length){const {data,error}=await supabase.from('seller_store_purchase_order_items').select('id,purchase_order_id,product_id,variant_id,quantity_ordered,quantity_received,unit_cost').eq('store_id',storeId).in('purchase_order_id',orderRows.map(o=>o.id));if(error)throw error;itemRows=(data||[]) as PurchaseItem[];}
   setSuppliers((supplierResult.data||[]) as Supplier[]);setProducts(((productResult.data||[]) as Product[]).filter(p=>p.draft_data?.product_type==='physical'));setVariants((variantResult.data||[]) as Variant[]);setOrders(orderRows);setItems(itemRows);if(!selectedSupplier&&supplierResult.data?.[0])setSelectedSupplier(supplierResult.data[0].id);
  }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setLoading(false);}
 },[storeId,selectedSupplier]);
 useEffect(()=>{void Promise.resolve().then(()=>refresh());},[refresh]);
 async function createSupplier(event:FormEvent){event.preventDefault();if(!supabase||busy)return;setBusy(true);setError('');setNotice('');
  try{const {data,error}=await supabase.rpc('save_seller_store_supplier',{p_store_id:storeId,p_supplier_id:null,p_name:supplierName.trim(),p_contact_name:supplierContact.trim()||null,p_email:supplierEmail.trim()||null,p_phone:supplierPhone.trim()||null,p_notes:supplierNotes.trim()||null});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Supplier could not be saved.');setSupplierName('');setSupplierContact('');setSupplierEmail('');setSupplierPhone('');setSupplierNotes('');setSelectedSupplier(data.supplier_id);setNotice('Supplier saved.');await refresh();}
  catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 function updateLine(index:number,patch:Partial<DraftLine>){setLines(current=>current.map((line,i)=>i===index?{...line,...patch}:line));}
 async function createOrder(event:FormEvent){event.preventDefault();if(!supabase||busy)return;if(!selectedSupplier||!orderNumber.trim()||!lines.length){setError('Choose a supplier, order number and at least one product.');return;}
  const payload=lines.map(line=>({product_id:line.product_id,variant_id:line.variant_id||null,quantity:Number(line.quantity),unit_cost:line.unit_cost===''?null:Number(line.unit_cost)}));
  if(payload.some(x=>!x.product_id||!Number.isInteger(x.quantity)||x.quantity<1||(x.unit_cost!==null&&(!Number.isFinite(x.unit_cost)||x.unit_cost<0)))){setError('Check every product, quantity and unit cost.');return;}
  if(new Set(payload.map(x=>x.product_id+'|'+(x.variant_id||'base'))).size!==payload.length){setError('Each product or SKU can appear only once per purchase order.');return;}
  setBusy(true);setError('');setNotice('');
  try{const {data,error}=await supabase.rpc('create_seller_store_purchase_order',{p_store_id:storeId,p_supplier_id:selectedSupplier,p_order_number:orderNumber.trim(),p_expected_at:expectedAt||null,p_notes:orderNotes.trim()||null,p_items:payload});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Purchase order could not be created.');setOrderNumber('');setExpectedAt('');setOrderNotes('');setLines([newLine()]);setNotice('Purchase order draft created. Mark it ordered when it has been sent to the supplier.');await refresh();}
  catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function changeStatus(order:PurchaseOrder,status:'ordered'|'cancelled'){if(!supabase||busy)return;if(!window.confirm(status==='ordered'?'Mark this purchase order as sent to the supplier?':'Cancel this draft purchase order?'))return;setBusy(true);setError('');setNotice('');
  try{const {error}=await supabase.rpc('set_seller_store_purchase_order_status',{p_store_id:storeId,p_order_id:order.id,p_status:status});if(error)throw error;setNotice('Purchase order updated.');await refresh();}
  catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function receive(item:PurchaseItem){if(!supabase||busy)return;const quantity=Number(receiving[item.id]);if(!Number.isInteger(quantity)||quantity<1){setError('Enter a whole number of units to receive.');return;}setBusy(true);setError('');setNotice('');
  try{const {data,error}=await supabase.rpc('receive_seller_store_purchase_order_item',{p_store_id:storeId,p_order_id:item.purchase_order_id,p_item_id:item.id,p_quantity:quantity});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Stock could not be received.');setReceiving(current=>({...current,[item.id]:''}));setNotice('Stock received and inventory movement recorded.');await refresh();}
  catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 const productTitle=(id:string)=>products.find(p=>p.id===id)?.draft_data.title||'Physical product';
 const supplierNameFor=(id:string)=>suppliers.find(s=>s.id===id)?.name||'Supplier';
 if(loading)return <main className="content-section"><p>Loading purchasing workspace…</p></main>;
 return <main className="content-section" style={{maxWidth:1180,margin:'0 auto'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><span className="eyebrow">MÉZORIA / INVENTORY OPERATIONS</span><h1 style={{margin:'8px 0'}}>Suppliers & purchasing</h1><p>Manage suppliers, create purchase orders and receive stock into your catalogue.</p><p style={{margin:'8px 0 0',fontSize:13,color:'#6d5a61'}}>Workflow: save a supplier → prepare a draft purchase order → mark it ordered after sending it → record each delivery as stock arrives. Receiving is limited to the outstanding quantity.</p></div><Link className="small-button" to="/seller-dashboard">Back to stores</Link></div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  <section className="glass-panel info-panel" style={{marginBottom:16}}><h2>Add supplier</h2><form onSubmit={createSupplier} className="form-panel"><label>Supplier / company name<input required minLength={2} maxLength={120} value={supplierName} onChange={e=>setSupplierName(e.target.value)}/></label><label>Contact person<input maxLength={120} value={supplierContact} onChange={e=>setSupplierContact(e.target.value)}/></label><label>Email<input type="email" maxLength={254} value={supplierEmail} onChange={e=>setSupplierEmail(e.target.value)}/></label><label>Phone<input maxLength={40} value={supplierPhone} onChange={e=>setSupplierPhone(e.target.value)}/></label><label>Notes<textarea maxLength={1000} value={supplierNotes} onChange={e=>setSupplierNotes(e.target.value)}/></label><button className="pill-button" disabled={busy}>Save supplier</button></form><p><small>{suppliers.length} suppliers · {suppliers.filter(s=>s.status==='active').length} active</small></p></section>
  <section className="glass-panel info-panel" style={{marginBottom:16}}><h2>Create purchase order</h2>{!suppliers.some(s=>s.status==='active')?<p>Add an active supplier before creating a purchase order.</p>:products.length===0?<p>Add physical products to your catalogue before creating a purchase order.</p>:<form className="form-panel" onSubmit={createOrder}>
   <label>Supplier<select required value={selectedSupplier} onChange={e=>setSelectedSupplier(e.target.value)}>{suppliers.filter(s=>s.status==='active').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label>Purchase order number<input required minLength={2} maxLength={40} value={orderNumber} onChange={e=>setOrderNumber(e.target.value)} placeholder="PO-2026-001"/></label>
   <label>Expected delivery date<input type="date" value={expectedAt} onChange={e=>setExpectedAt(e.target.value)}/></label>
   <label>Order notes<textarea maxLength={1000} value={orderNotes} onChange={e=>setOrderNotes(e.target.value)}/></label>
   <h3>Order lines</h3>{lines.map((line,index)=><div key={index} style={{border:'1px solid rgba(75,16,36,.14)',borderRadius:12,padding:12,marginBottom:10,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:10}}>
    <label>Physical product<select required value={line.product_id} onChange={e=>updateLine(index,{product_id:e.target.value,variant_id:''})}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.draft_data.title}</option>)}</select></label>
    <label>SKU variant (optional)<select value={line.variant_id} onChange={e=>updateLine(index,{variant_id:e.target.value})}><option value="">Base product stock</option>{variants.filter(v=>v.product_id===line.product_id).map(v=><option key={v.id} value={v.id}>{v.sku} · {Object.values(v.option_values||{}).join(' / ')}</option>)}</select></label>
    <label>Quantity<input required type="number" min="1" max="1000000" step="1" value={line.quantity} onChange={e=>updateLine(index,{quantity:e.target.value})}/></label>
    <label>Unit cost (optional)<input type="number" min="0" step="0.01" value={line.unit_cost} onChange={e=>updateLine(index,{unit_cost:e.target.value})}/></label>
    {lines.length>1&&<button type="button" className="small-button" onClick={()=>setLines(current=>current.filter((_,i)=>i!==index))}>Remove line</button>}
   </div>)}<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" className="small-button" disabled={lines.length>=20} onClick={()=>setLines(current=>[...current,newLine()])}>Add another product</button><button className="pill-button" disabled={busy}>Create draft purchase order</button></div>
  </form>}</section>
  <section><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}><h2>Purchase orders</h2><button className="small-button" type="button" onClick={()=>void refresh()} disabled={busy}>Refresh</button></div>
   {orders.length===0?<p>No purchase orders yet.</p>:<div style={{display:'grid',gap:14}}>{orders.map(order=>{const orderItems=items.filter(i=>i.purchase_order_id===order.id);return <article key={order.id} className="glass-panel info-panel" style={{padding:16}}><div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><span className="eyebrow">{order.status.replaceAll('_',' ').toUpperCase()}</span><h3 style={{margin:'6px 0'}}>{order.order_number}</h3><p style={{margin:'4px 0'}}>{supplierNameFor(order.supplier_id)}</p><small>Created {new Date(order.created_at).toLocaleDateString()} {order.expected_at?'· Expected '+order.expected_at:''}</small></div><div style={{display:'flex',gap:8,alignItems:'flex-start',flexWrap:'wrap'}}>{order.status==='draft'&&<><button className="small-button" disabled={busy} onClick={()=>void changeStatus(order,'ordered')}>Mark ordered</button><button className="small-button" disabled={busy} onClick={()=>void changeStatus(order,'cancelled')}>Cancel draft</button></>}</div></div>
    {orderItems.map(item=>{const outstanding=item.quantity_ordered-item.quantity_received;const variant=variants.find(v=>v.id===item.variant_id);return <div key={item.id} style={{borderTop:'1px solid rgba(75,16,36,.12)',paddingTop:10,marginTop:10}}><strong>{productTitle(item.product_id)}{variant?' · '+variant.sku:''}</strong><p><small>Ordered {item.quantity_ordered} · Received {item.quantity_received} · Outstanding {outstanding}{item.unit_cost!==null?' · Unit cost '+Number(item.unit_cost).toFixed(2):''}</small></p>{['ordered','partially_received'].includes(order.status)&&outstanding>0&&<form onSubmit={e=>{e.preventDefault();void receive(item);}} style={{display:'flex',gap:8,alignItems:'end',flexWrap:'wrap'}}><label>Receive units<input type="number" min="1" max={outstanding} step="1" required value={receiving[item.id]||''} onChange={e=>setReceiving(current=>({...current,[item.id]:e.target.value}))}/></label><button className="small-button" disabled={busy}>Receive stock</button></form>}</div>;})}
    {order.notes&&<p><small>Notes: {order.notes}</small></p>}</article>;})}</div>}
  </section>
 </main>;
}

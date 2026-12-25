import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react';
import {Link,useParams} from 'react-router-dom';
import {supabase} from '../../config/supabase';

type Product={id:string;published_data:{title?:string;price?:number|string;currency?:'PKR'|'USD';sku?:string}};
type Inventory={id:string;product_id:string;sku:string|null;barcode:string|null;quantity_on_hand:number;unit_cost:number;low_stock_threshold:number};
type Expense={id:string;category:string;description:string;amount:number;currency:'PKR'|'USD';expense_date:string};
type Order={id:string;order_number:string;buyer_email:string;currency:'PKR'|'USD';total:number;status:string;payment_status:string;created_at:string;tracking_reference:string|null;tracking_url:string|null};
type Sale={id:string;sale_number:string;currency:'PKR'|'USD';total:number;payment_method:string;status:string;created_at:string};
type Customer={id:string;full_name:string;email:string|null;phone:string|null;created_at:string};
type Movement={id:string;product_id:string;movement_type:string;quantity_delta:number;unit_cost:number;reason:string|null;created_at:string};
type OrderEvent={id:string;order_id:string;old_status:string|null;new_status:string;old_payment_status:string|null;new_payment_status:string;created_at:string};
type Summary={currency:'PKR'|'USD';revenue:number;cost_of_goods:number;gross_profit:number;expenses:number;platform_fees:number;net_profit:number;unknown_cost_revenue:number;profit_complete:boolean};
const money=(n:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:2}).format(Number(n||0));
const date=(v:string)=>new Date(v).toLocaleDateString();
const inputStyle:React.CSSProperties={width:'100%',padding:'11px 12px',borderRadius:10,border:'1px solid var(--border-color,#d8c9c9)',background:'var(--surface,#fff)',color:'inherit'};
const cardStyle:React.CSSProperties={padding:18,borderRadius:16,border:'1px solid var(--border-color,#e6dddd)',background:'var(--surface,#fff)'};

export function SellerBusinessManager(){
 const {storeId=''}=useParams();
 const [storeName,setStoreName]=useState('');
 const [role,setRole]=useState('');
 const [products,setProducts]=useState<Product[]>([]);
 const [inventory,setInventory]=useState<Inventory[]>([]);
 const [expenses,setExpenses]=useState<Expense[]>([]);
 const [orders,setOrders]=useState<Order[]>([]);
 const [sales,setSales]=useState<Sale[]>([]);
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [movements,setMovements]=useState<Movement[]>([]);
 const [orderEvents,setOrderEvents]=useState<OrderEvent[]>([]);
 const [summary,setSummary]=useState<Summary[]>([]);
 const [range,setRange]=useState('30');
 const [section,setSection]=useState('overview');
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [stockProduct,setStockProduct]=useState('');
 const [stockDelta,setStockDelta]=useState('1');
 const [unitCost,setUnitCost]=useState('');
 const [lowStock,setLowStock]=useState('5');
 const [stockReason,setStockReason]=useState('');
 const [stockSku,setStockSku]=useState('');
 const [stockBarcode,setStockBarcode]=useState('');
 const [posSearch,setPosSearch]=useState('');
 const [expenseCategory,setExpenseCategory]=useState('supplies');
 const [expenseDescription,setExpenseDescription]=useState('');
 const [expenseAmount,setExpenseAmount]=useState('');
 const [expenseCurrency,setExpenseCurrency]=useState<'PKR'|'USD'>('PKR');
 const [expenseDate,setExpenseDate]=useState(new Date().toISOString().slice(0,10));
 const [posProduct,setPosProduct]=useState('');
 const [posQty,setPosQty]=useState('1');
 const [posPayment,setPosPayment]=useState('cash');
 const [posDiscount,setPosDiscount]=useState('0');
 const [customerName,setCustomerName]=useState('');
 const [customerPhone,setCustomerPhone]=useState('');
 const [customerEmail,setCustomerEmail]=useState('');
 const [posNote,setPosNote]=useState('');
 const client=supabase;
 const reload=useCallback(async()=>{
  if(!client){setError('Business manager is unavailable because Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');
  try{
   const {data:u}=await client.auth.getUser();if(!u.user)throw new Error('Please sign in to manage this business.');
   const {data:m,error:me}=await client.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('user_id',u.user.id).eq('is_active',true).maybeSingle();if(me)throw me;
   if(!m||!['owner','manager','analyst'].includes(m.role))throw new Error('Business manager access is limited to store owners, managers and analysts.');setRole(m.role);
   const {data:s,error:se}=await client.from('seller_stores').select('name').eq('id',storeId).maybeSingle();if(se)throw se;if(!s)throw new Error('Store not found.');setStoreName(s.name);
   const from=new Date();from.setDate(from.getDate()-(Number(range)-1));from.setHours(0,0,0,0);const to=new Date();to.setDate(to.getDate()+1);to.setHours(0,0,0,0);
   const [p,i,e,o,ps,c,mv,ev,report]=await Promise.all([
    client.from('seller_store_products').select('id,published_data').eq('store_id',storeId).eq('status','published').order('created_at',{ascending:false}).limit(200),
    client.from('seller_store_inventory').select('id,product_id,sku,barcode,quantity_on_hand,unit_cost,low_stock_threshold').eq('store_id',storeId).order('updated_at',{ascending:false}),
    client.from('seller_store_expenses').select('id,category,description,amount,currency,expense_date').eq('store_id',storeId).order('expense_date',{ascending:false}).limit(100),
    client.from('seller_store_orders').select('id,order_number,buyer_email,currency,total,status,payment_status,created_at,tracking_reference,tracking_url').eq('store_id',storeId).order('created_at',{ascending:false}).limit(12),
    client.from('seller_store_pos_sales').select('id,sale_number,currency,total,payment_method,status,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(12),
    client.from('seller_store_customers').select('id,full_name,email,phone,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(100),
    client.from('seller_store_stock_movements').select('id,product_id,movement_type,quantity_delta,unit_cost,reason,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(30),
    client.from('seller_store_order_status_events').select('id,order_id,old_status,new_status,old_payment_status,new_payment_status,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(30),
    client.rpc('get_seller_business_summary',{p_store_id:storeId,p_from:from.toISOString(),p_to:to.toISOString()})
   ]);
   for(const x of [p,i,e,o,ps,c,mv,ev,report])if(x.error)throw x.error;
   setProducts((p.data||[]) as Product[]);setInventory((i.data||[]) as Inventory[]);setExpenses((e.data||[]) as Expense[]);setOrders((o.data||[]) as Order[]);setSales((ps.data||[]) as Sale[]);setCustomers((c.data||[]) as Customer[]);setMovements((mv.data||[]) as Movement[]);setOrderEvents((ev.data||[]) as OrderEvent[]);setSummary((report.data?.currencies||[]) as Summary[]);
  }catch(err){setError(err instanceof Error?err.message:'Business data could not be loaded.');}finally{setLoading(false);}
 },[client,storeId,range]);
 useEffect(()=>{void reload();},[reload]);
 const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products]);
 const inventoryByProduct=useMemo(()=>new Map(inventory.map(i=>[i.product_id,i])),[inventory]);
 const lowItems=inventory.filter(i=>i.quantity_on_hand<=i.low_stock_threshold);
 const selectedProduct=products.find(p=>p.id===posProduct);
 async function submitStock(e:FormEvent){e.preventDefault();if(!client||busy)return;setBusy(true);setError('');setNotice('');
  try{const delta=Number(stockDelta),cost=Number(unitCost),threshold=Number(lowStock);if(!stockProduct||!Number.isInteger(delta)||delta===0||!Number.isFinite(cost)||cost<0||!Number.isInteger(threshold)||threshold<0)throw new Error('Enter a product, whole-number stock change, valid cost and low-stock threshold.');
   const {data,error:err}=await client.rpc('adjust_seller_store_stock',{p_store_id:storeId,p_product_id:stockProduct,p_quantity_delta:delta,p_unit_cost:cost,p_low_stock_threshold:threshold,p_reason:stockReason.trim()||null,p_sku:stockSku.trim()||null,p_barcode:stockBarcode.trim()||null});if(err)throw err;if(!data?.success)throw new Error('Stock could not be updated.');
   setNotice('Stock updated and movement recorded.');setStockReason('');await reload();
  }catch(err){setError(err instanceof Error?err.message:'Stock update failed.');}finally{setBusy(false);}}
 async function submitExpense(e:FormEvent){e.preventDefault();if(!client||busy)return;setBusy(true);setError('');setNotice('');
  try{const amount=Number(expenseAmount);if(!Number.isFinite(amount)||amount<=0)throw new Error('Enter a valid expense amount.');
   const {data,error:err}=await client.rpc('create_seller_store_expense',{p_store_id:storeId,p_category:expenseCategory,p_description:expenseDescription.trim(),p_amount:amount,p_currency:expenseCurrency,p_expense_date:expenseDate,p_reference:null});if(err)throw err;if(!data?.success)throw new Error('Expense could not be saved.');
   setExpenseDescription('');setExpenseAmount('');setNotice('Business expense saved and included in profit reports.');await reload();
  }catch(err){setError(err instanceof Error?err.message:'Expense could not be saved.');}finally{setBusy(false);}}
 async function submitSale(e:FormEvent){e.preventDefault();if(!client||busy)return;setBusy(true);setError('');setNotice('');
  try{if(!posProduct||!Number.isInteger(Number(posQty))||Number(posQty)<1)throw new Error('Select a product and valid quantity.');
   const {data,error:err}=await client.rpc('create_seller_store_pos_sale',{p_store_id:storeId,p_items:[{product_id:posProduct,quantity:Number(posQty)}],p_payment_method:posPayment,p_discount:Number(posDiscount)||0,p_tax:0,p_customer:customerName.trim()?{full_name:customerName.trim(),phone:customerPhone.trim()||null,email:customerEmail.trim()||null}:{},p_note:posNote.trim()||null});if(err)throw err;if(!data?.success)throw new Error('POS sale was not completed.');
   setNotice('Sale recorded: '+data.sale_number+' · '+money(Number(data.total),data.currency));setPosQty('1');setPosDiscount('0');setCustomerName('');setCustomerPhone('');setCustomerEmail('');setPosNote('');await reload();
  }catch(err){setError(err instanceof Error?err.message:'POS sale failed.');}finally{setBusy(false);}}
 const tabs=[['overview','Overview'],...(role==='analyst'?[]:[['pos','POS sale'],['inventory','Inventory'],['expenses','Expenses']]),['customers','Customers'],['orders','Orders & tracking'],['reports','Profit reports']];
 return <main className="content-section" style={{maxWidth:1180,margin:'0 auto'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',flexWrap:'wrap'}}><div><span className="eyebrow">MÉZORIA BUSINESS MANAGER</span><h1>{storeName||'Business overview'}</h1><p>Sales, orders, stock, expenses and business performance in one workspace.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Link className="small-button" to={`/seller-dashboard/${storeId}/orders`}>Online order desk ↗</Link><Link className="small-button" to={`/seller-dashboard`}>Seller workspace ↗</Link></div></div>
  <div style={{display:'flex',gap:8,overflowX:'auto',padding:'8px 0 16px'}}>{tabs.map(([id,label])=><button key={id} type="button" className={section===id?'pill-button':'small-button'} onClick={()=>setSection(id)}>{label}</button>)}</div>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap',marginBottom:16}}><span className="eyebrow">{section==='overview'?'BUSINESS SNAPSHOT':section.toUpperCase()}</span><div style={{display:'flex',gap:8,alignItems:'center'}}><select aria-label="Reporting period" style={inputStyle} value={range} onChange={e=>setRange(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option></select><button className="small-button" onClick={()=>void reload()} disabled={loading||busy}>Refresh</button></div></div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  {loading?<p>Loading business data…</p>:<>
  {section==='overview'&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(205px,1fr))',gap:12,marginBottom:20}}><div style={cardStyle}><small>Low-stock products</small><h2>{lowItems.length}</h2></div><div style={cardStyle}><small>Online orders</small><h2>{orders.length}</h2></div><div style={cardStyle}><small>POS sales</small><h2>{sales.length}</h2></div><div style={cardStyle}><small>Customers saved</small><h2>{customers.length}</h2></div></div>
   <h2>Revenue & net profit</h2><p>Verified online sales + paid POS sales, less recorded product costs, operating expenses and platform fees.</p>
   {summary.length===0?<div style={cardStyle}><p>No sales or expenses recorded for this period yet.</p></div>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:12}}>{summary.map(x=><div key={x.currency} style={cardStyle}><h3>{x.currency} performance</h3><p>Revenue <strong>{money(x.revenue,x.currency)}</strong></p><p>Cost of goods <strong>{money(x.cost_of_goods,x.currency)}</strong></p><p>Gross profit <strong>{money(x.gross_profit,x.currency)}</strong></p><p>Operating expenses <strong>{money(x.expenses,x.currency)}</strong></p><p>Platform fees <strong>{money(x.platform_fees,x.currency)}</strong></p><hr/><p>Net profit <strong>{x.profit_complete?money(x.net_profit,x.currency):'Incomplete cost data'}</strong></p>{!x.profit_complete&&<small>Cost prices are missing for products generating {money(x.unknown_cost_revenue,x.currency)} in online sales. Add purchase costs in Inventory to complete profit calculations. Historical orders keep their captured cost snapshot.</small>}</div>)}</div>}
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:12,marginTop:20}}><div style={cardStyle}><h3>Stock alerts</h3>{lowItems.length?lowItems.slice(0,6).map(i=><p key={i.id}>{productMap.get(i.product_id)?.published_data.title||'Product'} · <strong>{i.quantity_on_hand} left</strong></p>):<p>All recorded stock levels are above their alert threshold.</p>}<button className="small-button" onClick={()=>setSection('inventory')}>Manage inventory</button></div><div style={cardStyle}><h3>Recent online orders</h3>{orders.slice(0,5).map(o=><p key={o.id}><strong>{o.order_number}</strong> · {o.status.replaceAll('_',' ')} · {money(o.total,o.currency)}</p>)}<Link className="small-button" to={`/seller-dashboard/${storeId}/orders`}>Open order desk ↗</Link></div></div>
  </>}
  {section==='inventory'&&role!=='analyst'&&<><div style={cardStyle}><h2>Stock adjustment</h2><p>Record opening stock, purchases, stock-in and manual corrections. Every adjustment creates an audit movement.</p><form onSubmit={submitStock} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}><label>Product<select required style={inputStyle} value={stockProduct} onChange={e=>{setStockProduct(e.target.value);const x=inventoryByProduct.get(e.target.value);setUnitCost(String(x?.unit_cost??''));setLowStock(String(x?.low_stock_threshold??5));setStockSku(x?.sku||'');setStockBarcode(x?.barcode||'');}}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.published_data.title}</option>)}</select></label><label>Quantity change (+/-)<input required type="number" step="1" style={inputStyle} value={stockDelta} onChange={e=>setStockDelta(e.target.value)}/></label><label>Purchase cost per unit<input required type="number" min="0" step="0.01" style={inputStyle} value={unitCost} onChange={e=>setUnitCost(e.target.value)}/></label><label>Low-stock alert at<input required type="number" min="0" step="1" style={inputStyle} value={lowStock} onChange={e=>setLowStock(e.target.value)}/></label><label>SKU (optional)<input style={inputStyle} value={stockSku} onChange={e=>setStockSku(e.target.value)} placeholder="Product code"/></label><label>Barcode (optional)<input style={inputStyle} value={stockBarcode} onChange={e=>setStockBarcode(e.target.value)} placeholder="Scan or enter barcode"/><button type="button" className="small-button" onClick={()=>setStockBarcode('MZ'+Date.now().toString())}>Generate barcode ID</button></label><label>Reason<input style={inputStyle} value={stockReason} onChange={e=>setStockReason(e.target.value)} placeholder="New purchase / correction"/></label><button className="pill-button" disabled={busy}>Save stock movement</button></form></div><div style={{...cardStyle,marginTop:14}}><h2>Inventory</h2>{inventory.length===0?<p>No stock records yet. Add stock above to start tracking inventory.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}><thead><tr><th align="left">Product</th><th align="right">On hand</th><th align="left">SKU / Barcode</th><th align="right">Unit cost</th><th align="right">Stock value</th><th align="right">Alert at</th></tr></thead><tbody>{inventory.map(i=><tr key={i.id}><td>{productMap.get(i.product_id)?.published_data.title||'Archived product'}</td><td align="right">{i.quantity_on_hand}</td><td>{i.sku||'—'}<br/><small>{i.barcode||'No barcode'}</small></td><td align="right">{money(i.unit_cost,productMap.get(i.product_id)?.published_data.currency||'PKR')}</td><td align="right">{money(i.quantity_on_hand*i.unit_cost,productMap.get(i.product_id)?.published_data.currency||'PKR')}</td><td align="right">{i.low_stock_threshold}</td></tr>)}</tbody></table></div>}<h3>Stock movement history</h3>{movements.slice(0,10).map(m=><p key={m.id}>{date(m.created_at)} · {productMap.get(m.product_id)?.published_data.title||'Product'} · {m.movement_type.replaceAll('_',' ')} · {m.quantity_delta>0?'+':''}{m.quantity_delta} · {m.reason||'—'}</p>)}</div></>}
  {section==='pos'&&role!=='analyst'&&<div style={cardStyle}><h2>Quick POS sale</h2><p>Record an in-person sale. Stock is checked and reduced atomically; purchase cost is saved for profit reporting.</p><form onSubmit={submitSale} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}><label>Find product / scan barcode<input style={inputStyle} value={posSearch} onChange={e=>{setPosSearch(e.target.value);const match=inventory.find(i=>i.barcode===e.target.value.trim()||i.sku===e.target.value.trim());if(match)setPosProduct(match.product_id);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const match=inventory.find(i=>i.barcode===posSearch.trim()||i.sku===posSearch.trim());if(match)setPosProduct(match.product_id);}}} placeholder="Barcode scanner or product name"/></label><label>Product<select required style={inputStyle} value={posProduct} onChange={e=>setPosProduct(e.target.value)}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.published_data.title} · {money(Number(p.published_data.price),p.published_data.currency||'PKR')}</option>)}</select></label><label>Quantity<input required type="number" min="1" max="1000" step="1" style={inputStyle} value={posQty} onChange={e=>setPosQty(e.target.value)}/></label><label>Discount<input type="number" min="0" step="0.01" style={inputStyle} value={posDiscount} onChange={e=>setPosDiscount(e.target.value)}/></label><label>Payment method<select style={inputStyle} value={posPayment} onChange={e=>setPosPayment(e.target.value)}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="wallet">Wallet</option><option value="card">Card</option><option value="other">Other</option></select></label><label>Customer name (optional)<input style={inputStyle} value={customerName} onChange={e=>setCustomerName(e.target.value)}/></label><label>Customer phone<input style={inputStyle} value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)}/></label><label>Customer email<input type="email" style={inputStyle} value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)}/></label><label>Note<input style={inputStyle} value={posNote} onChange={e=>setPosNote(e.target.value)}/></label><div style={{gridColumn:'1/-1'}}><p>Estimated item total: <strong>{selectedProduct?money(Number(selectedProduct.published_data.price||0)*Number(posQty||0),selectedProduct.published_data.currency||'PKR'):'Select a product'}</strong></p><button className="pill-button" disabled={busy||!posProduct}>Complete POS sale</button></div></form><h3>Recent POS sales</h3>{sales.map(s=><p key={s.id}>{s.sale_number} · {date(s.created_at)} · {money(s.total,s.currency)} · {s.status}</p>)}</div>}
  {section==='expenses'&&role!=='analyst'&&<><div style={cardStyle}><h2>Record business expense</h2><form onSubmit={submitExpense} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}><label>Category<select style={inputStyle} value={expenseCategory} onChange={e=>setExpenseCategory(e.target.value)}>{['rent','utilities','salaries','marketing','packaging','shipping','supplies','software','maintenance','tax','other'].map(x=><option key={x}>{x}</option>)}</select></label><label>Description<input required minLength={2} maxLength={240} style={inputStyle} value={expenseDescription} onChange={e=>setExpenseDescription(e.target.value)}/></label><label>Amount<input required type="number" min="0.01" step="0.01" style={inputStyle} value={expenseAmount} onChange={e=>setExpenseAmount(e.target.value)}/></label><label>Currency<select style={inputStyle} value={expenseCurrency} onChange={e=>setExpenseCurrency(e.target.value as 'PKR'|'USD')}><option>PKR</option><option>USD</option></select></label><label>Expense date<input required type="date" style={inputStyle} value={expenseDate} onChange={e=>setExpenseDate(e.target.value)}/></label><button className="pill-button" disabled={busy}>Save expense</button></form></div><div style={{...cardStyle,marginTop:14}}><h2>Recent expenses</h2>{expenses.map(x=><p key={x.id}>{date(x.expense_date)} · {x.category} · {x.description} · <strong>{money(x.amount,x.currency)}</strong></p>)}</div></>}
  {section==='customers'&&<div style={cardStyle}><h2>Customer book</h2><p>Customers are saved when a POS sale is recorded with their details.</p>{customers.length?customers.map(c=><p key={c.id}><strong>{c.full_name}</strong> · {c.phone||'No phone'} · {c.email||'No email'}</p>):<p>No customers saved yet.</p>}</div>}
  {section==='orders'&&<div style={cardStyle}><h2>Online order tracking</h2><p>Manage payment, processing and shipping updates from the dedicated order desk.</p><Link className="pill-button" to={`/seller-dashboard/${storeId}/orders`}>Open complete order desk ↗</Link>{orders.map(o=><div key={o.id} style={{padding:'12px 0',borderBottom:'1px solid var(--border-color,#eee)'}}><strong>{o.order_number}</strong> · {o.buyer_email}<p>{o.status.replaceAll('_',' ')} · {o.payment_status.replaceAll('_',' ')} · {money(o.total,o.currency)}</p>{o.tracking_reference&&<p>Tracking: {o.tracking_reference} {o.tracking_url&&<a href={o.tracking_url} target="_blank" rel="noreferrer">Track parcel ↗</a>}</p>}{orderEvents.filter(ev=>ev.order_id===o.id).map(ev=><small key={ev.id} style={{display:'block'}}>{date(ev.created_at)} · {ev.old_status?ev.old_status.replaceAll('_',' ')+' → ':''}{ev.new_status.replaceAll('_',' ')} · payment {ev.new_payment_status.replaceAll('_',' ')}</small>)}</div>)}</div>}
  {section==='reports'&&<div style={cardStyle}><h2>Profit & loss report</h2><p>Net profit = revenue − cost of goods − recorded operating expenses − platform fees.</p>{summary.map(x=><div key={x.currency} style={{padding:'14px 0',borderBottom:'1px solid var(--border-color,#eee)'}}><h3>{x.currency}</h3><p>Revenue: {money(x.revenue,x.currency)}</p><p>COGS: {money(x.cost_of_goods,x.currency)}</p><p>Gross profit: {money(x.gross_profit,x.currency)}</p><p>Expenses: {money(x.expenses,x.currency)}</p><p>Platform fees: {money(x.platform_fees,x.currency)}</p><strong>Net profit: {x.profit_complete?money(x.net_profit,x.currency):'Not final — product costs missing'}</strong>{!x.profit_complete&&<p>Uncosted online revenue: {money(x.unknown_cost_revenue,x.currency)}. Enter purchase costs in Inventory for accurate profit.</p>}</div>)}</div>}
  </>}
  <p style={{marginTop:20}}><small>Profit is calculated from recorded costs and expenses, not estimated from selling price. Taxes are not included in net profit. Historical online orders without captured cost data are marked incomplete.</small></p>
 </main>;
}

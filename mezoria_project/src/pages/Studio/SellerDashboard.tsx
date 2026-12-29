import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { SELLER_SUBSCRIPTION_OFFER } from '../../config/monetization';
import { SellerPayoutRequest } from './SellerPayoutRequest';

type StoreStatus = 'draft' | 'in_review' | 'published' | 'suspended' | 'archived';
type StoreRow = { id: string; name: string; slug: string; status: StoreStatus; created_at: string };
type MembershipRow = { store_id: string; role: string; is_active: boolean };
type SellerBalance = { currency: string; earned: number; reserved: number; paid: number; available: number };
type StoreProfit = { currency: 'PKR'|'USD'; revenue: number; cost_of_goods: number; gross_profit: number; expenses: number; platform_fees: number; net_profit: number; unknown_cost_revenue: number; profit_complete: boolean };
type StoreMetrics = { orders: number; verifiedOrders: number; pendingPayments: number; canViewFinance: boolean; profitAvailable: boolean; profit: StoreProfit[] };

const statusLabel: Record<StoreStatus,string> = {
  draft: 'Draft', in_review: 'In review', published: 'Published',
  suspended: 'Suspended', archived: 'Archived',
};
const slugify = (value: string) => value.toLowerCase().normalize('NFKD')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48);

export function SellerDashboard() {
  const [stores,setStores] = useState<StoreRow[]>([]);
  const [roles,setRoles] = useState<Record<string,string>>({});
  const [balances,setBalances] = useState<Record<string,SellerBalance[]>>({});
  const [metrics,setMetrics] = useState<Record<string,StoreMetrics>>({});
  const [name,setName] = useState('');
  const [slug,setSlug] = useState('');
  const [editing,setEditing] = useState<string|null>(null);
  const [editName,setEditName] = useState('');
  const [editSlug,setEditSlug] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [notice,setNotice] = useState('');
  const [storeSearch,setStoreSearch] = useState('');
  const [statusFilter,setStatusFilter] = useState('all');
  const [storeSort,setStoreSort] = useState('newest');
  const storeCounts = useMemo(()=>({total:stores.length,draft:stores.filter(store=>store.status==='draft').length,review:stores.filter(store=>store.status==='in_review').length,published:stores.filter(store=>store.status==='published').length,attention:stores.filter(store=>store.status==='suspended'||store.status==='archived').length}),[stores]);
  const visibleStores = useMemo(() => {
    const term = storeSearch.trim().toLowerCase();
    return [...stores].filter(store => (statusFilter==='all'||store.status===statusFilter) && (!term||store.name.toLowerCase().includes(term)||store.slug.toLowerCase().includes(term)))
      .sort((a,b)=>storeSort==='name'?a.name.localeCompare(b.name):storeSort==='oldest'?new Date(a.created_at).getTime()-new Date(b.created_at).getTime():new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
  },[stores,storeSearch,statusFilter,storeSort]);
  const financeMetrics=Object.values(metrics).filter(item=>item.canViewFinance);
  const financeReportsAvailable=financeMetrics.length>0&&financeMetrics.every(item=>item.profitAvailable);


  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) { setNotice('Seller workspace is unavailable because Supabase is not configured.'); setLoading(false); return; }
    setLoading(true);
    try {
      const { data: membershipRows, error: membershipError } = await client
        .from('seller_store_memberships').select('store_id,role,is_active').eq('is_active',true);
      if (membershipError) throw membershipError;
      const memberships = (membershipRows || []) as MembershipRow[];
      const ids = memberships.map(row => row.store_id);
      setRoles(Object.fromEntries(memberships.map(row => [row.store_id,row.role])));
      const financeRows = await Promise.all(memberships.filter(row => ['owner','manager'].includes(row.role)).map(async row => {
        const { data, error } = await client.rpc('get_seller_store_financial_summary',{p_store_id:row.store_id});
        if (error) return [row.store_id, []] as const;
        return [row.store_id, (data?.balances || []) as SellerBalance[]] as const;
      }));
      setBalances(Object.fromEntries(financeRows));
      const metricRows = await Promise.all(memberships.map(async row => {
        if (!['owner','manager'].includes(row.role)) return [row.store_id,{orders:0,verifiedOrders:0,pendingPayments:0,canViewFinance:false,profitAvailable:false,profit:[]}] as const;
        const from = new Date(); from.setDate(from.getDate()-29); from.setHours(0,0,0,0);
        const to = new Date(); to.setDate(to.getDate()+1); to.setHours(0,0,0,0);
        const [allOrders,verifiedOrders,pendingPayments,report] = await Promise.all([
          client.from('seller_store_orders').select('id',{count:'exact',head:true}).eq('store_id',row.store_id),
          client.from('seller_store_orders').select('id',{count:'exact',head:true}).eq('store_id',row.store_id).eq('payment_status','verified').not('status','in','(cancelled,refunded)'),
          client.from('seller_store_orders').select('id',{count:'exact',head:true}).eq('store_id',row.store_id).eq('payment_status','pending'),
          client.rpc('get_seller_business_summary',{p_store_id:row.store_id,p_from:from.toISOString(),p_to:to.toISOString()})
        ]);
        return [row.store_id,{
          orders:allOrders.error?0:(allOrders.count||0),
          verifiedOrders:verifiedOrders.error?0:(verifiedOrders.count||0),
          pendingPayments:pendingPayments.error?0:(pendingPayments.count||0),
          canViewFinance:true,
          profitAvailable:!report.error,
          profit:report.error?[]:(report.data?.currencies||[]) as StoreProfit[]
        }] as const;
      }));
      setMetrics(Object.fromEntries(metricRows));
      if (!ids.length) { setStores([]); return; }
      const { data, error } = await client.from('seller_stores')
        .select('id,name,slug,status,created_at').in('id',ids).order('created_at',{ascending:false});
      if (error) throw error;
      setStores((data || []) as StoreRow[]);
    } catch (error) {
      setNotice('Could not load your seller stores. Please refresh and try again.');
    } finally { setLoading(false); }
  },[]);

  useEffect(() => { void refresh(); },[refresh]);

  async function createStore(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice('');
    try {
      const { data,error } = await supabase.rpc('create_seller_store',{p_name:name.trim(),p_slug:slugify(slug || name)});
      if (error) throw error;
      if (data?.success === false) throw new Error(data.error || 'Store could not be created.');
      setName(''); setSlug('');
      setNotice('Your draft store has been created.');
      await refresh();
    } catch { setNotice('Store creation failed. Please check the details and try again.'); }
    finally { setBusy(false); }
  }

  async function submitForReview(storeId: string) {
    if (!supabase) return;
    setBusy(true); setNotice('');
    try {
      const { data,error } = await supabase.rpc('submit_seller_store_for_review',{p_store_id:storeId});
      if (error) throw error;
      if (data?.success === false) throw new Error(data.error || 'Submission failed.');
      setNotice('Store submitted. The MÉZORIA team can now review it.');
      await refresh();
    } catch { setNotice('Could not submit your store for review. Please try again.'); }
    finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent, storeId: string) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice('');
    try {
      const { data,error } = await supabase.rpc('update_seller_store_profile',{
        p_store_id:storeId,p_name:editName.trim(),p_slug:slugify(editSlug),
      });
      if (error) throw error;
      if (data?.success === false) throw new Error(data.error || 'Store settings were not saved.');
      setEditing(null); setNotice('Store profile updated.'); await refresh();
    } catch { setNotice('Could not update your store profile. Please try again.'); }
    finally { setBusy(false); }
  }

  return <main className="content-section" style={{maxWidth:1120,margin:'0 auto'}}>
    <div className="page-intro" style={{textAlign:'left'}}>
      <span className="eyebrow">MÉZORIA SELLER SPACE</span>
      <h1>Your store workspace.</h1>
      <p>Create a storefront, manage its identity and send it for review before it goes public.</p>
    </div>
    <section aria-label="Seller setup guide" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:10,margin:'0 0 18px'}}>
      <article style={{padding:'13px 15px',borderRadius:13,background:'#f7edf0',border:'1px solid #ead2d9'}}><span style={{fontSize:11,fontWeight:800,color:'#8b425b'}}>STEP 01</span><strong style={{display:'block',marginTop:5,color:'#4B1024'}}>Create your store</strong><small>Choose a name and a clean store URL.</small></article>
      <article style={{padding:'13px 15px',borderRadius:13,background:'#fff5e6',border:'1px solid #ecd9b8'}}><span style={{fontSize:11,fontWeight:800,color:'#8a5b20'}}>STEP 02</span><strong style={{display:'block',marginTop:5,color:'#704819'}}>Set up your shop</strong><small>Add products, design and delivery details.</small></article>
      <article style={{padding:'13px 15px',borderRadius:13,background:'#eaf3ff',border:'1px solid #cbdcf1'}}><span style={{fontSize:11,fontWeight:800,color:'#315f91'}}>STEP 03</span><strong style={{display:'block',marginTop:5,color:'#244A7B'}}>Send for review</strong><small>Submit your draft before customers can see it.</small></article>
    </section>
    <section aria-label="Seller subscription pricing" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))',gap:14,alignItems:'stretch',padding:18,marginBottom:20,border:'1px solid rgba(75,16,36,.16)',borderRadius:18,background:'#fffaf4'}}>
      <div>
        <span className="eyebrow">SIMPLE SELLER PRICING</span>
        <h2 style={{margin:'7px 0 10px',color:'#4B1024'}}>Start free. Grow at your pace.</h2>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
          <strong style={{fontSize:22,color:'#4B1024'}}>{SELLER_SUBSCRIPTION_OFFER.trialDays} days free</strong>
          <span aria-hidden="true">→</span>
          <strong style={{fontSize:22,color:'#4B1024'}}>${(SELLER_SUBSCRIPTION_OFFER.introductoryTotalMinorUnits / 100).toFixed(0)} total / {SELLER_SUBSCRIPTION_OFFER.introductoryDurationMonths} months</strong>
          <span aria-hidden="true">→</span>
          <strong style={{fontSize:22,color:'#4B1024'}}>${(SELLER_SUBSCRIPTION_OFFER.standardMonthlyMinorUnits / 100).toFixed(0)} / month</strong>
        </div>
        <p style={{margin:'9px 0 0',fontSize:13,color:'#786970',lineHeight:1.6}}>The 4-day trial is planned to begin when your first store is approved and activated. The $3 is one total introductory charge covering the following two months; the standard rate after that is $28 per month.</p>
      </div>
      <aside style={{borderRadius:13,padding:14,background:'#f4e9e5',alignSelf:'stretch'}}>
        <strong style={{color:'#4B1024'}}>Billing preview only</strong>
        <p style={{fontSize:12,lineHeight:1.6,color:'#66565c',margin:'6px 0 0'}}>Subscription checkout and automatic charges are not enabled yet. No payment is collected from this screen. The final terms will be shown before activation.</p>
      </aside>
    </section>
    <div className="seller-overview-grid" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(155px,1fr))',gap:12,marginBottom:18}}>
      <article className="admin-stat-card seller-kpi seller-kpi--burgundy" style={{background:'#4B1024',color:'#F5EBDD',border:'1px solid #4B1024'}}><span>Your stores</span><strong>{storeCounts.total}</strong><small>All store workspaces</small></article>
      <article className="admin-stat-card seller-kpi seller-kpi--green" style={{background:'linear-gradient(145deg,#e4f5eb,#f7fcf8)',color:'#17583B',border:'1px solid #b9e4cb'}}><span>Published stores</span><strong>{storeCounts.published}</strong><small>Visible to customers</small></article>
      <article className="admin-stat-card seller-kpi seller-kpi--blue" style={{background:'linear-gradient(145deg,#e6efff,#f8fbff)',color:'#244A7B',border:'1px solid #c1d4f2'}}><span>Total orders</span><strong>{Object.values(metrics).reduce((sum,item)=>sum+item.orders,0)}</strong><small>Across owner/manager stores</small></article>
      <article className="admin-stat-card seller-kpi" style={{background:'linear-gradient(145deg,#fff0e4,#fffaf6)',color:'#8a4d24',border:'1px solid #edcdb6'}}><span>Pending payments</span><strong>{Object.values(metrics).reduce((sum,item)=>sum+item.pendingPayments,0)}</strong><small>Awaiting verification</small></article>
      {(['PKR','USD'] as const).map(currency=>{
        const rows=Object.values(metrics).flatMap(item=>item.profit).filter(item=>item.currency===currency);
        const revenue=rows.reduce((sum,item)=>sum+Number(item.revenue||0),0);
        return <article className="admin-stat-card seller-kpi" style={{background:'linear-gradient(145deg,#e8f3ff,#f8fbff)',color:'#244A7B',border:'1px solid #c1d4f2'}} key={'sales-'+currency}><span>Sales revenue · {currency}</span><strong>{rows.length&&financeReportsAvailable?new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(revenue):'—'}</strong><small>{financeReportsAvailable?'Last 30 days · verified sales':'Finance summary unavailable'}</small></article>;
      })}
      {(['PKR','USD'] as const).map(currency=>{
        const rows=Object.values(metrics).flatMap(item=>item.profit).filter(item=>item.currency===currency);
        const complete=rows.length>0&&financeReportsAvailable&&rows.every(item=>item.profit_complete);
        const total=rows.reduce((sum,item)=>sum+Number(item.net_profit||0),0);
        return <article className="admin-stat-card seller-kpi seller-kpi--gold" style={{background:'linear-gradient(145deg,#fff0d8,#fffaf1)',color:'#704819',border:'1px solid #ead0a7'}} key={currency}><span>Net profit · {currency}</span><strong>{!rows.length||!complete?'—':new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(total)}</strong><small>{!rows.length?'No finance summary':!financeReportsAvailable?'Finance summary unavailable':complete?'Last 30 days · verified records':'Cost data incomplete'}</small></article>;
      })}
    </div>
    <details className="glass-panel info-panel seller-create-store" style={{marginBottom:24}}>
      <summary style={{cursor:'pointer',fontWeight:700,fontSize:18}}>＋ Create a new store <small style={{display:'block',fontWeight:400,marginTop:5}}>Start with a private draft. You can submit it for review when ready.</small></summary>
      <form className="form-panel" onSubmit={createStore} style={{marginTop:18}}>
        <label>Store name<input required minLength={2} maxLength={80} value={name} onChange={event=>{setName(event.target.value);if(!slug)setSlug(slugify(event.target.value));}} placeholder="Your brand name"/></label>
        <label>Store URL slug<input required minLength={3} maxLength={48} pattern="[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?" value={slug} onChange={event=>setSlug(slugify(event.target.value))} placeholder="your-brand"/></label>
        <small>Use lowercase letters, numbers and hyphens. Your store starts as a private draft.</small>
        <button className="pill-button" disabled={busy}>{busy?'Please wait…':'Create draft store'}</button>
      </form>
    </details>
    <div className="admin-stats-grid seller-status-strip" style={{marginBottom:20}}>
      <article className="admin-stat-card"><span>Drafts</span><strong>{storeCounts.draft}</strong></article>
      <article className="admin-stat-card"><span>In review</span><strong>{storeCounts.review}</strong></article>
      <article className="admin-stat-card"><span>Needs attention</span><strong>{storeCounts.attention}</strong></article>
    </div>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
      <div><h2>Your stores</h2><small>{visibleStores.length} of {stores.length} stores shown</small></div><button className="small-button" type="button" onClick={()=>void refresh()} disabled={loading||busy}>Refresh</button>
    </div>
    {notice&&<div className="notice" role="status" aria-live="polite">{notice}</div>}
    {loading?<p>Loading your stores…</p>:stores.length===0?<div className="glass-panel info-panel"><p>You do not have a seller store yet. Create your first draft above to get started.</p></div>:<div style={{display:'grid',gap:12,marginBottom:16}}>
      <label style={{display:'grid',gap:5}}>Search stores<input type="search" value={storeSearch} onChange={event=>setStoreSearch(event.target.value)} placeholder="Search store name or URL slug"/></label>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>
        <label style={{display:'grid',gap:5}}>Status<select value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}><option value="all">All statuses</option>{Object.entries(statusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label style={{display:'grid',gap:5}}>Sort stores<select value={storeSort} onChange={event=>setStoreSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></label>
      </div>
    <div style={{display:'grid',gap:16}}>
      {visibleStores.map(store=><article className="glass-panel info-panel" key={store.id}>
        <div style={{display:'flex',justifyContent:'space-between',gap:16,flexWrap:'wrap',alignItems:'flex-start'}}>
          <div><span className="eyebrow">{statusLabel[store.status]}</span><h3>{store.name}</h3><p>mezoria.store/{store.slug}</p><small>Access: {roles[store.id] || 'member'}</small>
            {metrics[store.id]&&['owner','manager'].includes(roles[store.id])&&<div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:12}}>
              <span style={{padding:'7px 10px',borderRadius:9,background:'#e6efff',color:'#244A7B',fontSize:12,fontWeight:700}}>{metrics[store.id].orders} orders</span>
              <span style={{padding:'7px 10px',borderRadius:9,background:'#e4f5eb',color:'#17583B',fontSize:12,fontWeight:700}}>{metrics[store.id].verifiedOrders} paid / verified</span>
              <span style={{padding:'7px 10px',borderRadius:9,background:'#fff0e4',color:'#8a4d24',fontSize:12,fontWeight:700}}>{metrics[store.id].pendingPayments} pending payments</span>
              {metrics[store.id].profit.map(item=><span key={item.currency} style={{padding:'7px 10px',borderRadius:9,background:'#fff0d8',color:'#704819',fontSize:12,fontWeight:700}}>{item.currency} net profit: {item.profit_complete?new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(item.net_profit):'Cost data incomplete'}</span>)}
            </div>}{(balances[store.id] || []).length>0&&<><div style={{display:'flex',gap:14,flexWrap:'wrap',marginTop:12}}>{(balances[store.id] || []).map(balance=><div key={balance.currency}><small>{balance.currency} available</small><strong style={{display:'block'}}>{new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(balance.available)}</strong><small>Earned {balance.earned.toFixed(2)} · Reserved {balance.reserved.toFixed(2)} · Paid {balance.paid.toFixed(2)}</small></div>)}</div>{roles[store.id]==='owner'&&store.status==='published'&&<SellerPayoutRequest storeId={store.id} balances={balances[store.id]} onSubmitted={()=>void refresh()}/>}</>}</div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            {store.status==='draft'&&roles[store.id]==='owner'&&<button className="pill-button" disabled={busy} onClick={()=>void submitForReview(store.id)}>Submit for review</button>}
            {roles[store.id]==='owner'&&store.status!=='suspended'&&store.status!=='archived'&&<button className="small-button" disabled={busy} onClick={()=>{setEditing(editing===store.id?null:store.id);setEditName(store.name);setEditSlug(store.slug);}}>Edit profile</button>}
          </div>
        </div>
        {store.status==='in_review'&&<p>Your store is awaiting review. You will be able to publish after approval.</p>}
        {store.status==='published'&&<p>Your store is live. Keep products, orders and customer activity up to date.</p>}
        <details className="seller-store-actions" style={{marginTop:16,padding:"13px 15px",borderRadius:13,background:"#f7f0e8",border:"1px solid #e5d8ca"}}>
          <summary style={{cursor:"pointer",fontWeight:700,color:"#4B1024"}}>Manage this store <small style={{display:"block",fontWeight:400,color:"#665b5e",marginTop:3}}>Open the tools you need</small></summary>
          <div className="seller-action-grid" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:10,marginTop:14}}>
            <section style={{padding:12,borderRadius:12,background:'#fff',border:'1px solid #eadde0'}}>
              <strong style={{display:'block',color:'#4B1024',marginBottom:8}}>Storefront & products</strong>
              <div style={{display:'grid',gap:8}}>
                {store.status==='published'&&<Link to={`/s/${store.slug}`} target="_blank" rel="noreferrer">↗ View public store</Link>}
                {roles[store.id]&&['owner','manager','designer'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/editor`}>Store design</Link>}
                {roles[store.id]&&['owner','manager','catalog_editor'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/products`}>Products & inventory</Link>}
                {roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/coupons`}>Coupons & discounts</Link>}
              </div>
            </section>
            <section style={{padding:12,borderRadius:12,background:'#fff',border:'1px solid #d8e5f2'}}>
              <strong style={{display:'block',color:'#244A7B',marginBottom:8}}>Orders & customers</strong>
              <div style={{display:'grid',gap:8}}>
                {roles[store.id]&&['owner','manager','support_readonly'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/orders`}>Orders & fulfilment</Link>}
                {roles[store.id]&&['owner','manager','support_readonly'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/notifications`}>Order notifications</Link>}
                {roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/customers`}>Customer CRM</Link>}
              </div>
            </section>
            <section style={{padding:12,borderRadius:12,background:'#fff',border:'1px solid #e9dfc9'}}>
              <strong style={{display:'block',color:'#704819',marginBottom:8}}>Business & settings</strong>
              <div style={{display:'grid',gap:8}}>
                {roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/purchasing`}>Suppliers & purchasing</Link>}
                {roles[store.id]==='owner'&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/payments`}>Payment settings</Link>}
                {roles[store.id]==='owner'&&store.status==='published'&&<Link to={`/seller-dashboard/${store.id}/domains`}>Custom domain & DNS</Link>}
                {roles[store.id]==='owner'&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/shipping`}>Shipping & delivery</Link>}
                {roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/business`}>Business & profit</Link>}
                {roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<Link to={`/seller-dashboard/${store.id}/work-orders`}>Custom work orders</Link>}
                {roles[store.id]&&['owner','manager','analyst'].includes(roles[store.id])&&store.status==='published'&&<Link to={`/seller-dashboard/${store.id}/analytics`}>Analytics</Link>}
              </div>
            </section>
          </div>
        </details>
        {store.status==='suspended'&&<p>This store is currently suspended. Contact MÉZORIA support for assistance.</p>}
        {editing===store.id&&<form className="form-panel" onSubmit={event=>void saveProfile(event,store.id)}>
          <label>Store name<input required minLength={2} maxLength={80} value={editName} onChange={event=>setEditName(event.target.value)}/></label>
          <label>Store URL slug<input required minLength={3} maxLength={48} value={editSlug} onChange={event=>setEditSlug(slugify(event.target.value))}/></label>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="pill-button" disabled={busy}>Save changes</button><button type="button" className="small-button" onClick={()=>setEditing(null)}>Cancel</button></div>
        </form>}
      </article>)}
      {visibleStores.length===0&&<div className="glass-panel info-panel"><p>No stores match these filters. Try another search or status.</p><button type="button" className="small-button" onClick={()=>{setStoreSearch('');setStatusFilter('all');}}>Clear filters</button></div>}
    </div></div>}
    <p style={{marginTop:24}}><Link to="/website-builder">Explore the MÉZORIA website builder ↗</Link></p>
  </main>;
}

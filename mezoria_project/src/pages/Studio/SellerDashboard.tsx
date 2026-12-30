import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { SellerPayoutRequest } from './SellerPayoutRequest';

type StoreStatus = 'draft' | 'in_review' | 'published' | 'suspended' | 'archived';
type StoreRow = { id: string; name: string; slug: string; status: StoreStatus; created_at: string; billing_locked: boolean };
type MembershipRow = { store_id: string; role: string; is_active: boolean; billing_paused: boolean };
type SellerBalance = { currency: string; earned: number; reserved: number; paid: number; available: number };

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


  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) { setNotice('Seller workspace is unavailable because Supabase is not configured.'); setLoading(false); return; }
    setLoading(true);
    try {
      const { data: membershipRows, error: membershipError } = await client
        .from('seller_store_memberships').select('store_id,role,is_active,billing_paused').or('is_active.eq.true,billing_paused.eq.true');
      if (membershipError) throw membershipError;
      const memberships = (membershipRows || []) as MembershipRow[];
      const ids = memberships.map(row => row.store_id);
      setRoles(Object.fromEntries(memberships.map(row => [row.store_id,row.role])));
      const financeRows = await Promise.all(memberships.filter(row => row.is_active && ['owner','manager'].includes(row.role)).map(async row => {
        const { data, error } = await client.rpc('get_seller_store_financial_summary',{p_store_id:row.store_id});
        if (error) return [row.store_id, []] as const;
        return [row.store_id, (data?.balances || []) as SellerBalance[]] as const;
      }));
      setBalances(Object.fromEntries(financeRows));
      if (!ids.length) { setStores([]); return; }
      const { data, error } = await client.from('seller_stores')
         .select('id,name,slug,status,created_at,billing_locked').in('id',ids).order('created_at',{ascending:false});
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
    <section className="glass-panel info-panel" style={{marginBottom:24}}>
      <h2>Create a store</h2>
      {stores.some(store=>store.billing_locked)?<p role="status">Resolve the overdue subscription from the billing page before creating another store.</p>:<form className="form-panel" onSubmit={createStore}>
        <label>Store name<input required minLength={2} maxLength={80} value={name} onChange={event=>{setName(event.target.value);if(!slug)setSlug(slugify(event.target.value));}} placeholder="Your brand name"/></label>
        <label>Store URL slug<input required minLength={3} maxLength={48} pattern="[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?" value={slug} onChange={event=>setSlug(slugify(event.target.value))} placeholder="your-brand"/></label>
        <small>Use lowercase letters, numbers and hyphens. Your store starts as a private draft.</small>
        <button className="pill-button" disabled={busy}>{busy?'Please wait…':'Create draft store'}</button>
      </form>}
    </section>
    <div className="admin-stats-grid" style={{marginBottom:20}}>
      <article className="admin-stat-card"><span>Total stores</span><strong>{storeCounts.total}</strong></article>
      <article className="admin-stat-card"><span>Drafts</span><strong>{storeCounts.draft}</strong></article>
      <article className="admin-stat-card"><span>In review</span><strong>{storeCounts.review}</strong></article>
      <article className="admin-stat-card"><span>Published</span><strong>{storeCounts.published}</strong></article>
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
          <div><span className="eyebrow">{statusLabel[store.status]}</span><h3>{store.name}</h3><p>mezoria.store/{store.slug}</p><small>Access: {roles[store.id] || 'member'}</small>{(balances[store.id] || []).length>0&&<><div style={{display:'flex',gap:14,flexWrap:'wrap',marginTop:12}}>{(balances[store.id] || []).map(balance=><div key={balance.currency}><small>{balance.currency} available</small><strong style={{display:'block'}}>{new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(balance.available)}</strong><small>Earned {balance.earned.toFixed(2)} · Reserved {balance.reserved.toFixed(2)} · Paid {balance.paid.toFixed(2)}</small></div>)}</div>{!store.billing_locked&&roles[store.id]==='owner'&&store.status==='published'&&<SellerPayoutRequest storeId={store.id} balances={balances[store.id]} onSubmitted={()=>void refresh()}/>}</>}</div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            {store.status==='draft'&&!store.billing_locked&&roles[store.id]==='owner'&&<button className="pill-button" disabled={busy} onClick={()=>void submitForReview(store.id)}>Submit for review</button>}
            {roles[store.id]==='owner'&&!store.billing_locked&&store.status!=='suspended'&&store.status!=='archived'&&<button className="small-button" disabled={busy} onClick={()=>{setEditing(editing===store.id?null:store.id);setEditName(store.name);setEditSlug(store.slug);}}>Edit profile</button>}
          </div>
        </div>
        {store.status==='in_review'&&<p>Your store is awaiting review. You will be able to publish after approval.</p>}
        {store.status==='published'&&!store.billing_locked&&<p><Link className="small-button" to={`/s/${store.slug}`} target="_blank" rel="noreferrer">Open public storefront ↗</Link></p>}
        {store.status==='published'&&!store.billing_locked&&<p>Your store has been approved. Continue designing your storefront and prepare its published version.</p>}
         {store.billing_locked&&<p role="status">Subscription payment is due. Your storefront and management tools are paused; open Subscription & billing to submit payment proof. Access returns after MÉZORIA verifies payment.</p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager','designer'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/editor`}>Open storefront editor ↗</Link></p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager','catalog_editor'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/products`}>Manage products ↗</Link></p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/purchasing`}>Suppliers & purchasing ↗</Link></p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager','support_readonly'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/orders`}>View seller orders ↗</Link></p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager','support_readonly'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/notifications`}>Order notifications ↗</Link></p>}
        {!store.billing_locked&&roles[store.id] && ['owner','manager'].includes(roles[store.id]) && !['suspended','archived'].includes(store.status) && <p><Link className="small-button" to={`/seller-dashboard/${store.id}/customers`}>Customer CRM ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/coupons`}>Coupons & discounts ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]==='owner'&&!['suspended','archived'].includes(store.status)&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/payments`}>Payment instructions ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]==='owner'&&store.status==='published'&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/domains`}>Custom domain & DNS ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]==='owner'&&!['suspended','archived'].includes(store.status)&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/shipping`}>Shipping & delivery ↗</Link></p>}
        {roles[store.id]==='owner'&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/billing`}>Subscription & billing ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/business`}>Business Manager · Sales & Profit ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]&&['owner','manager'].includes(roles[store.id])&&!['suspended','archived'].includes(store.status)&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/work-orders`}>Custom work orders ↗</Link></p>}
        {!store.billing_locked&&roles[store.id]&&['owner','manager','analyst'].includes(roles[store.id])&&store.status==='published'&&<p><Link className="small-button" to={`/seller-dashboard/${store.id}/analytics`}>Store analytics ↗</Link></p>}
        {store.status==='suspended'&&<p>This store is currently suspended. Contact MÉZORIA support for assistance.</p>}
        {!store.billing_locked&&editing===store.id&&<form className="form-panel" onSubmit={event=>void saveProfile(event,store.id)}>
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

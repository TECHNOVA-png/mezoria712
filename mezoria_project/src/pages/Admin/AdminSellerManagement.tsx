import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type StoreStatus = 'draft' | 'in_review' | 'published' | 'suspended' | 'archived';
type StoreRow = {
  id: string; owner_user_id: string; name: string; slug: string; status: StoreStatus;
  review_note: string | null; reviewed_at: string | null; reviewed_by: string | null; created_at: string;
};
type EventRow = { id: string; store_id: string; actor_user_id: string | null; event_type: string; metadata: Record<string, unknown>; created_at: string };
const statuses: StoreStatus[] = ['draft', 'in_review', 'published', 'suspended', 'archived'];

export function AdminSellerManagement() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [filter, setFilter] = useState('in_review');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const [storeResult, eventResult] = await Promise.all([
        supabase.from('seller_stores')
          .select('id,owner_user_id,name,slug,status,review_note,reviewed_at,reviewed_by,created_at')
          .order('created_at', { ascending: false }).limit(500),
        supabase.from('seller_store_events')
          .select('id,store_id,actor_user_id,event_type,metadata,created_at')
          .order('created_at', { ascending: false }).limit(1000),
      ]);
      if (storeResult.error) throw storeResult.error;
      if (eventResult.error) throw eventResult.error;
      setStores((storeResult.data || []) as StoreRow[]);
      setEvents((eventResult.data || []) as EventRow[]);
    } catch (cause) {
      setError('The requested operation could not be completed. Please refresh and try again.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return stores.filter(store =>
      (filter === 'all' || store.status === filter) &&
      (!term || [store.name, store.slug, store.owner_user_id, store.id].some(value => value.toLowerCase().includes(term)))
    );
  }, [stores, filter, query]);

  const counts = useMemo(() => Object.fromEntries(statuses.map(status =>
    [status, stores.filter(store => store.status === status).length]
  )) as Record<StoreStatus, number>, [stores]);

  async function decide(store: StoreRow, decision: 'approve' | 'reject' | 'suspend') {
    if (!supabase || busyId) return;
    if (decision === 'suspend' && !window.confirm('Suspend this published seller store? Its storefront access will be restricted by the platform.')) return;
    setBusyId(store.id); setError(''); setNotice('');
    try {
      const { data, error: rpcError } = await supabase.rpc('review_seller_store', {
        p_store_id: store.id, p_decision: decision, p_note: note.trim() || null,
      });
      if (rpcError) throw rpcError;
      if (data?.success === false) throw new Error(data.error || 'The review decision was not saved.');
      setNotice(decision === 'approve' ? 'Store approved and marked published.' : decision === 'reject' ? 'Store returned to draft with your review note.' : 'Store suspended.');
      setNote('');
      await load();
    } catch (cause) {
      setError('The requested operation could not be completed. Please refresh and try again.');
    } finally { setBusyId(''); }
  }

  const eventsByStore = useMemo(() => {
    const grouped = new Map<string, EventRow[]>();
    events.forEach(event => grouped.set(event.store_id, [...(grouped.get(event.store_id) || []), event]));
    return grouped;
  }, [events]);

  return <section className="admin-module">
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
      <div><h2>Seller stores & review queue</h2><p>Review third-party storefront applications separately from MÉZORIA's own products and customer orders.</p></div>
      <button type="button" className="small-button" onClick={() => void load()} disabled={loading || !!busyId}>{loading ? 'Loading…' : 'Refresh seller records'}</button>
    </div>
    <div className="admin-stats-grid">
      <article className="admin-stat-card"><span>All stores loaded</span><strong>{stores.length}</strong></article>
      <article className="admin-stat-card"><span>Awaiting review</span><strong>{counts.in_review || 0}</strong></article>
      <article className="admin-stat-card"><span>Published</span><strong>{counts.published || 0}</strong></article>
      <article className="admin-stat-card"><span>Suspended</span><strong>{counts.suspended || 0}</strong></article>
    </div>
    <div className="admin-actions" style={{alignItems:'end',marginBottom:16}}>
      <label style={{flex:'2 1 240px'}}>Find a store
        <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Store name, slug, owner ID or store ID…"/>
      </label>
      <label style={{flex:'1 1 170px'}}>Store status
        <select value={filter} onChange={event=>setFilter(event.target.value)}>
          <option value="in_review">Awaiting review</option><option value="published">Published</option>
          <option value="draft">Draft / rejected</option><option value="suspended">Suspended</option>
          <option value="archived">Archived</option><option value="all">All statuses</option>
        </select>
      </label>
    </div>
    {error && <p className="notice" role="alert">{error}</p>}
    {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}
    {loading ? <p>Loading seller applications…</p> : visible.length ? visible.map(store => {
      const history = eventsByStore.get(store.id) || [];
      return <article className="order-card" key={store.id} style={{display:'block'}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <div style={{minWidth:0}}>
            <strong>{store.name}</strong><p>/{store.slug} · <span className="status-badge">{store.status.replaceAll('_',' ')}</span></p>
            <small>Store ID: {store.id}</small><br/><small>Owner ID: {store.owner_user_id}</small>
            <p><small>Submitted / created: {new Date(store.created_at).toLocaleString()}</small></p>
            {store.reviewed_at && <small>Last reviewed: {new Date(store.reviewed_at).toLocaleString()} · Reviewer ID: {store.reviewed_by || 'Unavailable'}</small>}
            {store.review_note && <p><small>Previous review note: {store.review_note}</small></p>}
          </div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'flex-start'}}>
            {store.status === 'in_review' && <>
              <button type="button" className="pill-button" disabled={!!busyId} onClick={()=>void decide(store,'approve')}>{busyId===store.id?'Saving…':'Approve store'}</button>
              <button type="button" className="small-button" disabled={!!busyId} onClick={()=>void decide(store,'reject')}>Reject to draft</button>
            </>}
            {store.status === 'published' && <button type="button" className="small-button" disabled={!!busyId} onClick={()=>void decide(store,'suspend')}>Suspend store</button>}
          </div>
        </div>
        {store.status === 'in_review' && <label style={{display:'block',marginTop:12}}>Review note (optional, max 500 characters)
          <textarea rows={2} maxLength={500} value={note} onChange={event=>setNote(event.target.value)} placeholder="Explain approval requirements or rejection reason…"/>
        </label>}
        <details style={{marginTop:12}}>
          <summary>Store activity ({history.length})</summary>
          {history.length ? history.slice(0,8).map(event=><p key={event.id} style={{fontSize:12,margin:'8px 0'}}>
            <strong>{event.event_type.replaceAll('_',' ')}</strong> · {new Date(event.created_at).toLocaleString()}
            {typeof event.metadata?.from_status === 'string' && <> · {event.metadata.from_status} → {String(event.metadata.to_status || '')}</>}
            {event.actor_user_id && <><br/><small>Actor: {event.actor_user_id}</small></>}
          </p>) : <small>No activity events recorded.</small>}
        </details>
      </article>;
    }) : <p>No seller stores match this filter.</p>}
    <small>Admin authorization is enforced again inside the review RPC. This screen does not write store tables directly. Store activity is limited to the latest 1,000 events and each store card shows up to 8 events.</small>
  </section>;
}

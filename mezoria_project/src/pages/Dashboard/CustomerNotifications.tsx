import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Notification = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  metadata: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};

export function CustomerNotifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const unread = items.filter((item) => !item.read_at).length;

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Notifications are temporarily unavailable.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError('Please sign in to view your notifications.');
        setItems([]);
        return;
      }
      const { data, error: queryError } = await supabase
        .from('user_notifications')
        .select('id,notification_type,title,body,metadata,read_at,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setError('');
      setItems((data || []) as Notification[]);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined;
    let disposed = false;
    const client = supabase;
    void (async () => {
      try {
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError || !user || disposed) return;
        channel = client.channel('customer-notifications-page-' + user.id)
          .on('postgres_changes', {
            event: '*', schema: 'public', table: 'user_notifications',
            filter: 'user_id=eq.' + user.id,
          }, () => void load())
          .subscribe();
      } catch {
        // The page remains usable through its manual refresh action.
      }
    })();
    return () => {
      disposed = true;
      if (channel) void client.removeChannel(channel);
    };
  }, [load]);

  async function markRead(id: string) {
    if (!supabase) return;
    setBusy(true);
    setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('Your session expired. Please sign in again.');
      const timestamp = new Date().toISOString();
      const { data, error: updateError } = await supabase
        .from('user_notifications')
        .update({ read_at: timestamp })
        .eq('id', id)
        .eq('user_id', user.id)
        .is('read_at', null)
        .select('id');
      if (updateError) throw updateError;
      if (data?.length) setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: timestamp } : item));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not mark notification as read.');
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    if (!supabase || unread === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('Your session expired. Please sign in again.');
      const timestamp = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('user_notifications')
        .update({ read_at: timestamp })
        .eq('user_id', user.id)
        .is('read_at', null);
      if (updateError) throw updateError;
      setItems((current) => current.map((item) => item.read_at ? item : { ...item, read_at: timestamp }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update notifications. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="customer-dashboard-content" style={{ maxWidth: 1040, margin: '0 auto', padding: 'clamp(16px,3vw,30px)', color: '#210910', background: '#F5EBDD', borderRadius: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <span className="eyebrow">YOUR MÉZORIA ACCOUNT</span>
          <h1 style={{ margin: '8px 0 5px' }}>Notifications</h1>
          <p style={{ margin: 0, opacity: .72 }}>Order, payment, learning and account updates in one place.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="small-button" onClick={() => void load()} disabled={loading}>Refresh</button>
          <button type="button" className="pill-button" disabled={busy || unread === 0} onClick={() => void markAllRead()}>{busy ? 'Updating…' : 'Mark all as read'}</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
        <div className="admin-stat-card" style={{ flex: '1 1 150px' }}><span>Total notifications</span><strong>{items.length}</strong></div>
        <div className="admin-stat-card" style={{ flex: '1 1 150px' }}><span>Unread</span><strong>{unread}</strong></div>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      {loading ? <p aria-live="polite">Loading your notifications…</p> : items.length === 0 ? (
        <section className="glass-panel info-panel"><h2>You’re all caught up.</h2><p>New updates from MÉZORIA will appear here.</p><Link className="pill-button" to="/dashboard">Back to dashboard</Link></section>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map((item) => (
            <article key={item.id} className="order-card" style={{ background: '#fff9f4', borderLeft: item.read_at ? '3px solid #d8c9c1' : '3px solid #4B1024', padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{item.title}</strong>
                    {!item.read_at && <span style={{ fontSize: 11, border: '1px solid #4B1024', borderRadius: 20, padding: '2px 8px' }}>NEW</span>}
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>{item.body}</p>
                  <small style={{ opacity: .7 }}>{new Date(item.created_at).toLocaleString()} · {item.notification_type.replace(/_/g, ' ')}</small>
                  {typeof item.metadata?.tracking_number === 'string' && <p><small>Tracking: {item.metadata.tracking_number}{typeof item.metadata.shipping_provider === 'string' ? ' · ' + item.metadata.shipping_provider : ''}</small></p>}
                </div>
                {!item.read_at && <button type="button" className="small-button" onClick={() => void markRead(item.id)} disabled={busy}>Mark read</button>}
              </div>
            </article>
          ))}
        </div>
      )}
      <p style={{ marginTop: 20 }}><Link to="/dashboard">← Back to your dashboard</Link></p>
    </main>
  );
}

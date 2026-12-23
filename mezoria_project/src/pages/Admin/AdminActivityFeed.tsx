import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { supabase } from '../../config/supabase';

type Item = {
  id: string;
  kind: 'order' | 'message' | 'affiliate';
  title: string;
  detail: string;
  created_at: string;
  href: string;
};

type AdminNotification = {
  id: string;
  notification_type: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
};

const dateLabel = (value: string) => new Date(value).toLocaleString();

export function AdminActivityFeed() {
  const [items, setItems] = useState<Item[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [busy, setBusy] = useState(true);
  const [marking, setMarking] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setBusy(false);
      setError('Supabase is not configured.');
      return;
    }

    setBusy(true);
    setError('');
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setBusy(false);
      setError(authError?.message || 'Your admin session has expired. Sign in again.');
      return;
    }

    const [orders, messages, affiliates, inbox] = await Promise.all([
      supabase.from('orders')
        .select('id,customer_name,customer_email,total,currency,status,created_at')
        .eq('status', 'pending').order('created_at', { ascending: false }).limit(8),
      supabase.from('contact_messages')
        .select('id,name,subject,status,created_at')
        .eq('status', 'new').order('created_at', { ascending: false }).limit(8),
      supabase.from('affiliates')
        .select('id,display_name,email,status,created_at')
        .eq('status', 'pending').order('created_at', { ascending: false }).limit(8),
      // Admin notification visibility is intentionally limited to the signed-in admin's own inbox.
      supabase.from('user_notifications')
        .select('id,notification_type,title,body,read_at,created_at')
        .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
    ]);

    const failures = [orders, messages, affiliates, inbox].filter(result => result.error);
    if (failures.length) {
      setError('Some operations data could not be loaded: ' + failures.map(result => result.error?.message).join(' · '));
    }

    const next: Item[] = [
      ...(orders.data || []).map(row => ({
        id: row.id,
        kind: 'order' as const,
        title: 'Payment review required',
        detail: (row.customer_name || row.customer_email || 'Customer') + ' · ' +
          new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(Number(row.total || 0)) + ' ' + (row.currency || 'PKR'),
        created_at: row.created_at,
        href: '#admin-orders',
      })),
      ...(messages.data || []).map(row => ({
        id: row.id,
        kind: 'message' as const,
        title: 'New enquiry',
        detail: (row.name || 'Visitor') + ' · ' + (row.subject || 'No subject'),
        created_at: row.created_at,
        href: '#admin-inbox',
      })),
      ...(affiliates.data || []).map(row => ({
        id: row.id,
        kind: 'affiliate' as const,
        title: 'Affiliate application pending',
        detail: row.display_name || row.email || 'Applicant',
        created_at: row.created_at,
        href: '#admin-affiliates',
      })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 12);

    setItems(next);
    setNotifications((inbox.data || []) as AdminNotification[]);
    setBusy(false);
  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const channel = supabase.channel('admin-operations-inbox')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contact_messages' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'affiliates' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_notifications' }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const markRead = async (notification: AdminNotification) => {
    if (!supabase || notification.read_at || marking) return;
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setError(authError?.message || 'Your admin session has expired. Sign in again.');
      return;
    }

    setMarking(notification.id);
    setError('');
    const readAt = new Date().toISOString();
    // Both predicates are deliberate: only this user's unread row can be changed.
    const { data, error: updateError } = await supabase.from('user_notifications')
      .update({ read_at: readAt })
      .eq('id', notification.id)
      .eq('user_id', user.id)
      .is('read_at', null)
      .select('id');

    if (updateError) {
      setError('Could not mark notification as read: ' + updateError.message);
    } else if (data?.length) {
      setNotifications(current => current.map(row => row.id === notification.id ? { ...row, read_at: readAt } : row));
    }
    setMarking('');
  };

  const unreadCount = notifications.filter(notification => !notification.read_at).length;

  return (
    <section className="admin-module">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2>Operations & notifications</h2>
          <p>Live operational queues and private notifications for the signed-in administrator.</p>
        </div>
        <button type="button" className="small-button" onClick={() => void load()} disabled={busy}>
          <RefreshCw size={14} /> {busy ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: 16, alignItems: 'start' }}>
        <div>
          <h3>Action queue</h3>
          <p style={{ fontSize: 12, opacity: .7 }}>Pending payments, new enquiries and affiliate applications.</p>
          {busy ? <p>Loading operations…</p> : items.length ? items.map(item => (
            <a key={item.kind + item.id} href={item.href} className="order-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, color: 'inherit', textDecoration: 'none' }}>
              <div>
                <strong>{item.title}</strong>
                <p style={{ margin: '5px 0' }}>{item.detail}</p>
                <small>{dateLabel(item.created_at)}</small>
              </div>
              <span className="small-button">Review →</span>
            </a>
          )) : <div className="glass-card" style={{ padding: 18, borderRadius: 14 }}>No pending operational actions were found.</div>}
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Administrator inbox</h3>
            <span className="service-inquiry-status status-new">{unreadCount} unread</span>
          </div>
          <p style={{ fontSize: 12, opacity: .7 }}>Only notifications addressed to your current admin account are shown.</p>
          {busy ? <p>Loading notifications…</p> : notifications.length ? notifications.map(notification => (
            <article className="order-card" key={notification.id}
              style={{ borderLeft: notification.read_at ? '3px solid transparent' : '3px solid #4B1024' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <strong><Bell size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />{notification.title}</strong>
                  {notification.body && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{notification.body}</p>}
                  <small>{notification.notification_type.replaceAll('_', ' ')} · {dateLabel(notification.created_at)}</small>
                </div>
                {!notification.read_at && (
                  <button type="button" className="small-button" disabled={!!marking}
                    onClick={() => void markRead(notification)} aria-label={'Mark as read: ' + notification.title}>
                    <Check size={14} /> {marking === notification.id ? 'Saving…' : 'Mark read'}
                  </button>
                )}
              </div>
              {notification.read_at && <small style={{ display: 'block', marginTop: 8, opacity: .65 }}>Read {dateLabel(notification.read_at)}</small>}
            </article>
          )) : <div className="glass-card" style={{ padding: 18, borderRadius: 14 }}>No notifications have been sent to this administrator account yet.</div>}
        </div>
      </div>
    </section>
  );
}

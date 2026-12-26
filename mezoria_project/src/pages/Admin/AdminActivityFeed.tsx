import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { supabase } from '../../config/supabase';

type Item = {
  id: string;
  kind: 'order' | 'message' | 'affiliate' | 'support' | 'audit';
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
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(typeof Notification === 'undefined' ? 'denied' : Notification.permission);
  const [latestAlert, setLatestAlert] = useState('');

  const playAlert = useCallback((force = false) => {
    if ((!soundEnabled && !force) || typeof window === 'undefined') return;
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(880, context.currentTime); oscillator.frequency.setValueAtTime(660, context.currentTime + 0.12);
      gain.gain.setValueAtTime(0.0001, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
      oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.34); oscillator.onended = () => { void context.close(); };
    } catch { /* Audio may be blocked until a user gesture. */ }
  }, [soundEnabled]);

  const announce = useCallback((title: string, body: string) => {
    setLatestAlert(title + (body ? ': ' + body : '')); playAlert();
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification(title, { body, icon: '/favicon.ico', tag: 'mezoria-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-') }); } catch { /* Browser notification unavailable. */ }
    }
  }, [playAlert]);

  const enableAlerts = async () => {
    setSoundEnabled(true);
    playAlert(true);
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        setBrowserPermission(await Notification.requestPermission());
      } else if (typeof Notification !== 'undefined') {
        setBrowserPermission(Notification.permission);
      }
    } catch {
      setBrowserPermission('denied');
    }
  };

  const load = useCallback(async () => {
    if (!supabase) {
      setBusy(false);
      setError('Supabase is not configured.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError(authError?.message || 'Your admin session has expired. Sign in again.');
        setItems([]);
        setNotifications([]);
        return;
      }

      const [orders, messages, affiliates, supportTickets, inbox, auditLog] = await Promise.all([
        supabase.from('orders')
          .select('id,customer_name,customer_email,total,currency,status,created_at')
          .eq('status', 'pending').order('created_at', { ascending: false }).limit(8),
        supabase.from('contact_messages')
          .select('id,name,subject,status,created_at')
          .eq('status', 'new').order('created_at', { ascending: false }).limit(8),
        supabase.from('affiliates')
          .select('id,display_name,email,status,created_at')
          .eq('status', 'pending').order('created_at', { ascending: false }).limit(8),
        supabase.from('support_tickets')
          .select('id,subject,category,priority,status,created_at')
          .in('status', ['open', 'in_progress', 'waiting_customer'])
          .order('created_at', { ascending: false }).limit(8),
        supabase.from('user_notifications')
          .select('id,notification_type,title,body,read_at,created_at')
          .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
        supabase.from('admin_activity_log')
          .select('id,action,entity_type,entity_id,summary,created_at')
          .order('created_at', { ascending: false }).limit(12),
      ]);

      const failures = [orders, messages, affiliates, supportTickets, inbox, auditLog].filter(result => result.error);
      if (failures.length) {
        setError('Some operations data could not be loaded: ' + failures.map(result => result.error?.message).join(' · '));
      }

      const next: Item[] = [
        ...(orders.data || []).map(row => ({
          id: row.id, kind: 'order' as const, title: 'Payment review required',
          detail: (row.customer_name || row.customer_email || 'Customer') + ' · ' +
            new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(Number(row.total || 0)) + ' ' + (row.currency || 'PKR'),
          created_at: row.created_at, href: '#admin-orders',
        })),
        ...(messages.data || []).map(row => ({
          id: row.id, kind: 'message' as const, title: 'New enquiry',
          detail: (row.name || 'Visitor') + ' · ' + (row.subject || 'No subject'),
          created_at: row.created_at, href: '#admin-inbox',
        })),
        ...(affiliates.data || []).map(row => ({
          id: row.id, kind: 'affiliate' as const, title: 'Affiliate application pending',
          detail: row.display_name || row.email || 'Applicant',
          created_at: row.created_at, href: '#admin-affiliates',
        })),
        ...(supportTickets.data || []).map(row => ({
          id: row.id, kind: 'support' as const, title: 'Support ticket · ' + row.priority,
          detail: (row.category || 'general').replaceAll('_', ' ') + ' · ' + row.subject,
          created_at: row.created_at, href: '#admin-support',
        })),
        ...(auditLog.data || []).map(row => ({
          id: row.id, kind: 'audit' as const, title: row.summary,
          detail: row.action.replaceAll('_', ' ') + ' · ' + row.entity_type,
          created_at: row.created_at, href: row.entity_type === 'product' ? '#admin-products' : row.entity_type === 'inventory' ? '#admin-stock' : '#admin-orders',
        })),
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 12);

      setItems(next);
      setNotifications((inbox.data || []) as AdminNotification[]);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load admin activity. Please try again.');
    } finally {
      setBusy(false);
    }

  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const client = supabase;
    const channel = client.channel('admin-operations-inbox')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => { const row = payload.new as { total?: number; currency?: string; status?: string }; const status = (row.status || 'pending').toLowerCase(); const title = ['paid', 'completed', 'succeeded', 'confirmed'].includes(status) ? 'New paid order' : 'New order received'; announce(title, [row.total != null ? new Intl.NumberFormat('en').format(Number(row.total)) + ' ' + (row.currency || 'PKR') : '', status.replaceAll('_', ' ')].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'payments' }, (payload) => { const row = payload.new as { status?: string; provider?: string }; announce('Payment activity', [row.provider || '', row.status || 'Payment update'].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, (payload) => {
        const row = payload.new as { status?: string; fulfilment_status?: string; tracking_number?: string; total?: number; currency?: string };
        const previous = payload.old as { status?: string; fulfilment_status?: string };
        if (row.status !== previous.status && row.status) {
          const status = row.status.toLowerCase();
          const title = ['paid', 'completed', 'succeeded', 'confirmed'].includes(status) ? 'Payment confirmed' :
            ['cancelled', 'canceled', 'failed', 'rejected'].includes(status) ? 'Order status changed' : 'Order updated';
          announce(title, status.replaceAll('_', ' '));
        } else if (row.fulfilment_status && row.fulfilment_status !== previous.fulfilment_status) {
          announce('Order fulfilment updated', row.fulfilment_status.replaceAll('_', ' '));
        }
        void load();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'orders' }, () => void load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contact_messages' }, (payload) => { const row = payload.new as { name?: string; subject?: string }; announce('New enquiry', [row.name || 'Visitor', row.subject || ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'contact_messages' }, (payload) => { const row = payload.new as { status?: string; subject?: string }; const previous = payload.old as { status?: string }; if (row.status !== previous.status) announce('Enquiry status updated', [row.subject || 'Contact enquiry', row.status || ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'contact_messages' }, () => void load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_tickets' }, (payload) => { const row = payload.new as { subject?: string; category?: string; priority?: string }; announce('New support ticket', [row.category || 'general', row.priority || 'normal', row.subject || ''].join(' · ')); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_tickets' }, (payload) => { const row = payload.new as { status?: string; priority?: string }; const previous = payload.old as { status?: string; priority?: string }; if (row.status !== previous.status || row.priority !== previous.priority) announce('Support ticket updated', [row.status || '', row.priority || ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, (payload) => { const row = payload.new as { sender_role?: string; message?: string }; announce(row.sender_role === 'admin' ? 'Admin replied to a support ticket' : 'New customer support reply', (row.message || '').slice(0, 140)); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'affiliates' }, (payload) => { const row = payload.new as { display_name?: string; email?: string }; announce('New affiliate application', row.display_name || row.email || 'New applicant'); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'affiliates' }, (payload) => { const row = payload.new as { status?: string; display_name?: string }; const previous = payload.old as { status?: string }; if (row.status !== previous.status) announce('Affiliate application updated', [row.display_name || 'Applicant', row.status || ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'affiliates' }, () => void load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'refund_requests' }, () => { announce('New refund request', 'Admin review required'); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'refund_requests' }, (payload) => { const row = payload.new as { status?: string }; const previous = payload.old as { status?: string }; if (row.status && row.status !== previous.status) announce('Refund status updated', row.status.replaceAll('_', ' ')); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments' }, (payload) => { const row = payload.new as { status?: string; amount?: number; currency?: string }; const previous = payload.old as { status?: string }; if (row.status && row.status !== previous.status) announce('Payment status updated', [row.status.replaceAll('_', ' '), row.amount != null ? new Intl.NumberFormat('en').format(Number(row.amount)) + ' ' + (row.currency || 'PKR') : ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'enrollments' }, () => { announce('New course enrollment', 'A student enrolled in a course'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'memberships' }, () => { announce('New membership', 'A membership was created'); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'memberships' }, (payload) => { const row = payload.new as { status?: string }; const previous = payload.old as { status?: string }; if (row.status && row.status !== previous.status) announce('Membership status updated', row.status.replaceAll('_', ' ')); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'affiliate_commissions' }, () => { announce('Affiliate commission earned', 'A new commission was recorded'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'affiliate_payouts' }, () => { announce('Affiliate payout request', 'A payout needs review'); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'affiliate_payouts' }, (payload) => { const row = payload.new as { status?: string; amount?: number; currency?: string }; const previous = payload.old as { status?: string }; if (row.status && row.status !== previous.status) announce('Affiliate payout updated', [row.status.replaceAll('_', ' '), row.amount != null ? new Intl.NumberFormat('en').format(Number(row.amount)) + ' ' + (row.currency || 'PKR') : ''].filter(Boolean).join(' · ')); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'course_certificate_requests' }, () => { announce('Certificate request', 'A student requested a certificate'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'course_certificates' }, () => { announce('Certificate issued', 'A course certificate was issued'); void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'lesson_progress' }, (payload) => { const row = payload.new as { is_completed?: boolean }; const previous = payload.old as { is_completed?: boolean }; if (row.is_completed && !previous.is_completed) announce('Lesson completed', 'A learner completed a lesson'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'talent_applications' }, () => { announce('New talent application', 'A new application was submitted'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'newsletter_subscribers' }, () => { announce('New newsletter subscriber', 'A visitor subscribed'); void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inventory_movements' }, () => { announce('Inventory updated', 'A stock movement was recorded'); void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_notifications' }, () => void load())
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [load, announce]);

  const markRead = async (notification: AdminNotification) => {
    if (!supabase || notification.read_at || marking) return;
    setMarking(notification.id);
    setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError(authError?.message || 'Your admin session has expired. Sign in again.');
        return;
      }

      const readAt = new Date().toISOString();
      const { data, error: updateError } = await supabase.from('user_notifications')
        .update({ read_at: readAt }).eq('id', notification.id).eq('user_id', user.id)
        .is('read_at', null).select('id');

      if (updateError) setError('Could not mark notification as read: ' + updateError.message);
      else if (data?.length) setNotifications(current => current.map(row => row.id === notification.id ? { ...row, read_at: readAt } : row));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update this notification. Please try again.');
    } finally {
      setMarking('');
    }
  };

  const unreadCount = notifications.filter(notification => !notification.read_at).length;

  return (
    <section className="admin-module admin-activity-feed">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div><h2>Operations &amp; notifications</h2><p>Live operational queues and private notifications for the signed-in administrator.</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="small-button" onClick={() => soundEnabled ? setSoundEnabled(false) : void enableAlerts()} aria-pressed={soundEnabled}>{soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />} {soundEnabled ? 'Alerts on' : 'Enable sound & desktop alerts'}</button>
          <button type="button" className="small-button" onClick={() => void load()} disabled={busy}><RefreshCw size={14} /> {busy ? 'Refreshing…' : 'Refresh'}</button>
        </div>
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      <p role="status" aria-live="polite" style={{ fontSize: 12, opacity: .75 }}>{latestAlert || 'Turn on alerts to hear a sound and receive desktop notifications for new activity.'} · Desktop permission: {browserPermission}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: 16, alignItems: 'start' }}>
        <div>
          <h3>Action queue</h3><p style={{ fontSize: 12, opacity: .7 }}>Pending payments, new enquiries, affiliate applications and open support tickets.</p>
          {busy ? <p>Loading operations…</p> : items.length ? items.map(item => (
            <a key={item.kind + item.id} href={item.href} className="order-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, color: 'inherit', textDecoration: 'none' }}>
              <div><strong>{item.title}</strong><p style={{ margin: '5px 0' }}>{item.detail}</p><small>{dateLabel(item.created_at)}</small></div><span className="small-button">Review →</span>
            </a>
          )) : <div className="glass-card" style={{ padding: 18, borderRadius: 14 }}>No pending operational actions were found.</div>}
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><h3 style={{ margin: 0 }}>Administrator inbox</h3><span className="service-inquiry-status status-new">{unreadCount} unread</span></div>
          <p style={{ fontSize: 12, opacity: .7 }}>Only notifications addressed to your current admin account are shown.</p>
          {busy ? <p>Loading notifications…</p> : notifications.length ? notifications.map(notification => (
            <article className="order-card" key={notification.id} style={{ borderLeft: notification.read_at ? '3px solid transparent' : '3px solid #4B1024' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0 }}><strong><Bell size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />{notification.title}</strong>
                  {notification.body && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{notification.body}</p>}
                  <small>{notification.notification_type.replaceAll('_', ' ')} · {dateLabel(notification.created_at)}</small>
                </div>
                {!notification.read_at && <button type="button" className="small-button" disabled={!!marking} onClick={() => void markRead(notification)} aria-label={'Mark as read: ' + notification.title}><Check size={14} /> {marking === notification.id ? 'Saving…' : 'Mark read'}</button>}
              </div>
              {notification.read_at && <small style={{ display: 'block', marginTop: 8, opacity: .65 }}>Read {dateLabel(notification.read_at)}</small>}
            </article>
          )) : <div className="glass-card" style={{ padding: 18, borderRadius: 14 }}>No notifications have been sent to this administrator account yet.</div>}
        </div>
      </div>
    </section>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Ticket = { id: string; subject: string; category: string; status: string; created_at: string; last_message_at: string; order_id: string | null };
type Message = { id: string; ticket_id: string; sender_id: string; sender_role: string; message: string; created_at: string };
type OrderOption = { id: string; total: number; currency: string; created_at: string; status: string };

const dateLabel = (value: string) => new Date(value).toLocaleString();
const money = (value: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 2 }).format(Number(value || 0));

export function CustomerSupport() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [orders, setOrders] = useState<OrderOption[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [orderId, setOrderId] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); setError('Support is temporarily unavailable.'); return; }
    setLoading(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setTickets([]); throw new Error('Please sign in to view your support tickets.'); }
      const { data, error: queryError } = await supabase.from('support_tickets')
        .select('id,subject,category,status,created_at,last_message_at,order_id')
        .eq('user_id', user.id)
        .order('last_message_at', { ascending: false });
      if (queryError) throw queryError;
      setError('');
      setTickets(data || []);
    } catch (e) {
      setError('Your support request could not be completed. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    if (!supabase || !id) return;
    setSelected(id);
    setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('Please sign in again.');
      const { data, error: queryError } = await supabase.from('support_messages')
        .select('id,ticket_id,sender_id,sender_role,message,created_at')
        .eq('ticket_id', id).order('created_at');
      if (queryError) throw queryError;
      setMessages(data || []);
    } catch (e) {
      setMessages([]);
      setError('Your support request could not be completed. Please refresh and try again.');
    }
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); setError('Support is temporarily unavailable.'); return; }
    let active = true;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined;
    const client = supabase;
    const setup = async () => {
      try {
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError || !user) {
          if (active) setError('Please sign in to use customer support.');
          return;
        }
        const { data: orderRows, error: orderError } = await client.from('orders')
          .select('id,total,currency,created_at,status')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }).limit(50);
        if (!active) return;
        if (orderError) setError('Your support request could not be completed. Please refresh and try again.');
        else setOrders(orderRows || []);
        channel = client.channel('customer-support-' + user.id + '-' + (selected || 'list'))
          .on('postgres_changes', {
            event: '*', schema: 'public', table: 'support_tickets',
            filter: 'user_id=eq.' + user.id,
          }, () => { void load(); })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, payload => {
            const row = payload.new as Message;
            if (row.ticket_id === selected) void loadMessages(row.ticket_id);
            void load();
          }).subscribe();
      } catch (e) {
        if (active) setError('Your support request could not be completed. Please refresh and try again.');
      }
    };
    void load();
    void setup();
    return () => {
      active = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [load, loadMessages, selected]);

  async function createTicket() {
    if (!supabase || subject.trim().length < 4 || !draft.trim()) return;
    setBusy(true); setError('');
    try {
      const { data, error: rpcError } = await supabase.rpc('create_support_ticket_with_message', {
        p_subject: subject.trim(), p_category: category, p_message: draft.trim(), p_order_id: orderId || null,
      });
      if (rpcError) throw rpcError;
      const ticketId = String(data);
      setSubject(''); setDraft(''); setOrderId('');
      await load();
      await loadMessages(ticketId);
    } catch (e) {
      setError('Your support request could not be completed. Please refresh and try again.');
    } finally { setBusy(false); }
  }

  async function send() {
    if (!supabase || !selected || !draft.trim()) return;
    if (draft.trim().length > 5000) { setError('Message must be 5,000 characters or fewer.'); return; }
    setBusy(true); setError('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in again.');
      const { error: insertError } = await supabase.from('support_messages').insert({
        ticket_id: selected, sender_id: user.id, sender_role: 'customer', message: draft.trim(),
      });
      if (insertError) throw insertError;
      setDraft('');
      await Promise.all([load(), loadMessages(selected)]);
    } catch (e) {
      setError('Your support request could not be completed. Please refresh and try again.');
    } finally { setBusy(false); }
  }

  const currentTicket = tickets.find(ticket => ticket.id === selected);
  const closed = !!currentTicket && ['resolved', 'closed'].includes(currentTicket.status);

  return (
    <section id="support-tickets" style={{ background: '#fff9f4', borderRadius: 18, padding: 'clamp(14px,2vw,22px)', marginBottom: 18 }}>
      <h2>Help &amp; support</h2>
      <p>Open a private support ticket, optionally attach an order, and continue the conversation from your account.</p>
      {error && <p role="alert" className="notice">{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 14 }}>
        <div>
          <h3>Your tickets</h3>
          {loading ? <p>Loading your tickets…</p> : tickets.length ? tickets.map(ticket => (
            <button key={ticket.id} type="button" className="order-card"
              style={{ width: '100%', textAlign: 'left', cursor: 'pointer', border: selected === ticket.id ? '1px solid #4B1024' : undefined }}
              onClick={() => void loadMessages(ticket.id)}>
              <strong>{ticket.subject}</strong>
              <small style={{ display: 'block' }}>{ticket.category} · {ticket.status} · {dateLabel(ticket.last_message_at)}</small>
              {ticket.order_id && <small style={{ display: 'block' }}>Order linked: {ticket.order_id.slice(0, 8).toUpperCase()}</small>}
            </button>
          )) : <p>No support tickets yet.</p>}
        </div>
        <div>
          <h3>{selected ? 'Ticket conversation' : 'Create a ticket'}</h3>
          {selected && <>
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              {messages.map(message => <article key={message.id} className="order-card">
                <small>{message.sender_role === 'admin' ? 'MÉZORIA Support' : 'You'} · {dateLabel(message.created_at)}</small>
                <p style={{ whiteSpace: 'pre-wrap' }}>{message.message}</p>
              </article>)}
              {!messages.length && <p>No messages found for this ticket.</p>}
            </div>
            <button className="small-button" type="button" onClick={() => { setSelected(''); setMessages([]); setError(''); }}>New ticket</button>
          </>}
          {!selected && <>
            <label>Subject<input value={subject} onChange={event => setSubject(event.target.value)} maxLength={180} placeholder="What do you need help with?" /></label>
            <label>Category<select value={category} onChange={event => setCategory(event.target.value)}>
              {['general', 'order', 'payment', 'download', 'course', 'service', 'affiliate', 'other'].map(value => <option key={value} value={value}>{value}</option>)}
            </select></label>
            <label>Related order (optional)<select value={orderId} onChange={event => setOrderId(event.target.value)}>
              <option value="">No order linked</option>
              {orders.map(order => <option key={order.id} value={order.id}>{order.id.slice(0, 8).toUpperCase()} · {money(order.total, order.currency)} · {order.status}</option>)}
            </select></label>
          </>}
          <label>{selected ? 'Message' : 'Describe the issue'}
            <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={4} maxLength={5000} placeholder="Write your message…" />
          </label>
          <button className="pill-button" type="button"
            disabled={busy || closed || !draft.trim() || (!selected && subject.trim().length < 4)}
            onClick={() => void (selected ? send() : createTicket())}>
            {busy ? 'Sending…' : selected ? (closed ? 'Ticket closed' : 'Send reply') : 'Create support ticket'}
          </button>
          {closed && <p>This ticket is closed. Start a new ticket if you still need help.</p>}
        </div>
      </div>
    </section>
  );
}

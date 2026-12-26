import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { supabase } from '../../config/supabase';

type Enquiry = {
  id: string;
  subject: string | null;
  message: string;
  status: string;
  project_stage: string;
  quoted_amount: number | null;
  quoted_currency: string;
  target_delivery_date: string | null;
  created_at: string;
  updated_at: string;
};

const label = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase());
const money = (amount: number, currency: string) => new Intl.NumberFormat(undefined, {
  style: 'currency', currency: currency || 'PKR', maximumFractionDigits: 2,
}).format(Number(amount));

export function MyServiceEnquiries() {
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) { setError('Your service workspace is temporarily unavailable.'); setLoading(false); return; }
    setLoading(true);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError('Please sign in to view your service enquiries.'); setLoading(false); return; }
    setUserId(user.id);
    const { data, error: queryError } = await supabase.from('contact_messages')
      .select('id,subject,message,status,project_stage,quoted_amount,quoted_currency,target_delivery_date,created_at,updated_at')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
    if (queryError) setError(queryError.message);
    else { setRows((data || []) as Enquiry[]); setError(''); }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    const channel = client.channel('customer-service-enquiries-' + userId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'contact_messages', filter: 'user_id=eq.' + userId,
      }, () => { void load(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [load, userId]);

  return (
    <main className="content-section">
      <div className="section-heading">
        <div><span className="eyebrow">YOUR MÉZORIA STUDIO</span><h1>My service enquiries</h1>
          <p>Follow your project enquiry, review the latest stage and see any quote or target delivery date shared by the team.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="small-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/>{loading ? 'Refreshing…' : 'Refresh status'}</button>
          <Link className="pill-button" to="/services">Start a new enquiry</Link>
        </div>
      </div>
      {loading ? <p>Loading your project enquiries…</p> : error ? <div className="notice" role="alert">{error}</div> : rows.length ? (
        <div style={{ display: 'grid', gap: 14 }}>
          {rows.map(row => (
            <article className="order-card" key={row.id} style={{ padding: 'clamp(16px,2vw,22px)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div><small>PROJECT REFERENCE · {row.id.slice(0, 8).toUpperCase()}</small>
                  <h2 style={{ margin: '8px 0' }}>{row.subject || 'Service enquiry'}</h2>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{row.message}</p>
                </div>
                <span className={'service-inquiry-status status-' + row.status}>{label(row.status)}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginTop: 16 }}>
                <div><small>Project stage</small><strong style={{ display: 'block' }}>{label(row.project_stage)}</strong></div>
                <div><small>Quote</small><strong style={{ display: 'block' }}>{row.quoted_amount === null ? 'Awaiting quote' : money(row.quoted_amount, row.quoted_currency)}</strong></div>
                <div><small>Target delivery</small><strong style={{ display: 'block' }}>{row.target_delivery_date ? new Date(row.target_delivery_date + 'T00:00:00').toLocaleDateString() : 'To be confirmed'}</strong></div>
                <div><small>Last updated</small><strong style={{ display: 'block' }}>{new Date(row.updated_at).toLocaleDateString()}</strong></div>
              </div>
              <small style={{ display: 'block', marginTop: 14, opacity: .7 }}>Submitted {new Date(row.created_at).toLocaleDateString()}</small>
            </article>
          ))}
        </div>
      ) : (
        <div className="glass-panel info-panel"><h2>No service enquiries yet</h2><p>When you send a project request while signed in, it will appear here for tracking.</p><Link className="pill-button" to="/services">Explore services</Link></div>
      )}
    </main>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type CodOrder = {
  id: string;
  status: string;
  fulfilment_status: string;
  total: number;
  currency: string;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  metadata: Record<string, unknown> | null;
  order_items: { product_title: string; quantity: number }[];
};

export function CodReconciliation() {
  const [rows, setRows] = useState<CodOrder[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Database connection is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('orders')
        .select('id,status,fulfilment_status,total,currency,created_at,customer_name,customer_email,metadata,order_items(product_title,quantity),payments(status)')
        .contains('metadata', { payment_method: 'cod' })
        .order('created_at', { ascending: false });

      if (queryError) throw queryError;
      setRows((data || []) as CodOrder[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'COD orders could not be loaded. Please retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const channel = supabase
      .channel('admin-cod-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [load]);

  async function collect(row: CodOrder) {
    if (!supabase || busy) return;
    const reference = window.prompt('Enter the courier cash collection reference / receipt ID (minimum 4 characters):')?.trim() || '';
    if (reference.length < 4) {
      setError('A valid cash collection reference is required.');
      return;
    }
    if (!window.confirm('Confirm the courier has actually remitted this COD amount to MÉZORIA?')) return;

    setBusy(row.id);
    setError('');
    setMessage('');
    try {
      const { data, error: functionError } = await supabase.functions.invoke('admin-review-order', {
        body: {
          order_id: row.id,
          decision: 'approve',
          payment_confirmed: true,
          transaction_reference: reference,
        },
      });
      if (functionError || data?.error) {
        throw new Error(functionError?.message || data?.error || 'COD reconciliation failed.');
      }
      setMessage(data?.notification_warning
        ? 'Cash collection was recorded. Customer notification needs manual follow-up: ' + data.notification_warning
        : 'Cash collection confirmed and order payment recorded.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'COD reconciliation failed. Please retry.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="admin-module" id="cod-reconciliation">
      <div className="admin-section-heading">
        <div>
          <span className="blog-kicker">FULFILMENT & FINANCE</span>
          <h2>COD reconciliation</h2>
          <p>Match courier remittance with delivered physical orders before recording cash collection.</p>
        </div>
        <button className="small-button" type="button" onClick={() => void load()} disabled={loading || !!busy}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <p role="alert" className="notice">{error}</p>}
      {message && <p role="status" className="notice">{message}</p>}
      {loading && <p role="status">Loading cash-on-delivery orders…</p>}
      {!loading && !rows.length && <p>No COD orders found.</p>}

      {rows.map((row) => {
        const collected = Boolean(row.metadata?.cod_collected);
        const canCollect = row.fulfilment_status === 'delivered' && row.status !== 'paid' && !collected;
        return (
          <article className="order-card" key={row.id}>
            <div>
              <strong>Order {row.id.slice(0, 8).toUpperCase()} · {row.status}</strong>
              <p>{row.customer_name || row.customer_email || 'Customer'} · {row.currency} {row.total}</p>
              <p>{row.order_items?.map((item) => item.product_title + ' × ' + item.quantity).join(', ')}</p>
              <small>
                Fulfilment: {row.fulfilment_status} · Payment: {collected ? 'Cash recorded' : 'Awaiting courier remittance'} · {new Date(row.created_at).toLocaleDateString()}
              </small>
            </div>
            {canCollect
              ? <button className="small-button" type="button" disabled={!!busy} onClick={() => void collect(row)}>
                  {busy === row.id ? 'Saving…' : 'Confirm cash received'}
                </button>
              : !collected && row.status !== 'paid' && <small>Available after delivery is confirmed.</small>}
          </article>
        );
      })}
    </section>
  );
}

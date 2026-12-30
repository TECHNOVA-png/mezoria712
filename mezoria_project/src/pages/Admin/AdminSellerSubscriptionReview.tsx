import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';
import { recordAdminActivity } from '../../lib/adminActivity';

type Proof = {
  id: string; store_id: string; invoice_id: string; payment_method: string;
  transaction_reference: string; sender_name: string; amount: number; currency: string;
  usd_to_pkr_rate_snapshot: number; object_path: string; status: string; created_at: string;
  store_name: string; invoice_number: string; invoice_amount: number; invoice_currency: string;
  signed_url: string | null;
};
const money = (amount: number, currency: string) => new Intl.NumberFormat('en-PK', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(amount);

export function AdminSellerSubscriptionReview() {
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) { setError('Subscription review is temporarily unavailable.'); setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const { data: rows, error: queueError } = await client
        .from('seller_store_subscription_payment_proofs')
        .select('id,store_id,invoice_id,payment_method,transaction_reference,sender_name,amount,currency,usd_to_pkr_rate_snapshot,object_path,status,created_at')
        .eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
      if (queueError) throw queueError;
      const pending = (rows || []) as Omit<Proof, 'store_name' | 'invoice_number' | 'invoice_amount' | 'invoice_currency' | 'signed_url'>[];
      if (!pending.length) { setProofs([]); return; }
      const storeIds = [...new Set(pending.map(row => row.store_id))];
      const invoiceIds = [...new Set(pending.map(row => row.invoice_id))];
      const [{ data: stores, error: storeError }, { data: invoices, error: invoiceError }] = await Promise.all([
        client.from('seller_stores').select('id,name').in('id', storeIds),
        client.from('seller_store_subscription_invoices').select('id,invoice_number,amount,currency').in('id', invoiceIds),
      ]);
      if (storeError || invoiceError) throw storeError || invoiceError;
      const storeMap = new Map((stores || []).map(row => [row.id, row.name]));
      const invoiceMap = new Map((invoices || []).map(row => [row.id, row]));
      const prepared = await Promise.all(pending.map(async row => {
        const invoice = invoiceMap.get(row.invoice_id);
        const { data: signed, error: signedError } = await client.storage.from('seller-subscription-proofs').createSignedUrl(row.object_path, 300);
        return {
          ...row,
          store_name: storeMap.get(row.store_id) || 'Seller store',
          invoice_number: invoice?.invoice_number || 'Subscription invoice',
          invoice_amount: Number(invoice?.amount || 0),
          invoice_currency: invoice?.currency || 'USD',
          signed_url: signedError ? null : signed?.signedUrl || null,
        };
      }));
      setProofs(prepared);
    } catch {
      setError('The subscription payment queue could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function review(proof: Proof, decision: 'approve' | 'reject') {
    const client = supabase;
    if (!client || busy) return;
    const note = (notes[proof.id] || '').trim();
    if (decision === 'reject' && note.length < 3) {
      setError('Add a clear reason of at least 3 characters before rejecting this subscription payment.');
      return;
    }
    if (decision === 'approve' && !proof.signed_url) {
      setError('Open and verify the private proof file before approving payment.');
      return;
    }
    setBusy(proof.id);
    setError('');
    setNotice('');
    try {
      const { data, error: rpcError } = await client.rpc('admin_review_seller_store_subscription_payment', {
        p_proof_id: proof.id, p_decision: decision, p_note: note || null,
      });
      if (rpcError || data?.success !== true) throw new Error('Review was not confirmed.');
      await recordAdminActivity({
        action: 'payment_reviewed',
        entityType: 'payment',
        entityId: proof.id,
        summary: decision === 'approve' ? 'Approved seller subscription payment' : 'Rejected seller subscription payment',
        details: { decision, note: note || null, store_id: proof.store_id, invoice_id: proof.invoice_id },
      });
      setNotice(decision === 'approve'
        ? 'Payment approved. Store access and active seller memberships have been restored.'
        : 'Payment rejected. The store remains locked until an accepted payment is verified.');
      await refresh();
    } catch {
      setError('The subscription payment decision could not be saved. Refresh the queue before trying again.');
    } finally {
      setBusy('');
    }
  }

  return <section className="glass-panel info-panel" style={{ marginTop: 24 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <div><span className="eyebrow">SELLER SAAS BILLING</span><h2>Subscription payment review</h2><p>Review private proof files and manually approve verified payments. No automatic charges.</p></div>
      <button className="small-button" type="button" onClick={() => void refresh()} disabled={loading || Boolean(busy)}>Refresh queue</button>
    </div>
    {error && <p className="notice" role="alert">{error}</p>}
    {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}
    {loading ? <p role="status">Loading subscription payments…</p> : proofs.length === 0 ? <p>No seller subscription payments are awaiting review.</p> : <div style={{ display: 'grid', gap: 14 }}>
      {proofs.map(proof => <article key={proof.id} className="notice">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div><span className="eyebrow">{proof.invoice_number}</span><h3>{proof.store_name}</h3><strong>{money(Number(proof.amount), proof.currency)}</strong><p>Invoice: {money(proof.invoice_amount, proof.invoice_currency)} · Method: {proof.payment_method.replaceAll('_', ' ')}</p></div>
          <span>Pending review</span>
        </div>
        <p><small>Sender: {proof.sender_name} · Reference: {proof.transaction_reference} · Submitted: {new Date(proof.created_at).toLocaleString()}</small></p>
        {proof.currency === 'PKR' && <p><small>Submitted conversion: 1 USD = {Number(proof.usd_to_pkr_rate_snapshot).toFixed(2)} PKR</small></p>}
        {proof.signed_url ? <p><a href={proof.signed_url} target="_blank" rel="noreferrer">Open private payment proof (5-minute link) ↗</a></p> : <p><small>Private proof could not be opened. Verify storage access before approving.</small></p>}
        <label>Review note<textarea rows={2} maxLength={1000} value={notes[proof.id] || ''} onChange={event => setNotes(old => ({ ...old, [proof.id]: event.target.value }))} placeholder="Required when rejecting" minLength={3}/></label>
        <div className="admin-actions">
          <button className="small-button" type="button" disabled={Boolean(busy) || !proof.signed_url} onClick={() => void review(proof, 'approve')}>{busy === proof.id ? 'Saving…' : 'Approve payment'}</button>
          <button className="small-button" type="button" disabled={Boolean(busy)} onClick={() => void review(proof, 'reject')}>Reject payment</button>
        </div>
      </article>)}
    </div>}
  </section>;
}

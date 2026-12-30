import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Invoice = {
  id: string;
  invoice_number: string;
  billing_phase: 'intro' | 'monthly';
  amount: number;
  currency: string;
  period_start: string;
  period_end: string;
  due_at: string;
  status: 'open' | 'proof_submitted' | 'paid' | 'rejected' | 'void';
};
type Subscription = {
  status: string;
  phase: string;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  intro_price: number;
  intro_months: number;
  monthly_price: number;
};
type SubscriptionProof = { id: string; invoice_id: string; status: 'pending' | 'approved' | 'rejected'; review_note: string | null; created_at: string };
type BillingData = { subscription: Subscription; invoices: Invoice[]; proofs: SubscriptionProof[] };
type PlatformPaymentSettings = {
  jazzcash_enabled: boolean; jazzcash: string;
  easypaisa_enabled: boolean; easypaisa: string;
  bank_enabled: boolean; bank_instructions: string;
  payoneer_enabled: boolean; payoneer_instructions: string;
};
const emptyPaymentSettings: PlatformPaymentSettings = {
  jazzcash_enabled: false, jazzcash: '', easypaisa_enabled: false, easypaisa: '',
  bank_enabled: false, bank_instructions: '', payoneer_enabled: false, payoneer_instructions: '',
};

const money = (amount: number, currency: string) => new Intl.NumberFormat('en-PK', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(amount);
const date = (value?: string | null) => value
  ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(new Date(value))
  : '—';

export function SellerSubscriptionBilling() {
  const { storeId = '' } = useParams<{ storeId: string }>();
  const [data, setData] = useState<BillingData | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PlatformPaymentSettings>(emptyPaymentSettings);
  const [loadedStoreId, setLoadedStoreId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [method, setMethod] = useState('jazzcash');
  const [currency, setCurrency] = useState('PKR');
  const [sender, setSender] = useState('');
  const [reference, setReference] = useState('');
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const client = supabase;
      if (!client || !storeId) {
        if (active) { setMessage('Billing is temporarily unavailable. Please refresh or contact MÉZORIA support.'); setLoadedStoreId(storeId); setLoading(false); }
        return;
      }
      try {
        const [{ data: result, error }, { data: settings }, { data: paymentRow }] = await Promise.all([
          client.rpc('get_seller_store_subscription', { p_store_id: storeId }),
          client.from('site_settings').select('value').eq('key', 'currency_settings').maybeSingle(),
          client.from('site_settings').select('value').eq('key', 'payment_settings').maybeSingle(),
        ]);
        if (error) throw error;
        if (result?.success !== true || !result.subscription) throw new Error('Billing access could not be verified.');
        const configuredRate = Number((settings?.value as Record<string, unknown> | null)?.usd_to_pkr_rate);
        const pay = (paymentRow?.value && typeof paymentRow.value === 'object' ? paymentRow.value : {}) as Record<string, unknown>;
        const nextPaymentSettings: PlatformPaymentSettings = {
          jazzcash_enabled: pay.jazzcash_enabled === true && typeof pay.jazzcash === 'string' && Boolean(pay.jazzcash.trim()),
          jazzcash: typeof pay.jazzcash === 'string' ? pay.jazzcash.trim() : '',
          easypaisa_enabled: pay.easypaisa_enabled === true && typeof pay.easypaisa === 'string' && Boolean(pay.easypaisa.trim()),
          easypaisa: typeof pay.easypaisa === 'string' ? pay.easypaisa.trim() : '',
          bank_enabled: pay.bank_enabled === true && typeof pay.bank_instructions === 'string' && Boolean(pay.bank_instructions.trim()),
          bank_instructions: typeof pay.bank_instructions === 'string' ? pay.bank_instructions.trim() : '',
          payoneer_enabled: pay.payoneer_enabled === true && typeof pay.payoneer_instructions === 'string' && Boolean(pay.payoneer_instructions.trim()),
          payoneer_instructions: typeof pay.payoneer_instructions === 'string' ? pay.payoneer_instructions.trim() : '',
        };
        if (active) {
          setData({ subscription: result.subscription as Subscription, invoices: (result.invoices || []) as Invoice[], proofs: (result.proofs || []) as SubscriptionProof[] });
          setRate(Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : null);
          setPaymentSettings(nextPaymentSettings);
          const firstMethod = nextPaymentSettings.jazzcash_enabled ? 'jazzcash' : nextPaymentSettings.easypaisa_enabled ? 'easypaisa' : nextPaymentSettings.bank_enabled ? 'bank_transfer' : nextPaymentSettings.payoneer_enabled ? 'payoneer' : '';
          if (firstMethod) setMethod(firstMethod);
          setLoadedStoreId(storeId);
          setMessage('');
        }
      } catch {
        if (active) {
          setData(null);
          setMessage('We could not load this store’s billing details. Only its owner can access subscription billing.');
        }
      } finally {
        if (active) { setLoadedStoreId(storeId); setLoading(false); }
      }
    }
    void load();
    return () => { active = false; };
  }, [storeId]);

  async function refresh() {
    const client = supabase;
    if (!client) return;
    const { data: result, error } = await client.rpc('get_seller_store_subscription', { p_store_id: storeId });
    if (error || result?.success !== true || !result.subscription) {
      setMessage('Billing details could not be refreshed. Please try again.');
      return;
    }
    setData({ subscription: result.subscription as Subscription, invoices: (result.invoices || []) as Invoice[], proofs: (result.proofs || []) as SubscriptionProof[] });
  }

  async function submitProof(event: FormEvent) {
    event.preventDefault();
    const client = supabase;
    const invoice = data?.invoices.find(item => item.status === 'open' || item.status === 'rejected');
    if (!client || !invoice || busy || !file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setMessage('Choose a PNG, JPG, WEBP or PDF proof file up to 10 MB.');
      return;
    }
    if (reference.trim().length < 4 || reference.trim().length > 160 || sender.trim().length < 2 || sender.trim().length > 120) {
      setMessage('Enter a valid sender name and transaction reference.');
      return;
    }
    if (currency === 'PKR' && !rate) {
      setMessage('PKR conversion is temporarily unavailable. Please select USD or contact support.');
      return;
    }
    const amount = currency === 'PKR' ? Math.round(Number(invoice.amount) * (rate || 1) * 100) / 100 : Number(invoice.amount);
    setBusy(true);
    setMessage('');
    try {
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error('Authentication required.');
      const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const objectPath = storeId + '/' + invoice.id + '/' + crypto.randomUUID() + '.' + extension;
      const upload = await client.storage.from('seller-subscription-proofs').upload(objectPath, file, { upsert: false, contentType: file.type });
      if (upload.error) throw upload.error;
      const { data: result, error } = await client.rpc('submit_seller_store_subscription_proof', {
        p_invoice_id: invoice.id,
        p_payment_method: method,
        p_transaction_reference: reference.trim(),
        p_sender_name: sender.trim(),
        p_amount: amount,
        p_currency: currency,
        p_object_path: objectPath,
      });
      if (error || result?.success !== true) throw new Error('Payment proof could not be submitted.');
      setMessage('Payment proof submitted. Your store will be restored only after MÉZORIA verifies the payment.');
      setSender('');
      setReference('');
      setFile(null);
      await refresh();
    } catch {
      setMessage('We could not submit this payment proof. If the upload completed, contact MÉZORIA support before uploading it again.');
    } finally {
      setBusy(false);
    }
  }

  const visibleLoading = loading || loadedStoreId !== storeId;
  const subscription = data?.subscription;
  const invoices = data?.invoices ?? [];
  const pendingInvoice = invoices.find(invoice => invoice.status === 'open' || invoice.status === 'rejected');
  const availableMethods = [
    ...(paymentSettings.jazzcash_enabled ? [{ value: 'jazzcash', label: 'JazzCash' }] : []),
    ...(paymentSettings.easypaisa_enabled ? [{ value: 'easypaisa', label: 'Easypaisa' }] : []),
    ...(paymentSettings.bank_enabled ? [{ value: 'bank_transfer', label: 'Bank transfer' }] : []),
    ...(paymentSettings.payoneer_enabled ? [{ value: 'payoneer', label: 'Payoneer' }] : []),
  ];
  const paymentInstructions = method === 'jazzcash'
    ? paymentSettings.jazzcash ? `Send payment to ${paymentSettings.jazzcash}. Use the invoice number as your payment reference.` : ''
    : method === 'easypaisa'
      ? paymentSettings.easypaisa ? `Send payment to ${paymentSettings.easypaisa}. Use the invoice number as your payment reference.` : ''
      : method === 'bank_transfer' ? paymentSettings.bank_instructions
        : method === 'payoneer' ? paymentSettings.payoneer_instructions : '';
  const phaseLabel = subscription?.phase === 'trial' ? '4-day free trial' : subscription?.phase === 'intro' ? '$3 · 2-month introductory period' : '$28/month';
  return <main className="content-section" style={{ maxWidth: 1040, margin: '0 auto' }}>
    <div className="page-intro" style={{ textAlign: 'left' }}>
      <span className="eyebrow">MÉZORIA SELLER BILLING</span>
      <h1>Store subscription.</h1>
      <p>4 days free, then $3 for the following 2 months, then $28 per month. Payments are manual and require manual verification by the MÉZORIA admin team.</p>
    </div>
    {message && <div className="notice" role="status" aria-live="polite">{message}</div>}
    {visibleLoading ? <p role="status">Loading secure billing details…</p> : !subscription ? <div className="glass-panel info-panel"><h2>Owner access required</h2><p>Subscription billing is available only to the store owner.</p><Link to="/seller-dashboard">Back to seller workspace</Link></div> : <>
      <section className="glass-panel info-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div><span className="eyebrow">CURRENT PLAN</span><h2>Seller Basic</h2><p>{phaseLabel}</p></div>
          <div><span className="eyebrow">STATUS</span><h2>{subscription.status.replaceAll('_', ' ')}</h2><p>Next period: {date(subscription.current_period_end)}</p></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginTop: 18 }}>
          <div><small>Free trial</small><strong style={{ display: 'block' }}>4 days</strong><small>Starts after store approval</small></div>
          <div><small>Introductory period</small><strong style={{ display: 'block' }}>$3 total</strong><small>For 2 months</small></div>
          <div><small>Standard plan</small><strong style={{ display: 'block' }}>$28 / month</strong><small>After the intro period</small></div>
        </div>
      </section>
      <section className="glass-panel info-panel" style={{ marginTop: 18 }}>
        <h2>Invoices & payment</h2>
        {invoices.length === 0 ? <p>No invoice is due right now. Your free trial begins when your store is approved.</p> : <div style={{ display: 'grid', gap: 12 }}>
          {invoices.map(invoice => <article key={invoice.id} className="notice">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div><strong>{invoice.invoice_number}</strong><p>{invoice.billing_phase === 'intro' ? '2-month introductory period' : 'Monthly subscription'} · {date(invoice.period_start)} – {date(invoice.period_end)}</p><strong>{money(Number(invoice.amount), invoice.currency)}</strong></div>
              <span>{invoice.status.replaceAll('_', ' ')}</span>
            {invoice.status === 'rejected' && data.proofs.find(proof => proof.invoice_id === invoice.id && proof.status === 'rejected')?.review_note && <p role="alert">Payment proof rejected: {data.proofs.find(proof => proof.invoice_id === invoice.id && proof.status === 'rejected')?.review_note}</p>}
            </div>
            {invoice.status === 'proof_submitted' && <p>Payment is awaiting manual verification.</p>}
            {invoice.status === 'paid' && <p>Payment verified.</p>}
          </article>)}
        </div>}
      </section>
      {pendingInvoice && <section className="glass-panel info-panel" style={{ marginTop: 18 }}>
        <h2>Pay invoice {pendingInvoice.invoice_number}</h2>
        <p>Invoice total: {money(Number(pendingInvoice.amount), 'USD')}. No automatic charge will be made.</p>
        <form className="form-panel" onSubmit={submitProof}>
          <label>Payment method<select value={method} onChange={event => { const nextMethod = event.target.value; setMethod(nextMethod); if (nextMethod === 'jazzcash' || nextMethod === 'easypaisa') setCurrency('PKR'); }} disabled={availableMethods.length === 0}>{availableMethods.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          {paymentInstructions ? <p className="notice" role="note">{paymentInstructions}</p> : <p className="notice" role="note">Payment instructions for this method are not configured. Please <Link to="/contact">contact MÉZORIA support</Link> before sending money.</p>}
          <label>Payment currency<select value={currency} onChange={event => setCurrency(event.target.value)}><option value="PKR">PKR</option><option value="USD" disabled={method === 'jazzcash' || method === 'easypaisa'}>USD</option></select></label>
          <p><strong>Amount to send:</strong> {currency === 'PKR' ? rate ? money(Number(pendingInvoice.amount) * rate, 'PKR') : 'PKR rate unavailable' : money(Number(pendingInvoice.amount), 'USD')}</p>
          {currency === 'PKR' && rate && <small>Conversion rate: 1 USD = {rate.toFixed(2)} PKR. The rate is saved with your proof.</small>}
          <label>Sender name<input required minLength={2} maxLength={120} value={sender} onChange={event => setSender(event.target.value)} /></label>
          <label>Transaction reference<input required minLength={4} maxLength={160} value={reference} onChange={event => setReference(event.target.value)} /></label>
          <label>Payment proof<input required type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={event => setFile(event.target.files?.[0] || null)} /></label>
          <button className="pill-button" disabled={busy || !file || availableMethods.length === 0 || !availableMethods.some(option => option.value === method) || (currency === 'PKR' && !rate)}>{busy ? 'Submitting…' : 'Submit payment for review'}</button>
        </form>
      </section>}
      <p style={{ marginTop: 20 }}><Link to="/seller-dashboard">Back to seller workspace</Link></p>
    </>}
  </main>;
}

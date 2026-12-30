import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Course = { id: string; title: string; price: number | null; currency: string; status: string };
const money = (value: number, currency: string) => new Intl.NumberFormat('en-PK', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const allowedProofTypes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const maxProofBytes = 10 * 1024 * 1024;

export default function CourseCheckout() {
  const { slug = '' } = useParams();
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState('');
  const [availableMethods, setAvailableMethods] = useState<string[]>([]);
  const [orderId, setOrderId] = useState('');
  const [orderTotal, setOrderTotal] = useState<number | null>(null);
  const [orderCurrency, setOrderCurrency] = useState('PKR');
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function loadPaymentMethods() {
      if (!supabase) return;
      try {
        const { data } = await supabase.rpc('get_public_checkout_payment_methods');
        if (!active) return;
        const raw = Array.isArray(data?.pk) ? data.pk : [];
        const allowed = ['jazzcash', 'easypaisa', 'bank_transfer'];
        const methods = raw.filter((value: unknown): value is string => typeof value === 'string' && allowed.includes(value));
        setAvailableMethods(methods);
        setMethod(current => methods.includes(current) ? current : methods[0] || '');
      } catch {
        if (active) { setAvailableMethods([]); setMethod(''); }
      }
    }
    void loadPaymentMethods();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setCourse(null);
      setOrderId('');
      setOrderTotal(null);
      setOrderCurrency('PKR');
      setProofSubmitted(false);
      setInstructions('');
      setFile(null);
      setReference('');
      setMessage('');
      if (!supabase) {
        setMessage('Supabase is not configured.');
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase
          .from('courses')
          .select('id,title,price,currency,status')
          .eq('slug', slug)
          .eq('status', 'published')
          .maybeSingle();
        if (!active) return;
        if (error) throw error;
        setCourse(data as Course | null);
      } catch {
        if (active) setMessage('Course details could not be loaded. Please refresh and try again.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [slug]);

  async function createOrder(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !course || busy) return;
    if (!availableMethods.includes(method)) { setMessage('No payment method is currently configured. Please contact MÉZORIA support before enrolling.'); return; }
    setBusy(true);
    setMessage('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in before enrolling.');

      // Referral codes are optional; unavailable browser storage must not block checkout.
      let referralCode = '', campaignCode = '', visitorId = '';
      try {
        visitorId = window.localStorage.getItem('mezoria_affiliate_visitor_id') || '';
        const capturedAt = Number(window.localStorage.getItem('mezoria_referral_captured_at') || 0);
        if (capturedAt > 0 && Date.now() - capturedAt < 30 * 24 * 60 * 60 * 1000) {
          referralCode = window.localStorage.getItem('mezoria_referral_code')?.trim() || '';
          campaignCode = window.localStorage.getItem('mezoria_affiliate_campaign_code')?.trim() || '';
        } else {
          window.localStorage.removeItem('mezoria_referral_code');
          window.localStorage.removeItem('mezoria_affiliate_campaign_code');
          window.localStorage.removeItem('mezoria_referral_captured_at');
        }
      } catch { /* Private browsing or storage restrictions: continue without referral attribution. */ }
      const { data, error } = await supabase.functions.invoke('create-course-order', {
        body: { course_id: course.id, payment_method: method, country_code: 'PK', referral_code: referralCode, campaign_code: campaignCode, visitor_id: visitorId },
      });
      if (error || data?.error) throw new Error(error?.message || data.error || 'Could not create course order.');
      if (!data?.order_id) throw new Error('The order service returned no order ID. Please contact MÉZORIA support before retrying.');
      setOrderId(data.order_id);
      const actualMethod = typeof data.payment_method === 'string' ? data.payment_method : method;
      setMethod(actualMethod);
      const confirmedTotal = Number(data.total);
      const confirmedCurrency = typeof data.currency === 'string' ? data.currency.toUpperCase() : 'PKR';
      if (Number.isFinite(confirmedTotal) && confirmedTotal > 0 && confirmedCurrency === 'PKR') {
        setOrderTotal(confirmedTotal);
        setOrderCurrency(confirmedCurrency);
      } else {
        setOrderTotal(null);
        setMessage('Your order was created, but the payment amount could not be confirmed. Check My Orders before paying or contact MÉZORIA support.');
        return;
      }
      setInstructions(data.payment_instructions || 'Follow the payment instructions from MÉZORIA support.');
      setMessage('Order created. Complete payment, then submit your proof below.');
    } catch {
      setMessage('Could not create course order. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submitProof(e: FormEvent) {
    e.preventDefault();
    const client = supabase;
    if (!client || !orderId || !file || orderTotal === null || busy) return;
    if (!allowedProofTypes.includes(file.type)) { setMessage('Upload a PNG, JPG, WEBP or PDF payment proof.'); return; }
    if (file.size <= 0 || file.size > maxProofBytes) { setMessage('Payment proof must be greater than 0 bytes and 10 MB or smaller.'); return; }
    if (reference.trim().length < 4 || reference.trim().length > 120) { setMessage('Enter a transaction reference between 4 and 120 characters.'); return; }

    setBusy(true);
    setMessage('');
    let uploadedPath: string | null = null;
    let submissionRequestStarted = false;
    try {
      const [{ data: { user }, error: userError }, { data: { session }, error: sessionError }] = await Promise.all([
        client.auth.getUser(),
        client.auth.getSession(),
      ]);
      if (userError || sessionError || !user || !session?.access_token) throw new Error('Please sign in again.');

      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = user.id + '/' + orderId + '/' + crypto.randomUUID() + '.' + ext;
      const upload = await client.storage.from('payment-proofs').upload(path, file, { upsert: false, contentType: file.type });
      if (upload.error) throw upload.error;
      uploadedPath = path;

      submissionRequestStarted = true;
      const { data, error } = await client.functions.invoke('submit-payment-proof', {
        body: { order_id: orderId, proof_path: path, reference: reference.trim() },
      });
      if (error || data?.error) throw new Error(error?.message || data.error || 'Could not submit payment proof.');
      uploadedPath = null;
      setMessage('Payment proof submitted. Course access will appear in My Learning only after admin verifies your payment.');
      setProofSubmitted(true);
      setFile(null);
      setReference('');
    } catch {
      if (uploadedPath && !submissionRequestStarted) {
        try {
          const cleanup = await client.storage.from('payment-proofs').remove([uploadedPath]);
          if (cleanup.error) console.warn('Could not clean up an unsubmitted academy payment proof upload.');
        } catch {
          console.warn('Could not clean up an unsubmitted academy payment proof upload.');
        }
      } else if (uploadedPath && submissionRequestStarted) {
        console.warn('Academy payment proof submission outcome is uncertain; keeping the private file for safe admin reconciliation.');
      }
      setMessage('Could not submit payment proof. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <section className="content-section"><p role="status" aria-live="polite">Loading course…</p></section>;
  if (!course) return <section className="content-section"><div className="glass-panel info-panel"><p role="alert">{message || 'This course is not currently available.'}</p><Link to="/academy">Back to Academy</Link></div></section>;

  return <>
    <section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · ENROLMENT</span><h1>Join {course.title}.</h1><p>Manual payment verification. Your course access is activated only after approval. Pakistan payment methods are currently supported; contact MÉZORIA for international enrolment.</p></section>
    <section className="content-section"><div className="glass-panel form-panel">
      <h2>{course.title}</h2><p>Course fee: <strong>{money(Number(course.price || 0), course.currency || 'PKR')}</strong></p>
      {!orderId ? <form onSubmit={createOrder}>
        <label>Payment method<select value={method} onChange={e => setMethod(e.target.value)} disabled={availableMethods.length === 0}>{availableMethods.map(value => <option key={value} value={value}>{value === "jazzcash" ? "JazzCash" : value === "easypaisa" ? "Easypaisa" : "Bank transfer"}</option>)}</select></label>{availableMethods.length === 0 && <p role="status">No payment method is currently configured for course enrolment. Please contact MÉZORIA support.</p>}
        <button className="pill-button" disabled={busy || availableMethods.length === 0 || !availableMethods.includes(method)}>{busy ? 'Creating order…' : 'Create enrolment order'}</button>
      </form> : proofSubmitted ? <div className="notice" role="status"><strong>Payment proof received.</strong><p><strong>Order reference:</strong> {orderId}</p><p><strong>Course:</strong> {course.title}</p><p><strong>Order total:</strong> {orderTotal === null ? 'Awaiting confirmation' : money(orderTotal, orderCurrency)}</p><p><strong>Payment method:</strong> {method === 'jazzcash' ? 'JazzCash' : method === 'easypaisa' ? 'Easypaisa' : 'Bank transfer'}</p><p>Your course access will appear in My Learning after admin verification.</p><Link to="/orders">View order status</Link></div> : <form onSubmit={submitProof}>
        <div className="notice"><strong>Order:</strong> {orderId}<p><strong>Amount to pay:</strong> {orderTotal === null ? "Awaiting confirmation" : money(orderTotal, orderCurrency)}</p><p>{instructions}</p></div>
        <label>Transaction/reference number<input required minLength={4} maxLength={120} autoComplete="off" value={reference} onChange={e => setReference(e.target.value)} placeholder="Payment transaction ID"/></label>
        <label>Payment proof<input required type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={e => {
          const selected = e.target.files?.[0] || null;
          // Keep the File in React state while allowing the same file to be selected again later.
          e.target.value = '';
          if (selected && (!allowedProofTypes.includes(selected.type) || selected.size <= 0 || selected.size > maxProofBytes)) {
            setFile(null);
            setMessage('Choose a PNG, JPG, WEBP or PDF file greater than 0 bytes and up to 10 MB.');
            e.target.value = '';
            return;
          }
          setFile(selected);
          setMessage('');
        }}/></label>
        <button className="pill-button" disabled={busy || orderTotal === null || !file || reference.trim().length < 4 || reference.trim().length > 120}>{busy ? 'Submitting…' : 'Submit payment proof'}</button>
      </form>}
      {message && <div className="notice" role="status" aria-live="polite">{message}</div>}
      <p><Link to="/academy">Back to Academy</Link> · <Link to="/dashboard">My dashboard</Link></p>
    </div></section>
  </>;
}

import { useEffect, useMemo, useState } from 'react';
import { Search, Mail, RefreshCw, Archive, CheckCheck, UserRound, Save } from 'lucide-react';
import { supabase } from '../../config/supabase';

type Message = {
  id: string; name: string; email: string; subject: string | null; message: string;
  status: string; project_stage: string; assigned_to: string | null;
  quoted_amount: number | null; quoted_currency: string; target_delivery_date: string | null;
  internal_notes: string | null; created_at: string; affiliate_id?: string | null; service_paid_at?: string | null; service_invoice_reference?: string | null; service_payment_reference?: string | null; service_refunded_at?: string | null; service_refund_reference?: string | null;
};
type InboxFilter = 'all' | 'new' | 'read' | 'replied' | 'archived';
type ProjectStage = 'new' | 'reviewing' | 'quoted' | 'accepted' | 'in_progress' | 'completed' | 'rejected';

const stages: ProjectStage[] = ['new', 'reviewing', 'quoted', 'accepted', 'in_progress', 'completed', 'rejected'];
const stageLabel = (stage: string) => stage.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const normaliseStage = (stage: string): ProjectStage => {
  if (stages.includes(stage as ProjectStage)) return stage as ProjectStage;
  if (['discovery', 'review', 'revision', 'on_hold', 'inquiry'].includes(stage)) return 'reviewing';
  if (['proposal_sent'].includes(stage)) return 'quoted';
  if (['approved'].includes(stage)) return 'accepted';
  if (['delivered'].includes(stage)) return 'completed';
  if (['declined'].includes(stage)) return 'rejected';
  return 'new';
};

export function ContactInbox() {
  const [rows, setRows] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [stageFilter, setStageFilter] = useState<'all' | ProjectStage>('all');
  const [query, setQuery] = useState('');
  const [adminId, setAdminId] = useState('');

  const load = async () => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    setLoading(true);
    const [{ data, error: loadError }, { data: { user } }] = await Promise.all([
      supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
      supabase.auth.getUser(),
    ]);
    if (loadError) setError(loadError.message);
    else { setError(''); setRows((data || []) as Message[]); }
    setAdminId(user?.id || '');
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const update = async (id: string, patch: Partial<Message>) => {
    if (!supabase) return;
    setBusy(id); setError('');
    const { data, error: updateError } = await supabase.from('contact_messages')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id).select('*').maybeSingle();
    if (updateError) setError('Could not save this enquiry: ' + updateError.message);
    else if (data) setRows(current => current.map(row => row.id === id ? data as Message : row));
    else setError('No record was updated. Check your administrator access and refresh.');
    setBusy('');
  };

  const counts = useMemo(() => ({
    all: rows.length,
    new: rows.filter(row => row.status === 'new').length,
    read: rows.filter(row => row.status === 'read').length,
    replied: rows.filter(row => row.status === 'replied').length,
    archived: rows.filter(row => row.status === 'archived').length,
  }), [rows]);

  const stageCounts = useMemo(() => stages.reduce((result, stage) => {
    result[stage] = rows.filter(row => normaliseStage(row.project_stage) === stage).length;
    return result;
  }, {} as Record<ProjectStage, number>), [rows]);

  const visible = rows.filter(row =>
    (filter === 'all' || row.status === filter) &&
    (stageFilter === 'all' || normaliseStage(row.project_stage) === stageFilter) &&
    [row.name, row.email, row.subject, row.message].join(' ').toLowerCase().includes(query.toLowerCase())
  );

  const assignToMe = (row: Message) => update(row.id, { assigned_to: row.assigned_to === adminId ? null : adminId });

  const recordAffiliateServicePayment = async (row: Message) => {
    if (!supabase || !row.affiliate_id || busy) return;
    const reconcile = Boolean(row.service_paid_at);
    const invoiceReference = reconcile
      ? String(row.service_invoice_reference || '').trim()
      : (window.prompt('Enter the approved service invoice reference:')?.trim() || '');
    const paymentReference = reconcile
      ? String(row.service_payment_reference || '').trim()
      : (window.prompt('Enter the verified received-payment transaction reference:')?.trim() || '');
    if (invoiceReference.length < 3 || invoiceReference.length > 120) { setError('A saved valid invoice reference is required before service commission reconciliation.'); return; }
    if (paymentReference.length < 4 || paymentReference.length > 120) { setError('A saved verified payment reference is required before service commission reconciliation.'); return; }
    const confirmation = reconcile
      ? 'Retry reconciliation of the already-verified paid service referral and any missing commission? No new payment will be recorded.'
      : 'Confirm that the accepted service invoice has been fully paid and the funds have actually arrived? This will create a pending affiliate commission.';
    if (!window.confirm(confirmation)) return;
    setBusy(row.id); setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-record-affiliate-service-payment', {
        body: { enquiry_id: row.id, invoice_reference: invoiceReference, payment_reference: paymentReference, payment_confirmed: true },
      });
      if (invokeError || data?.error) throw new Error(invokeError?.message || data?.error || 'Service payment could not be verified.');
      await load();
    } catch (cause) {
      await load();
      setError(cause instanceof Error ? cause.message : 'Service payment could not be verified.');
    } finally { setBusy(''); }
  };
  const recordAffiliateServiceRefund = async (row: Message) => {
    if (!supabase || !row.affiliate_id || !row.service_paid_at || row.service_refunded_at || busy) return;
    const refundReference = window.prompt('Enter the verified full-refund transaction reference:')?.trim() || '';
    if (refundReference.length < 4 || refundReference.length > 120) { setError('Enter a valid refund reference (4–120 characters).'); return; }
    const reason = window.prompt('Why was the full service payment refunded? (10–500 characters)')?.trim() || '';
    if (reason.length < 10 || reason.length > 500) { setError('Enter a refund reason (10–500 characters).'); return; }
    if (!window.confirm('Confirm the FULL customer refund has already been sent and received/verified? This records the refund and reverses or flags its affiliate commission.')) return;
    setBusy(row.id); setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-record-affiliate-service-refund', {
        body: { enquiry_id: row.id, refund_reference: refundReference, reason, refund_confirmed: true },
      });
      if (invokeError || data?.error) throw new Error(invokeError?.message || data?.error || 'Service refund could not be recorded.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Service refund could not be recorded.');
    } finally { setBusy(''); }
  };

  return <section className="admin-module service-inquiry-manager admin-contact-inbox">
    <div className="admin-section-heading">
      <div><span className="blog-kicker">STUDIO OPERATIONS</span><h2>Service operations</h2>
        <p>Manage incoming briefs, quotations, project delivery and customer replies.</p></div>
      <button type="button" className="small-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> {loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>

    <div className="service-inquiry-stats">
      {(['all', 'new', 'read', 'replied', 'archived'] as InboxFilter[]).map(key =>
        <button type="button" key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
          <span>{key === 'all' ? 'All enquiries' : stageLabel(key)}</span><strong>{counts[key]}</strong>
        </button>)}
    </div>

    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '14px 0' }}>
      <button type="button" className={'small-button' + (stageFilter === 'all' ? ' active' : '')} onClick={() => setStageFilter('all')}>All project stages ({rows.length})</button>
      {stages.map(stage => <button type="button" key={stage} className={'small-button' + (stageFilter === stage ? ' active' : '')}
        onClick={() => setStageFilter(stage)}>{stageLabel(stage)} ({stageCounts[stage]})</button>)}
    </div>

    <label className="service-inquiry-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, email or project brief…"/></label>
    {error && <p role="alert" className="notice">{error}</p>}
    {loading ? <p>Loading service enquiries…</p> : visible.length ? visible.map(row => {
      const stage = normaliseStage(row.project_stage);
      const replySubject = 'Re: ' + (row.subject || 'MÉZORIA service enquiry');
      const replyBody = 'Hello ' + row.name + ',\n\nThank you for contacting MÉZORIA.\n\n';
      return <article className="order-card service-inquiry-card" key={row.id}>
        <div className="service-inquiry-card-main">
          <div className="service-inquiry-card-heading"><strong>{row.subject || 'General enquiry'}</strong>
            <span className={'service-inquiry-status status-' + row.status}>{stageLabel(stage)}</span></div>
          <p>{row.name} · <a href={'mailto:' + encodeURIComponent(row.email)}>{row.email}</a></p>
          <p className="service-inquiry-message">{row.message}</p>
          <div className="admin-actions">
            <label>Project lifecycle
              <select value={stage} disabled={busy === row.id} onChange={event => void update(row.id, { project_stage: event.target.value })}>
                {stages.map(value => <option key={value} value={value}>{stageLabel(value)}</option>)}
              </select>
            </label>
            <label>Quote amount
              <input aria-label="Project quote amount" type="number" min="0" step="0.01" defaultValue={row.quoted_amount ?? ''}
                disabled={busy === row.id} onBlur={event => {
                  const raw = event.target.value;
                  const amount = raw === '' ? null : Number(raw);
                  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) { setError('Enter a valid non-negative quote amount.'); return; }
                  if (amount !== row.quoted_amount) void update(row.id, { quoted_amount: amount });
                }}/>
            </label>
            <label>Currency
              <select value={row.quoted_currency || 'PKR'} disabled={busy === row.id}
                onChange={event => void update(row.id, { quoted_currency: event.target.value })}>
                <option>PKR</option><option>USD</option><option>GBP</option><option>EUR</option>
              </select>
            </label>
            <label>Target delivery
              <input type="date" value={row.target_delivery_date || ''} disabled={busy === row.id}
                onChange={event => void update(row.id, { target_delivery_date: event.target.value || null })}/>
            </label>
            <label>Internal project notes
              <textarea rows={2} defaultValue={row.internal_notes || ''} disabled={busy === row.id}
                onBlur={event => { if (event.target.value !== (row.internal_notes || '')) void update(row.id, { internal_notes: event.target.value }); }}/>
            </label>
          </div>
          {row.affiliate_id && <div className="notice" role="status">
            <strong>Affiliate referral attached.</strong> {row.service_paid_at ? 'Payment verified on ' + new Date(row.service_paid_at).toLocaleDateString() + '. You can retry commission reconciliation if needed.' : stage === 'accepted' ? 'After confirming the invoice is fully paid, record the service conversion here.' : 'Commission remains disabled until the proposal is accepted and payment is verified.'}
            {!row.service_paid_at && stage === 'accepted' && <button type="button" className="small-button" disabled={busy === row.id} onClick={() => void recordAffiliateServicePayment(row)}>Verify paid service & create commission</button>}
            {row.service_paid_at && !row.service_refunded_at && <button type="button" className="small-button" disabled={busy === row.id} onClick={() => void recordAffiliateServicePayment(row)}>Reconcile paid service commission</button>}
            {row.service_paid_at && !row.service_refunded_at && <button type="button" className="small-button" disabled={busy === row.id} onClick={() => void recordAffiliateServiceRefund(row)}>Record verified full refund</button>}
            {row.service_refunded_at && <strong>Full refund recorded · {row.service_refund_reference || 'Reference saved'} · {new Date(row.service_refunded_at).toLocaleDateString()}</strong>}
          </div>}
          <small>Received {new Date(row.created_at).toLocaleString()}</small>
        </div>
        <div className="admin-actions">
          <button type="button" className="small-button" disabled={!adminId || busy === row.id}
            onClick={() => void assignToMe(row)}><UserRound size={14}/>{row.assigned_to === adminId ? 'Unassign me' : 'Assign to me'}</button>
          <a className="small-button" href={'mailto:' + encodeURIComponent(row.email) + '?subject=' + encodeURIComponent(replySubject) + '&body=' + encodeURIComponent(replyBody)}>
            <Mail size={14}/> Open customer email
          </a>
          <select aria-label={'Update inbox status for ' + row.name} value={row.status} disabled={busy === row.id}
            onChange={event => void update(row.id, { status: event.target.value })}>
            <option value="new">New enquiry</option><option value="read">In review</option><option value="replied">Replied</option><option value="archived">Archived</option>
          </select>
          {row.status !== 'archived' && <button className="small-button" type="button" disabled={busy === row.id}
            onClick={() => void update(row.id, { status: 'archived' })}><Archive size={13}/> Archive</button>}
          {row.status === 'replied' && <CheckCheck size={16} aria-label="Marked replied"/>}
          {busy === row.id && <span aria-live="polite"><Save size={13}/> Saving…</span>}
        </div>
      </article>;
    }) : <div className="service-inquiry-empty"><h3>No enquiries found</h3><p>Try another search or status filter.</p></div>}
  </section>;
}

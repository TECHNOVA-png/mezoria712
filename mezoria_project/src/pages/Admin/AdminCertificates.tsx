import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type Request = {
  id: string; user_id: string; course_id: string; enrollment_id: string;
  status: string; requested_at: string; admin_note: string | null; reviewed_at: string | null; reviewed_by: string | null;
  courses: { title: string } | null;
};
type Certificate = {
  id: string; user_id: string; course_id: string; certificate_code: string;
  issued_at: string; status: string; courses: { title: string } | null;
};

const PAGE_SIZE = 12;

export function AdminCertificates() {
  const [rows, setRows] = useState<Request[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [requestError, setRequestError] = useState('');
  const [certificateError, setCertificateError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [requestStatus, setRequestStatus] = useState('all');
  const [certificateStatus, setCertificateStatus] = useState('all');
  const [requestPage, setRequestPage] = useState(1);
  const [certificatePage, setCertificatePage] = useState(1);

  async function load() {
    if (!supabase) { setMessage('Supabase is not configured.'); setLoading(false); return; }
    setLoading(true);
    const [requests, issued] = await Promise.all([
      supabase.from('course_certificate_requests')
        .select('id,user_id,course_id,enrollment_id,status,requested_at,admin_note,reviewed_at,reviewed_by,courses(title)')
        .order('requested_at', { ascending: false }),
      supabase.from('course_certificates')
        .select('id,user_id,course_id,certificate_code,issued_at,status,courses(title)')
        .order('issued_at', { ascending: false }),
    ]);
    setRequestError(requests.error?.message || '');
    setCertificateError(issued.error?.message || '');
    if (!requests.error) setRows((requests.data || []) as unknown as Request[]);
    if (!issued.error) setCertificates((issued.data || []) as unknown as Certificate[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredRequests = useMemo(() => rows.filter((r) => {
    const matchesStatus = requestStatus === 'all' || r.status === requestStatus;
    const matchesQuery = !normalizedQuery ||
      [r.user_id, r.id, r.course_id, r.courses?.title || '', r.status]
        .some((value) => value.toLowerCase().includes(normalizedQuery));
    return matchesStatus && matchesQuery;
  }), [rows, requestStatus, normalizedQuery]);

  const filteredCertificates = useMemo(() => certificates.filter((c) => {
    const matchesStatus = certificateStatus === 'all' || c.status === certificateStatus;
    const matchesQuery = !normalizedQuery ||
      [c.user_id, c.id, c.course_id, c.certificate_code, c.courses?.title || '', c.status]
        .some((value) => value.toLowerCase().includes(normalizedQuery));
    return matchesStatus && matchesQuery;
  }), [certificates, certificateStatus, normalizedQuery]);

  const requestPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE));
  const certificatePages = Math.max(1, Math.ceil(filteredCertificates.length / PAGE_SIZE));
  const visibleRequests = filteredRequests.slice((requestPage - 1) * PAGE_SIZE, requestPage * PAGE_SIZE);
  const visibleCertificates = filteredCertificates.slice((certificatePage - 1) * PAGE_SIZE, certificatePage * PAGE_SIZE);
  const pendingCount = rows.filter((r) => r.status === 'pending').length;
  const approvedCount = rows.filter((r) => r.status === 'approved').length;
  const rejectedCount = rows.filter((r) => r.status === 'rejected').length;
  const issuedCount = certificates.filter((c) => c.status === 'issued').length;
  const revokedCount = certificates.filter((c) => c.status === 'revoked').length;

  async function review(row: Request, decision: 'approved' | 'rejected') {
    if (!supabase || busy) return;
    if (decision === 'approved' && !window.confirm('Verify course completion and issue this certificate?')) return;
    setBusy(row.id); setMessage('');
    const { data, error } = await supabase.rpc('admin_review_course_certificate', {
      p_request_id: row.id, p_decision: decision,
    });
    setBusy(null);
    if (error) { setMessage(error.message); return; }
    setMessage(decision === 'approved' ? 'Certificate issued: ' + data.certificate_code : 'Certificate request rejected.');
    await load();
  }

  async function revoke(row: Certificate) {
    if (!supabase || busy || !window.confirm('Revoke certificate ' + row.certificate_code + '?')) return;
    setBusy(row.id); setMessage('');
    const { error } = await supabase.rpc('admin_revoke_course_certificate', { p_certificate_id: row.id });
    setBusy(null);
    if (error) setMessage(error.message);
    else { setMessage('Certificate revoked.'); await load(); }
  }

  return (
    <section className="admin-module">
      <div className="admin-module-header">
        <div><h2>Certificate centre</h2><p>Review completion requests, issue verified certificates and manage their status.</p></div>
        <button className="small-button" onClick={() => void load()} disabled={loading}>Refresh</button>
      </div>
      {message && <p role="status">{message}</p>}
      {requestError && <p role="alert">Certificate requests could not be loaded: {requestError}</p>}
      {certificateError && <p role="alert">Issued certificates could not be loaded: {certificateError}</p>}
      <div className="admin-stats-grid">
        <article className="stat-card"><span>Pending requests</span><strong>{requestError ? '—' : pendingCount}</strong></article>
        <article className="stat-card"><span>Approved requests</span><strong>{requestError ? '—' : approvedCount}</strong></article>
        <article className="stat-card"><span>Rejected requests</span><strong>{requestError ? '—' : rejectedCount}</strong></article>
        <article className="stat-card"><span>Certificates issued</span><strong>{certificateError ? '—' : issuedCount}</strong></article>
        <article className="stat-card"><span>Certificates revoked</span><strong>{certificateError ? '—' : revokedCount}</strong></article>
      </div>
      <label className="admin-search"><span>Search student, course, request ID or certificate code</span>
        <input value={query} onChange={(event) => { setQuery(event.target.value); setRequestPage(1); setCertificatePage(1); }} placeholder="Search records..." />
      </label>
      <h3>Certificate requests</h3>
      <div className="admin-filter-row">
        <label>Status <select value={requestStatus} onChange={(event) => { setRequestStatus(event.target.value); setRequestPage(1); }}>
          <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
        </select></label>
        <span>{filteredRequests.length} matching requests</span>
      </div>
      {loading ? <p>Loading certificate records...</p> : requestError ? <p>Request list is unavailable. Use Refresh to try again.</p> : visibleRequests.length ? visibleRequests.map((r) => (
        <article className="order-card" key={r.id}>
          <div><strong>{r.courses?.title || 'Course certificate'}</strong>
            <p>{r.status} · {new Date(r.requested_at).toLocaleString()}</p>
            <small>Student: {r.user_id} · Request: {r.id}</small>
            {r.admin_note && <p>Admin note: {r.admin_note}</p>}
            {r.reviewed_at && <small>Reviewed {new Date(r.reviewed_at).toLocaleString()}{r.reviewed_by ? ' · Admin: ' + r.reviewed_by : ''}</small>}
          </div>
          {r.status === 'pending' && <div className="admin-actions">
            <button className="small-button" disabled={busy === r.id || busy !== null} onClick={() => void review(r, 'approved')}>{busy === r.id ? 'Processing...' : 'Approve & issue'}</button>
            <button className="small-button" disabled={busy === r.id || busy !== null} onClick={() => void review(r, 'rejected')}>Reject</button>
          </div>}
        </article>
      )) : <p>No matching certificate requests.</p>}
      {filteredRequests.length > PAGE_SIZE && <div className="admin-pagination">
        <button className="small-button" disabled={requestPage <= 1} onClick={() => setRequestPage((p) => p - 1)}>Previous</button>
        <span>Page {requestPage} of {requestPages}</span>
        <button className="small-button" disabled={requestPage >= requestPages} onClick={() => setRequestPage((p) => p + 1)}>Next</button>
      </div>}
      <h3>Issued certificates</h3>
      <div className="admin-filter-row">
        <label>Status <select value={certificateStatus} onChange={(event) => { setCertificateStatus(event.target.value); setCertificatePage(1); }}>
          <option value="all">All statuses</option><option value="issued">Issued</option><option value="revoked">Revoked</option>
        </select></label>
        <span>{filteredCertificates.length} matching certificates</span>
      </div>
      {loading ? <p>Loading certificate records...</p> : certificateError ? <p>Issued certificate list is unavailable. Use Refresh to try again.</p> : visibleCertificates.length ? visibleCertificates.map((c) => (
        <article className="order-card" key={c.id}>
          <div><strong>{c.courses?.title || 'MÉZORIA course'}</strong>
            <p>{c.certificate_code} · {c.status} · {new Date(c.issued_at).toLocaleDateString()}</p>
            <small>Student: {c.user_id}</small>
            <p><a href={'/certificate/' + encodeURIComponent(c.certificate_code)} target="_blank" rel="noreferrer">Open verification page ↗</a></p>
          </div>
          {c.status === 'issued' && <button className="small-button" disabled={busy !== null} onClick={() => void revoke(c)}>Revoke</button>}
        </article>
      )) : <p>No matching issued certificates.</p>}
      {filteredCertificates.length > PAGE_SIZE && <div className="admin-pagination">
        <button className="small-button" disabled={certificatePage <= 1} onClick={() => setCertificatePage((p) => p - 1)}>Previous</button>
        <span>Page {certificatePage} of {certificatePages}</span>
        <button className="small-button" disabled={certificatePage >= certificatePages} onClick={() => setCertificatePage((p) => p + 1)}>Next</button>
      </div>}
    </section>
  );
}

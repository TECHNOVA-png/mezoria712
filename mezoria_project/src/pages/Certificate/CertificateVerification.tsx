import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { createCertificatePdf } from '../../lib/certificatePdf';

type RecordData = {
  valid: boolean;
  status: string;
  certificate_code: string;
  course_title: string;
  student_name: string;
  issued_at: string;
  revoked_at?: string | null;
  message: string;
};

function openCertificateDownload(url: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export default function CertificateVerification() {
  const { code = '' } = useParams();
  const [record, setRecord] = useState<RecordData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signature, setSignature] = useState('');
  const [founder, setFounder] = useState('MÉZORIA Founder');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [archiveExists, setArchiveExists] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveDownloading, setArchiveDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!supabase) return () => { active = false; };
    void supabase.from('site_settings').select('value')
      .eq('key', 'certificate_branding').maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        const value = data?.value as { founder_signature_url?: string; founder_name?: string } | null;
        if (value?.founder_signature_url) setSignature(value.founder_signature_url);
        if (value?.founder_name) setFounder(value.founder_name);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setRecord(null);
      const normalizedCode = code.trim().toUpperCase();
      if (!/^MZ-CERT-[A-F0-9]{12}$/.test(normalizedCode)) {
        setRecord({
          valid: false, status: 'not_found', certificate_code: normalizedCode,
          course_title: '', student_name: '', issued_at: '', message: 'No certificate was found for this ID.',
        });
        setLoading(false);
        return;
      }
      try {
        const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
        if (!base) throw new Error('Certificate verification is temporarily unavailable.');
        const response = await fetch(
          new URL('/functions/v1/verify-course-certificate', base).toString() + '?code=' + encodeURIComponent(normalizedCode),
          { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' },
        );
        const data = await response.json() as RecordData & { error?: string };
        if (!response.ok && response.status !== 404) {
          throw new Error('Certificate verification is temporarily unavailable.');
        }
        if (active) setRecord(data);
      } catch {
        if (active) setError('We could not reach the certificate register. Please try again shortly.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [code]);

  useEffect(() => {
    let active = true;
    async function checkArchive() {
      setArchiveExists(false);
      setIsSignedIn(false);
      if (!supabase || !record?.valid || !record.certificate_code) return;
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (!active || authError || !authData.user) return;
        setIsSignedIn(true);
        const { data, error } = await supabase.functions.invoke('archive-course-certificate', {
          body: { action: 'download', certificate_code: record.certificate_code },
        });
        if (active) setArchiveExists(!error && Boolean(data?.success && data?.signed_url));
      } catch {
        if (active) setArchiveExists(false);
      }
    }
    void checkArchive();
    return () => { active = false; };
  }, [record?.valid, record?.certificate_code]);

  const verifyUrl = typeof window !== 'undefined'
    ? window.location.origin + '/certificate/' + encodeURIComponent(code)
    : '';
  const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=' + encodeURIComponent(verifyUrl);

  async function handleDownloadPdf() {
    if (!record?.valid || downloading) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const pdf = await createCertificatePdf({ studentName: record.student_name, courseTitle: record.course_title, certificateCode: record.certificate_code, issuedAt: record.issued_at, founderName: founder, verificationUrl: verifyUrl });
      const objectUrl = URL.createObjectURL(pdf);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `MEZORIA-Certificate-${record.certificate_code}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      setDownloadError('The PDF could not be generated. Please try again or use Print / Save as PDF.');
    } finally {
      setDownloading(false);
    }
  }

  async function handleArchivePdf() {
    if (!supabase || !record?.valid || archiving) return;
    setArchiving(true);
    setDownloadError('');
    try {
      const pdf = await createCertificatePdf({
        studentName: record.student_name,
        courseTitle: record.course_title,
        certificateCode: record.certificate_code,
        issuedAt: record.issued_at,
        founderName: founder,
        verificationUrl: verifyUrl,
      });
      const form = new FormData();
      form.append('action', 'archive');
      form.append('certificate_code', record.certificate_code);
      form.append('file', new File([pdf], `MEZORIA-Certificate-${record.certificate_code}.pdf`, { type: 'application/pdf' }));
      const { data, error } = await supabase.functions.invoke('archive-course-certificate', { body: form });
      if (error) throw error;
      if (!data?.success || !data?.signed_url) throw new Error(data?.error || 'The PDF could not be saved to your archive.');
      setArchiveExists(true);
      openCertificateDownload(data.signed_url);
    } catch {
      setDownloadError('The private certificate archive is not ready or the save failed. Please try again later.');
    } finally {
      setArchiving(false);
    }
  }

  async function handleDownloadArchivedPdf() {
    if (!supabase || !record?.valid || archiveDownloading) return;
    setArchiveDownloading(true);
    setDownloadError('');
    try {
      const { data, error } = await supabase.functions.invoke('archive-course-certificate', {
        body: { action: 'download', certificate_code: record.certificate_code },
      });
      if (error || !data?.signed_url) throw error || new Error('No archived PDF found.');
      openCertificateDownload(data.signed_url);
    } catch {
      setDownloadError('The saved PDF could not be retrieved. Please try again later.');
    } finally {
      setArchiveDownloading(false);
    }
  }

  if (loading) return <main className="content-section"><p>Verifying certificate…</p></main>;
  if (error) return <main className="content-section"><div className="glass-panel info-panel">
    <h1>Verification unavailable</h1><p>{error}</p>
    <button className="pill-button" onClick={() => window.location.reload()}>Try again</button>
    <Link className="pill-button" to="/">Back to MÉZORIA</Link>
  </div></main>;

  if (!record?.valid) {
    const revoked = record?.status === 'revoked';
    return <main className="content-section"><div className="glass-panel info-panel certificate-invalid">
      <span className="eyebrow">MÉZORIA / CERTIFICATE CHECK</span>
      <h1>{revoked ? 'Certificate revoked' : 'Certificate not found'}</h1>
      <p>{record?.message || 'No certificate was found for this ID.'}</p>
      {record?.certificate_code && <p>Reference: {record.certificate_code}</p>}
      {revoked && record.revoked_at && <p>Revocation date: {new Date(record.revoked_at).toLocaleDateString()}</p>}
      <p>This record is not a valid active MÉZORIA certificate.</p>
      <Link className="pill-button" to="/">Back to MÉZORIA</Link>
    </div></main>;
  }

  return <main className="content-section certificate-page">
    <div className="certificate-toolbar">
      <span className="eyebrow">OFFICIAL MÉZORIA CREDENTIAL</span>
      <div className="certificate-download-actions no-print"><button className="pill-button" onClick={() => void handleDownloadPdf()} disabled={downloading}>{downloading ? "Preparing PDF…" : "Download PDF"}</button>{isSignedIn && <>{!archiveExists && <button className="pill-button" onClick={() => void handleArchivePdf()} disabled={archiving}>{archiving ? 'Saving secure PDF…' : 'Save to my archive'}</button>}{archiveExists && <button className="pill-button" onClick={() => void handleDownloadArchivedPdf()} disabled={archiveDownloading}>{archiveDownloading ? 'Preparing saved PDF…' : 'Download saved PDF'}</button>}</>}<button className="pill-button" onClick={() => window.print()}>Print certificate</button></div>
    </div>
    <article className="certificate-paper">
      <div className="certificate-inner">
        <div className="certificate-brand">MÉZORIA</div>
        <p className="certificate-kicker">CERTIFICATE OF COMPLETION</p>
        <h1>Certificate</h1>
        <p className="certificate-intro">This certificate is proudly presented to</p>
        <h2>{record.student_name || 'MÉZORIA Learner'}</h2>
        <p className="certificate-intro">for successfully completing the learning programme</p>
        <h3>{record.course_title}</h3>
        <p className="certificate-intro">Issued by MÉZORIA Academy</p>
        <div className="certificate-bottom">
          <div className="certificate-signature">
            {signature
              ? <img src={signature} alt="Founder signature" referrerPolicy="no-referrer" style={{ maxWidth: 170, maxHeight: 55, objectFit: 'contain', display: 'block' }} />
              : <div style={{ height: 48, borderBottom: '1px solid #4B1024', width: 170 }} />}
            <strong>{founder}</strong><small>FOUNDER · MÉZORIA</small>
          </div>
          <div>
            <small>DATE ISSUED</small>
            <strong>{new Date(record.issued_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</strong>
            <small>CERTIFICATE ID</small><strong>{record.certificate_code}</strong>
          </div>
          <div className="certificate-qr">
            <img src={qr} alt="QR code to verify this certificate" loading="lazy" referrerPolicy="no-referrer" />
            <small>SCAN TO VERIFY</small>
          </div>
        </div>
        <div className="certificate-footer">MÉZORIA · LEARN · CREATE · GROW</div>
      </div>
    </article>
    {downloadError && <p className="no-print" role="alert">{downloadError}</p>}
    <section className="certificate-verification">
      <span className="status-indicator">✓ VERIFIED &amp; VALID</span>
      <h2>Official certificate record</h2>
      <p>This certificate was issued by MÉZORIA and its current status was checked against the official certificate register.</p>
      <p><strong>Certificate ID:</strong> {record.certificate_code}</p>
      <p><strong>Course:</strong> {record.course_title}</p>
      <p><strong>Holder:</strong> {record.student_name}</p>
      <p><strong>Issued:</strong> {new Date(record.issued_at).toLocaleDateString()}</p>
    </section>
  </main>;
}

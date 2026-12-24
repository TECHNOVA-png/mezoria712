import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type RequestRow = { id: string; request_type: string; details: string; status: string; created_at: string };
const types = [{value:'access',label:'Access my data'},{value:'export',label:'Request a data copy'},{value:'correction',label:'Correct my information'},{value:'deletion',label:'Request account/data deletion'},{value:'other',label:'Other privacy question'}];

export default function PrivacyRequestPage() {
  const [user,setUser] = useState<{id:string;email?:string}|null>(null);
  const [loading,setLoading] = useState(true);
  const [kind,setKind] = useState('access');
  const [details,setDetails] = useState('');
  const [rows,setRows] = useState<RequestRow[]>([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');

  async function load(currentId?: string) {
    if (!supabase) { setMessage('Privacy requests are temporarily unavailable.'); setLoading(false); return; }
    const {data:{user:current},error:authError} = await supabase.auth.getUser();
    if (authError || !current) { setUser(null); setLoading(false); return; }
    setUser({id:current.id,email:current.email});
    const {data,error} = await supabase.from('privacy_requests').select('id,request_type,details,status,created_at').eq('user_id',currentId||current.id).order('created_at',{ascending:false}).limit(50);
    if (error) setMessage('Could not load your privacy requests. Please retry.');
    else setRows((data||[]) as RequestRow[]);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function submit(event:FormEvent) {
    event.preventDefault();
    if (!supabase || !user || details.trim().length < 10 || details.trim().length > 2000) return;
    setBusy(true); setMessage('');
    const {error} = await supabase.from('privacy_requests').insert({user_id:user.id,request_type:kind,details:details.trim()});
    if (error) setMessage('Your request could not be submitted. Please try again or contact support.');
    else { setDetails(''); setMessage('Your privacy request has been received. You can track its status below.'); await load(user.id); }
    setBusy(false);
  }

  if (loading) return <section className="content-section">Loading privacy request centre…</section>;
  if (!user) return <section className="content-section"><div className="glass-panel info-panel"><h1>Privacy request centre.</h1><p>Sign in to submit and track a request about your personal information.</p><Link className="pill-button" to="/login">Sign in</Link></div></section>;

  return <section className="content-section privacy-request-page">
    <span className="eyebrow">YOUR DATA · YOUR CHOICE</span><h1>Privacy request centre.</h1>
    <p>Submit a request to access, correct, export or ask us to delete your information. We may need to verify your identity and retain certain transaction records where the law requires it. Submitting a request does not instantly delete your account or records.</p>
    <form className="glass-panel form-panel" onSubmit={submit}>
      <label>What would you like to request?<select value={kind} onChange={e=>setKind(e.target.value)}>{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
      <label>Details<textarea required minLength={10} maxLength={2000} rows={5} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Tell us what information or action you are requesting. Do not include passwords, payment PINs or one-time codes."/></label>
      <button className="pill-button" disabled={busy || details.trim().length<10}>{busy?'Submitting…':'Submit privacy request'}</button>
      {message && <p role="status" aria-live="polite">{message}</p>}
    </form>
    <div className="privacy-request-history"><h2>Your requests</h2>{rows.length ? rows.map(row=><article className="glass-panel privacy-request-card" key={row.id}><div><strong>{types.find(t=>t.value===row.request_type)?.label||row.request_type}</strong><small>{new Date(row.created_at).toLocaleString()}</small></div><span className={'privacy-status status-'+row.status}>{row.status.replace('_',' ')}</span><p>{row.details}</p></article>) : <p>No privacy requests submitted yet.</p>}</div>
    <p><Link to="/settings">Account settings</Link> · <Link to="/privacy">Privacy policy</Link></p>
  </section>;
}

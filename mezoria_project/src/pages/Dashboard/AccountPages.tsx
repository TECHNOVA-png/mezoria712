import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type AccountUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };
function useAccountUser() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let alive = true;
    supabase.auth.getUser().then(({ data }) => { if (alive) { setUser(data.user as AccountUser | null); setLoading(false); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive) setUser(session?.user as AccountUser | null); });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  return { user, loading };
}

export function AccountProfile() {
  const { user, loading } = useAccountUser();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!supabase || !user) return;
    let alive = true;
    supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) setMessage(error.message);
      setName(data?.full_name || String(user.user_metadata?.full_name || ''));
      setPhone(data?.phone || '');
    });
    return () => { alive = false; };
  }, [user]);
  async function save(e: FormEvent) {
    e.preventDefault(); if (!supabase || !user) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null, updated_at: new Date().toISOString() }).eq('id', user.id);
    if (error) setMessage(error.message); else { await supabase.auth.updateUser({ data: { full_name: name.trim() } }); setMessage('Your profile has been updated.'); }
    setBusy(false);
  }
  if (loading) return <section className="content-section">Loading profile…</section>;
  if (!user) return <section className="content-section"><div className="glass-panel info-panel">Sign in to manage your profile. <Link to="/login">Sign in</Link></div></section>;
  return <section className="content-section" style={{ minHeight: '60vh' }}>
    <span className="eyebrow">YOUR MÉZORIA ACCOUNT</span><h1 style={{ color: '#4B1024' }}>Profile details.</h1><p>Keep your contact information up to date for orders, course access and support.</p>
    <form className="glass-panel form-panel" onSubmit={save}>
      <label>Full name<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email address<input value={user.email || ''} readOnly /></label>
      <label>Phone / WhatsApp<input maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Your contact number" /></label>
      <button className="pill-button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      {message && <p role="status" className="notice">{message}</p>}
    </form>
    <p><Link to="/dashboard">← Back to your dashboard</Link></p>
  </section>;
}

export function AccountSettings() {
  const { user, loading } = useAccountUser();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function updatePassword(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    if (password.length < 8) { setMessage('Use at least 8 characters for your new password.'); return; }
    if (password !== confirm) { setMessage('Passwords do not match.'); return; }
    setBusy(true); setMessage('');
    const { error } = await supabase.auth.updateUser({ password });
    setMessage(error ? error.message : 'Password updated successfully.');
    if (!error) { setPassword(''); setConfirm(''); }
    setBusy(false);
  }
  if (loading) return <section className="content-section">Loading account settings…</section>;
  if (!user) return <section className="content-section"><div className="glass-panel info-panel">Sign in to manage account security. <Link to="/login">Sign in</Link></div></section>;
  return <section className="content-section" style={{ minHeight: '60vh' }}>
    <span className="eyebrow">ACCOUNT & SECURITY</span><h1 style={{ color: '#4B1024' }}>Settings.</h1><p>Manage your sign-in security and account access.</p>
    <form className="glass-panel form-panel" onSubmit={updatePassword}>
      <h2>Change password</h2><p>Your new password must contain at least 8 characters.</p>
      <label>New password<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>Confirm new password<input required type="password" minLength={8} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
      <button className="pill-button" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
      {message && <p role="status" className="notice">{message}</p>}
    </form>
    <div className="glass-panel info-panel" style={{ marginTop: 16 }}><h2>Account information</h2><p>Signed in as <strong>{user.email}</strong>.</p><p>Want a copy of your information or need to request a correction or deletion?</p><Link className="pill-button" to="/privacy-request">Open Privacy Request Centre</Link><button className="small-button" type="button" onClick={() => void supabase?.auth.signOut()}>Sign out</button></div>
    <p><Link to="/dashboard">← Back to your dashboard</Link></p>
  </section>;
}

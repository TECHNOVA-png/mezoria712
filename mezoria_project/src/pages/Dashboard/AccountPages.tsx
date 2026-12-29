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
      if (error) setMessage('Your account details could not be loaded or saved. Please try again.');
      setName(data?.full_name || String(user.user_metadata?.full_name || ''));
      setPhone(data?.phone || '');
    });
    return () => { alive = false; };
  }, [user]);
  async function save(e: FormEvent) {
    e.preventDefault(); if (!supabase || !user) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null, updated_at: new Date().toISOString() }).eq('id', user.id);
    if (error) setMessage('Your account details could not be loaded or saved. Please try again.'); else { await supabase.auth.updateUser({ data: { full_name: name.trim() } }); setMessage('Your profile has been updated.'); }
    setBusy(false);
  }
  if (loading) return <section className="content-section">Loading profile…</section>;
  if (!user) return <section className="content-section"><div className="glass-panel info-panel">Sign in to manage your profile. <Link to="/login">Sign in</Link></div></section>;
  return <section className="content-section account-profile-page" style={{ minHeight: '60vh' }}>
    <div className="account-profile-heading"><div className="account-profile-avatar" aria-hidden="true">{(name.trim()||user.email||'M').slice(0,1).toUpperCase()}</div><div><span className="eyebrow">YOUR MÉZORIA ACCOUNT</span><h1 style={{ color: '#4B1024' }}>Your profile.</h1><p>Manage the details used for orders, learning access and support.</p></div></div>
    <form className="glass-panel form-panel account-profile-form" onSubmit={save}>
      <div className="account-profile-section-heading"><h2>Personal information</h2><span>ACCOUNT DETAILS</span></div>
      <label>Full name<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email address<input value={user.email || ''} readOnly /></label>
      <label>Phone / WhatsApp<input maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Your contact number" /></label>
      <button className="pill-button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      {message && <p role="status" className="notice">{message}</p>}
    </form>
    <nav className="account-profile-shortcuts" aria-label="Account shortcuts"><Link to="/orders">My orders ↗</Link><Link to="/membership">Membership ↗</Link><Link to="/notifications">Notifications ↗</Link><Link to="/settings">Account settings ↗</Link></nav>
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
    setMessage(error ? 'Your password could not be updated. Please try again.' : 'Password updated successfully.');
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
    <div className="glass-panel info-panel account-settings-links" style={{ marginTop: 16 }}><h2>Account & preferences</h2><p>Quick access to the parts of your account you may want to manage.</p><div className="account-settings-grid"><Link to="/profile">Personal profile <span>Edit your name and contact details</span></Link><Link to="/membership">Membership & subscriptions <span>View plans and access dates</span></Link><Link to="/notifications">Notifications <span>Order and account updates</span></Link><Link to="/privacy-request">Privacy centre <span>Request a copy or correction of your data</span></Link><Link to="/support">Help & support <span>Contact the MÉZORIA team</span></Link></div></div>
    <div className="glass-panel info-panel" style={{ marginTop: 16 }}><h2>Account information</h2><p>Signed in as <strong>{user.email}</strong>.</p><p>Want a copy of your information or need to request a correction or deletion?</p><Link className="pill-button" to="/privacy-request">Open Privacy Request Centre</Link><button className="small-button" type="button" onClick={() => void supabase?.auth.signOut()}>Sign out</button></div>
    <p><Link to="/dashboard">← Back to your dashboard</Link></p>
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

type Preferences = { essential: true; analytics: boolean; marketing: boolean; savedAt: string; version: 1 };
type ConsentEvent = { analytics: boolean; marketing: boolean; action: 'accepted'|'rejected'|'customized'|'withdrawn'; savedAt: string };
const KEY = 'mezoria_cookie_preferences_v1';
const HISTORY_KEY = 'mezoria_cookie_consent_history_v1';
const valid = (value: unknown): value is Preferences => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Preferences>;
  const age = typeof item.savedAt === 'string' ? Date.now() - new Date(item.savedAt).getTime() : Number.NaN;
  return item.version === 1 && item.essential === true && typeof item.analytics === 'boolean' && typeof item.marketing === 'boolean' && Number.isFinite(age) && age >= 0 && age < 180 * 86400000;
};

export default function CookieConsent() {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [history, setHistory] = useState<ConsentEvent[]>([]);
  const [visible, setVisible] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const dialogRef = useRef<HTMLElementTagNameMap['section']>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (valid(parsed)) { setPreferences(parsed); setAnalytics(parsed.analytics); setMarketing(parsed.marketing); }
        else window.localStorage.removeItem(KEY);
      } else setVisible(true);
      const savedHistory = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || '[]');
      if (Array.isArray(savedHistory)) setHistory(savedHistory.filter((entry): entry is ConsentEvent => !!entry && typeof entry.savedAt === 'string' && typeof entry.analytics === 'boolean' && typeof entry.marketing === 'boolean' && ['accepted','rejected','customized','withdrawn'].includes(entry.action)).slice(0,20));
    } catch { setVisible(true); }
  }, []);

  useEffect(() => {
    if (!visible) return;
    dialogRef.current?.querySelector<HTMLElement>('button:not([disabled]),a[href],input:not([disabled])')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled])'));
      if (!controls.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible, customizing, showHistory]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      try {
        const parsed: unknown = event.newValue ? JSON.parse(event.newValue) : null;
        if (valid(parsed)) { setPreferences(parsed); setAnalytics(parsed.analytics); setMarketing(parsed.marketing); setVisible(false); }
        else { setPreferences(null); setAnalytics(false); setMarketing(false); setVisible(true); }
      } catch { setPreferences(null); setVisible(true); }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function save(nextAnalytics: boolean, nextMarketing: boolean, action?: ConsentEvent['action']) {
    const next: Preferences = { essential: true, analytics: nextAnalytics, marketing: nextMarketing, savedAt: new Date().toISOString(), version: 1 };
    const eventAction = action || (nextAnalytics || nextMarketing ? 'customized' : 'rejected');
    const event: ConsentEvent = { analytics: nextAnalytics, marketing: nextMarketing, action: eventAction, savedAt: next.savedAt };
    const nextHistory = [event, ...history].slice(0,20);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
    } catch { /* Essential site use remains available if browser storage is blocked. */ }
    setPreferences(next); setHistory(nextHistory); setVisible(false); setCustomizing(false); setShowHistory(false);
    window.dispatchEvent(new CustomEvent('mezoria:cookie-preferences', { detail: next }));
    window.dispatchEvent(new CustomEvent('mezoria:cookie-consent-history', { detail: event }));
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function reopen() {
    setAnalytics(preferences?.analytics ?? false);
    setMarketing(preferences?.marketing ?? false);
    setCustomizing(true); setShowHistory(false); setVisible(true);
  }

  return <>
    <button ref={triggerRef} type="button" className="cookie-settings-footer cookie-settings-trigger" style={{ position: "static", display: "inline-flex", margin: "12px 0 0", padding: 0, border: 0, background: "transparent", color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit" }} onClick={reopen}>Cookie settings</button>
    {visible && <div className="cookie-consent-backdrop" role="presentation">
      <section ref={dialogRef} className="cookie-consent-panel" role="dialog" aria-modal="true" aria-labelledby="cookie-consent-title" aria-describedby="cookie-consent-description">
        <div className="cookie-consent-heading"><span className="eyebrow">YOUR PRIVACY · MÉZORIA</span><h2 id="cookie-consent-title">{showHistory ? 'Your consent history.' : customizing ? 'Your preferences.' : 'A little choice goes a long way.'}</h2></div>
        {showHistory ? <>
          <p id="cookie-consent-description">Recent choices saved in this browser only. Clearing browser storage also clears this local history.</p>
          {history.length ? <ol className="cookie-consent-history">{history.map((entry,index)=><li key={entry.savedAt+'-'+index}><strong>{entry.action.replace('_',' ')}</strong><small>{new Date(entry.savedAt).toLocaleString()} · Analytics {entry.analytics?'on':'off'} · Marketing {entry.marketing?'on':'off'}</small></li>)}</ol> : <p>No local consent history is available.</p>}
          <div className="cookie-consent-actions"><button type="button" className="cookie-button cookie-secondary" onClick={()=>setShowHistory(false)}>Back to preferences</button><button type="button" className="cookie-button cookie-primary" onClick={()=>save(false,false,'withdrawn')}>Withdraw optional consent</button></div>
        </> : <>
          <p id="cookie-consent-description">Essential browser storage keeps the website and account features working. Optional analytics and marketing preferences are off by default. You can change or withdraw your choice at any time.</p>
          <div className="cookie-preference-row"><div><strong>Essential</strong><small>Authentication, security and requested website features. Always active.</small></div><span className="cookie-always-on">Always on</span></div>
          {customizing && <>
            <label className="cookie-preference-row"><span><strong>Analytics</strong><small>Usage measurement. No analytics tags are enabled by this preference screen yet.</small></span><input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)}/></label>
            <label className="cookie-preference-row"><span><strong>Marketing</strong><small>Advertising and campaign measurement. No marketing pixels are enabled by this preference screen yet.</small></span><input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)}/></label>
          </>}
          <p className="cookie-policy-note">Read our <Link to="/cookies" onClick={() => setVisible(false)}>Cookie Policy</Link> and <Link to="/privacy" onClick={() => setVisible(false)}>Privacy Policy</Link>. Preferences are stored in this browser for up to 180 days.</p>
          <div className="cookie-consent-actions">
            {customizing ? <><button ref={firstActionRef} type="button" className="cookie-button cookie-secondary" onClick={() => save(false,false,'rejected')}>Reject optional</button><button type="button" className="cookie-button cookie-primary" onClick={() => save(analytics,marketing,'customized')}>Save choices</button></> : <>
              <button ref={firstActionRef} type="button" className="cookie-button cookie-secondary" onClick={() => save(false,false,'rejected')}>Reject optional</button>
              <button type="button" className="cookie-button cookie-secondary" onClick={() => setCustomizing(true)}>Customize</button>
              <button type="button" className="cookie-button cookie-primary" onClick={() => save(true,true,'accepted')}>Accept all</button>
            </>}
            <button type="button" className="cookie-button cookie-secondary" onClick={() => setShowHistory(true)}>Consent history</button>
          </div>
        </>}
      </section>
    </div>}
  </>;
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

type Preferences = { essential: true; analytics: boolean; marketing: boolean; savedAt: string; version: 1 };
const KEY = 'mezoria_cookie_preferences_v1';
const valid = (value: unknown): value is Preferences => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Preferences>;
  const age = typeof item.savedAt === 'string' ? Date.now() - new Date(item.savedAt).getTime() : Number.NaN;
  return item.version === 1 && item.essential === true && typeof item.analytics === 'boolean' && typeof item.marketing === 'boolean' && Number.isFinite(age) && age >= 0 && age < 180 * 86400000;
};

export default function CookieConsent() {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [visible, setVisible] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (valid(parsed)) { setPreferences(parsed); setAnalytics(parsed.analytics); setMarketing(parsed.marketing); return; }
        window.localStorage.removeItem(KEY);
      }
    } catch { /* Consent UI remains available when browser storage is blocked. */ }
    setVisible(true);
  }, []);

  function save(nextAnalytics: boolean, nextMarketing: boolean) {
    const next: Preferences = { essential: true, analytics: nextAnalytics, marketing: nextMarketing, savedAt: new Date().toISOString(), version: 1 };
    try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Do not block essential website use when storage is unavailable. */ }
    setPreferences(next); setVisible(false); setCustomizing(false);
    window.dispatchEvent(new CustomEvent('mezoria:cookie-preferences', { detail: next }));
  }

  function reopen() {
    setAnalytics(preferences?.analytics ?? false);
    setMarketing(preferences?.marketing ?? false);
    setCustomizing(true); setVisible(true);
  }

  return <>
    <button type="button" className="cookie-settings-trigger" onClick={reopen}>Cookie settings</button>
    {visible && <div className="cookie-consent-backdrop" role="presentation">
      <section className="cookie-consent-panel" role="dialog" aria-modal="true" aria-labelledby="cookie-consent-title">
        <div className="cookie-consent-heading"><span className="eyebrow">YOUR PRIVACY · MÉZORIA</span><h2 id="cookie-consent-title">{customizing ? 'Your preferences.' : 'A little choice goes a long way.'}</h2></div>
        <p>Essential browser storage keeps the website and account features working. Optional analytics and marketing preferences are off by default. You can change your choice at any time.</p>
        <div className="cookie-preference-row"><div><strong>Essential</strong><small>Authentication, security and requested website features. Always active.</small></div><span className="cookie-always-on">Always on</span></div>
        {customizing && <>
          <label className="cookie-preference-row"><span><strong>Analytics</strong><small>Usage measurement to understand site performance. No analytics tags are enabled by this preference screen yet.</small></span><input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)}/></label>
          <label className="cookie-preference-row"><span><strong>Marketing</strong><small>Advertising and campaign measurement. No marketing pixels are enabled by this preference screen yet.</small></span><input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)}/></label>
        </>}
        <p className="cookie-policy-note">Read our <Link to="/cookies" onClick={() => setVisible(false)}>Cookie Policy</Link> and <Link to="/privacy" onClick={() => setVisible(false)}>Privacy Policy</Link>. Preferences are stored in this browser for up to 180 days.</p>
        <div className="cookie-consent-actions">
          {customizing ? <><button type="button" className="cookie-button cookie-secondary" onClick={() => save(false,false)}>Reject optional</button><button type="button" className="cookie-button cookie-primary" onClick={() => save(analytics,marketing)}>Save choices</button></> : <>
            <button type="button" className="cookie-button cookie-secondary" onClick={() => save(false,false)}>Reject optional</button>
            <button type="button" className="cookie-button cookie-secondary" onClick={() => setCustomizing(true)}>Customize</button>
            <button type="button" className="cookie-button cookie-primary" onClick={() => save(true,true)}>Accept all</button>
          </>}
        </div>
      </section>
    </div>}
  </>;
}

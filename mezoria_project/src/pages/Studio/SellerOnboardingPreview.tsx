import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

type SellerProfile = {
  businessName: string;
  country: string;
  category: string;
  sellingModel: string;
  storeName: string;
  storeStyle: string;
};

const initial: SellerProfile = {
  businessName: '',
  country: 'Pakistan',
  category: 'Digital products',
  sellingModel: 'Digital products',
  storeName: '',
  storeStyle: 'Editorial',
};

const fieldStyle: CSSProperties = {
  width: '100%', padding: '12px 14px', borderRadius: 10,
  border: '1px solid rgba(75,16,36,.2)', background: '#fffdf9',
  color: '#24151b', font: 'inherit', marginTop: 7,
};
const labelStyle: CSSProperties = { display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 16 };
const buttonStyle: CSSProperties = {
  border: 0, borderRadius: 999, padding: '11px 18px',
  background: '#4B1024', color: '#F5EBDD', fontWeight: 650, cursor: 'pointer',
};

export function SellerOnboardingPreview() {
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState(initial);
  const [notice, setNotice] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const steps = ['Business basics', 'What you sell', 'Store identity', 'Review'];
  const update = (key: keyof SellerProfile, value: string) => {
    setProfile(current => ({ ...current, [key]: value }));
    setNotice('');
  };
  const canContinue = useMemo(() => {
    if (step === 0) return profile.businessName.trim().length >= 2;
    if (step === 1) return Boolean(profile.sellingModel && profile.category);
    if (step === 2) return profile.storeName.trim().length >= 2;
    return reviewed;
  }, [step, profile, reviewed]);

  function next() {
    if (!canContinue) {
      setNotice(step === 0 ? 'Enter a business or creator name to continue.' : step === 2 ? 'Enter a storefront name to continue.' : 'Review the preview acknowledgement to continue.');
      return;
    }
    setStep(current => Math.min(3, current + 1));
    setNotice('');
  }

  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA / SELLER ONBOARDING PREVIEW</span>
      <h1>Start with the shape of your business.</h1>
      <p>A guided preview of the future seller application. This demo does not create an account, submit an application or save personal information.</p>
    </section>
    <section className="content-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 18, alignItems: 'start' }}>
      <div style={{ background: '#fffaf4', border: '1px solid rgba(75,16,36,.13)', borderRadius: 20, padding: 'clamp(18px,4vw,30px)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="eyebrow">STEP 0{step + 1} / 04</span>
          <span style={{ color: '#786970', fontSize: 12 }}>{Math.round(((step + 1) / 4) * 100)}% preview</span>
        </div>
        <div role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={(step + 1) * 25} style={{ height: 5, background: '#eadfe1', borderRadius: 99, margin: '12px 0 24px', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: ((step + 1) * 25) + '%', background: '#4B1024', transition: 'width .2s ease' }} />
        </div>
        <h2 style={{ fontSize: 28, marginBottom: 20 }}>{steps[step]}</h2>
        {step === 0 && <>
          <label style={labelStyle}>Business or creator name
            <input style={fieldStyle} maxLength={70} value={profile.businessName} onChange={e => update('businessName', e.target.value)} placeholder="e.g. Studio North" />
          </label>
          <label style={labelStyle}>Primary operating country
            <select style={fieldStyle} value={profile.country} onChange={e => update('country', e.target.value)}>
              <option>Pakistan</option><option>United Arab Emirates</option><option>United Kingdom</option><option>United States</option><option>Other / to be confirmed</option>
            </select>
          </label>
          <p style={{ color: '#786970', fontSize: 12, lineHeight: 1.6 }}>Country selection is for onboarding design only. It does not confirm payment, tax or payout availability.</p>
        </>}
        {step === 1 && <>
          <label style={labelStyle}>Main business category
            <select style={fieldStyle} value={profile.category} onChange={e => update('category', e.target.value)}>
              <option>Digital products</option><option>Fashion & physical products</option><option>Creative services</option><option>Education & courses</option><option>Mixed catalogue</option>
            </select>
          </label>
          <label style={labelStyle}>What do you plan to sell?
            <select style={fieldStyle} value={profile.sellingModel} onChange={e => update('sellingModel', e.target.value)}>
              <option>Digital products</option><option>Physical products</option><option>Services</option><option>Courses or memberships</option><option>Multiple product types</option>
            </select>
          </label>
        </>}
        {step === 2 && <>
          <label style={labelStyle}>Preferred storefront name
            <input style={fieldStyle} maxLength={60} value={profile.storeName} onChange={e => update('storeName', e.target.value)} placeholder="Your public store name" />
          </label>
          <label style={labelStyle}>Visual direction
            <select style={fieldStyle} value={profile.storeStyle} onChange={e => update('storeStyle', e.target.value)}>
              <option>Editorial</option><option>Minimal</option><option>Bold & expressive</option><option>Warm & handcrafted</option><option>Portfolio-led</option>
            </select>
          </label>
          <div style={{ padding: 16, borderRadius: 14, background: '#f4e9e5', marginTop: 8 }}>
            <span className="eyebrow">STORE PREVIEW IDENTITY</span>
            <h3 style={{ fontFamily: 'Georgia,serif', fontSize: 25, margin: '8px 0' }}>{profile.storeName || 'Your Store'}</h3>
            <p style={{ color: '#786970', margin: 0 }}>{profile.storeStyle} · {profile.category}</p>
          </div>
        </>}
        {step === 3 && <>
          <p style={{ color: '#786970', lineHeight: 1.7 }}>Check the details below. In the live version, MÉZORIA will explain verification, seller terms, review timing, supported payment methods and any fees before you submit.</p>
          <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(110px,.7fr) 1.3fr', gap: 12, fontSize: 14 }}>
            <dt>Business</dt><dd style={{ margin: 0, fontWeight: 650 }}>{profile.businessName}</dd>
            <dt>Country</dt><dd style={{ margin: 0 }}>{profile.country}</dd>
            <dt>Category</dt><dd style={{ margin: 0 }}>{profile.category}</dd>
            <dt>Selling</dt><dd style={{ margin: 0 }}>{profile.sellingModel}</dd>
            <dt>Store name</dt><dd style={{ margin: 0 }}>{profile.storeName}</dd>
            <dt>Style</dt><dd style={{ margin: 0 }}>{profile.storeStyle}</dd>
          </dl>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 22, fontSize: 13, lineHeight: 1.6 }}>
            <input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} style={{ marginTop: 4 }} />
            I understand this is a non-submitting product preview, not a seller application.
          </label>
        </>}
        {notice && <p role="alert" style={{ color: '#9b2c37', fontSize: 13 }}>{notice}</p>}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 26, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => { setStep(current => Math.max(0, current - 1)); setNotice(''); }} disabled={step === 0} style={{ ...buttonStyle, background: '#eee5e2', color: '#4B1024', opacity: step === 0 ? .45 : 1 }}>Back</button>
          {step < 3 ? <button type="button" onClick={next} style={buttonStyle}>Continue</button> : <button type="button" disabled={!canContinue} onClick={() => { setNotice('Preview complete. No application was submitted and no data was saved.'); setStep(0); setReviewed(false); }} style={{ ...buttonStyle, opacity: canContinue ? 1 : .5, cursor: canContinue ? 'pointer' : 'not-allowed' }}>Finish preview</button>}
        </div>
      </div>
      <aside style={{ background: '#210910', color: '#F5EBDD', borderRadius: 20, padding: 22 }}>
        <span className="eyebrow">WHAT HAPPENS NEXT</span>
        <h2 style={{ color: '#F5EBDD', fontSize: 24 }}>A clear path to launch.</h2>
        {['Complete your seller profile', 'Verify account and business details', 'Review store ownership and permissions', 'Choose a theme and configure your catalogue', 'Pass launch checks before publishing'].map((item, index) => <div key={item} style={{ display: 'flex', gap: 10, marginTop: 17, alignItems: 'flex-start' }}><span style={{ border: '1px solid rgba(245,235,221,.45)', borderRadius: 99, minWidth: 25, height: 25, display: 'grid', placeItems: 'center', fontSize: 11 }}>{index + 1}</span><span style={{ color: 'rgba(245,235,221,.82)', fontSize: 13, lineHeight: 1.5 }}>{item}</span></div>)}
        <p style={{ borderTop: '1px solid rgba(245,235,221,.2)', paddingTop: 16, marginTop: 22, color: 'rgba(245,235,221,.68)', fontSize: 12, lineHeight: 1.6 }}>No seller fees, payment collection, store publishing or withdrawals are enabled by this preview.</p>
      </aside>
    </section>
    <section className="content-section"><Link to="/seller-studio" className="pill-button">Back to Seller Workspace</Link></section>
  </main>;
}

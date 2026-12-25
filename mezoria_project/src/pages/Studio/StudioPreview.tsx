import { Link } from 'react-router-dom';
import { useMemo, useState, type CSSProperties } from 'react';

const plans = [
  { name: 'Explorer', detail: 'Start with one store and essential storefront tools.', price: 'Free preview' },
  { name: 'Starter', detail: 'More products, pages and store presentation controls.', price: 'Pricing to be announced' },
  { name: 'Growth', detail: 'Advanced insights, team access and growth tools.', price: 'Pricing to be announced' },
  { name: 'Pro', detail: 'Higher operating limits and advanced store controls.', price: 'Pricing to be announced' },
];

const cardStyle: CSSProperties = { background: '#fffaf4', border: '1px solid rgba(75,16,36,.12)', borderRadius: 18, padding: 20 };
const muted: React.CSSProperties = { color: '#786970', lineHeight: 1.65 };

export function WebsiteBuilderLanding() {
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA WEBSITE STUDIO</span>
      <h1>Build a store that feels like yours.</h1>
      <p>Create a branded storefront, arrange pages, explore themes and manage your products from one workspace.</p>
    </section>
    <section className="content-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 16 }}>
      {[
        ['01', 'Choose a theme', 'Explore curated layouts with clear previews and licence details.'],
        ['02', 'Make it yours', 'Arrange approved sections, typography, colours, images and product collections.'],
        ['03', 'Manage your store', 'Keep products, orders, customers and store settings in one place.'],
        ['04', 'Publish when ready', 'Start with a MÉZORIA preview address. Custom domains come after publishing checks.'],
      ].map(([number, title, body]) => <article key={number} style={cardStyle}>
        <span className="eyebrow">{number} / STUDIO</span><h2 style={{ fontSize: 27 }}>{title}</h2><p style={muted}>{body}</p>
      </article>)}
    </section>
    <section className="content-section" style={{ ...cardStyle, marginTop: 18 }}>
      <span className="eyebrow">THEME MARKET</span><h2>Find a look. Build a brand.</h2>
      <p style={muted}>Theme listings will show live previews, compatibility, included sections, update history and licence terms. Creator submissions require review and verified resale rights.</p>
      <p><strong>Marketplace status:</strong> Preview stage — no themes are currently being sold through this page.</p>
      <Link className="pill-button" to="/seller-studio">Open Studio preview</Link>
    </section>
  </main>;
}

export function SellerStudioPreview() {
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">SELLER WORKSPACE · PREVIEW</span>
      <h1>Your store, in one place.</h1>
      <p>This is a product preview only. Store creation, billing, seller balances and withdrawals are not active.</p>
    </section>
    <section className="content-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 16 }}>
      <article style={{ ...cardStyle, background: '#210910', color: '#F5EBDD' }}>
        <span className="eyebrow">STORE SWITCHER</span><h2 style={{ color: '#F5EBDD', fontSize: 30 }}>No stores connected yet</h2>
        <p style={{ ...muted, color: 'rgba(245,235,221,.76)' }}>When store onboarding opens, the stores you own or have permission to manage will appear here.</p>
        <span style={{ display: 'inline-flex', border: '1px solid rgba(245,235,221,.3)', borderRadius: 999, padding: '9px 14px', fontSize: 12 }}>Store access: not activated</span>
      </article>
      <article style={cardStyle}>
        <span className="eyebrow">FINANCE OVERVIEW</span><h2 style={{ fontSize: 27 }}>No live balance</h2>
        <p style={muted}>Sales, fees, reserves and withdrawals will only appear after a verified marketplace payment system is approved and connected.</p>
        <strong>Available balance: —</strong><br/><strong>Pending: —</strong><br/><strong>Withdrawals: —</strong>
      </article>
    </section>
    <section className="content-section" style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
        <div><span className="eyebrow">SELLER LEVELS</span><h2 style={{ fontSize: 32 }}>Choose how you grow.</h2></div>
        <span style={{ fontSize: 11, color: '#786970' }}>Illustrative structure · not purchasable</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 14, marginTop: 16 }}>
        {plans.map((plan, index) => <article key={plan.name} style={cardStyle}>
          <span className="eyebrow">LEVEL 0{index + 1}</span><h2 style={{ fontSize: 27 }}>{plan.name}</h2><p style={muted}>{plan.detail}</p><strong style={{ color: '#4b1024' }}>{plan.price}</strong>
        </article>)}
      </div>
    </section>
    <section className="content-section" style={{ ...cardStyle, marginTop: 18 }}>
      <h2 style={{ fontSize: 27 }}>Transparent fees before activation.</h2>
      <p style={muted}>Any future commission, subscription or withdrawal fee must be shown before acceptance, with a clear gross amount, each deduction and the seller's estimated net amount. No fee is being charged in this preview.</p>
      <p><strong>Next step:</strong> seller onboarding and tenant permissions must pass security testing before real stores can be created.</p>
      <Link className="pill-button" to="/website-builder">Explore Website Studio</Link>
    </section>
  </main>;
}


const themeConcepts = [
  { id: 'atelier', name: 'Atelier Editorial', category: 'Fashion', description: 'A refined editorial storefront for apparel, accessories and visual collections.', tags: ['Editorial', 'Lookbook', 'Collections'], accent: '#4B1024' },
  { id: 'form', name: 'Form & Function', category: 'Digital', description: 'A calm, structured product experience for downloads, tools and learning resources.', tags: ['Digital goods', 'Resource pages', 'Bundles'], accent: '#665343' },
  { id: 'objects', name: 'Objects Studio', category: 'Lifestyle', description: 'A product-led layout for home, lifestyle and independent creative labels.', tags: ['Product story', 'Journal', 'Featured range'], accent: '#34483E' },
  { id: 'mono', name: 'Mono Portfolio', category: 'Portfolio', description: 'A clean portfolio concept for makers, studios and service-led businesses.', tags: ['Projects', 'Services', 'Enquiry'], accent: '#272727' },
];

export function ThemeMarketPreview() {
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState('atelier');
  const categories = ['All', ...Array.from(new Set(themeConcepts.map(theme => theme.category)))];
  const visible = useMemo(() => category === 'All' ? themeConcepts : themeConcepts.filter(theme => theme.category === category), [category]);
  const active = themeConcepts.find(theme => theme.id === selected) || themeConcepts[0];
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA / THEME MARKET</span>
      <h1>A considered starting point for your storefront.</h1>
      <p>Explore early layout directions for the future theme marketplace. These are concept previews, not live downloadable or purchasable themes.</p>
    </section>
    <section className="content-section">
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }} aria-label="Filter theme concepts">
        {categories.map(item => <button type="button" key={item} className="small-button" aria-pressed={category === item} onClick={() => { setCategory(item); const first = item === 'All' ? themeConcepts[0] : themeConcepts.find(theme => theme.category === item); if (first) setSelected(first.id); }} style={{ background: category === item ? '#4B1024' : '#fffaf4', color: category === item ? '#F5EBDD' : '#4B1024' }}>{item}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
        {visible.map(theme => <button type="button" key={theme.id} onClick={() => setSelected(theme.id)} aria-pressed={selected === theme.id} style={{ textAlign: 'left', cursor: 'pointer', border: selected === theme.id ? '2px solid #4B1024' : '1px solid rgba(75,16,36,.14)', borderRadius: 18, overflow: 'hidden', padding: 0, background: '#fffaf4', color: '#24151b' }}>
          <div style={{ minHeight: 118, padding: 18, background: theme.accent, color: '#F5EBDD', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}><small style={{ letterSpacing: 2 }}>MÉZORIA / CONCEPT</small><strong style={{ fontFamily: 'Georgia,serif', fontSize: 25 }}>{theme.name}</strong></div>
          <div style={{ padding: 16 }}><small className="eyebrow">{theme.category}</small><p style={{ color: '#786970', lineHeight: 1.6 }}>{theme.description}</p><span style={{ color: '#4B1024', fontWeight: 600 }}> {selected === theme.id ? 'Selected preview' : 'View concept'}</span></div>
        </button>)}
      </div>
      <article style={{ ...cardStyle, marginTop: 18 }}>
        <span className="eyebrow">SELECTED CONCEPT</span><h2 style={{ fontSize: 30 }}>{active.name}</h2><p style={muted}>{active.description}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{active.tags.map(tag => <span key={tag} style={{ border: '1px solid rgba(75,16,36,.18)', borderRadius: 999, padding: '7px 11px', fontSize: 12 }}>{tag}</span>)}</div>
        <p style={{ ...muted, marginTop: 16 }}>Compatibility, accessibility, responsive behaviour, licence, version history and full preview must be verified before any theme is listed for sale.</p>
        <strong style={{ color: '#4B1024' }}>Status: concept only · no purchase or download</strong>
      </article>
    </section>
  </main>;
}

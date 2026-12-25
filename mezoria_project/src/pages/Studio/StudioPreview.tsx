import { Link } from 'react-router-dom';
import type { CSSProperties } from 'react';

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

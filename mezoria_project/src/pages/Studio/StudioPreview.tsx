import { Link } from 'react-router-dom';
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { supabase } from '../../config/supabase';

const plans = [
  { name: 'MÉZORIA Store', detail: 'One complete seller workspace for launching and growing your independent store.', price: '$28 / month' },
];

const cardStyle: CSSProperties = { background: '#fffaf4', border: '1px solid rgba(75,16,36,.12)', borderRadius: 18, padding: 20 };
const muted: CSSProperties = { color: '#786970', lineHeight: 1.65 };


export function SellerPricingPage() {
  return <main className="seller-pricing-page">
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA WEBSITE STUDIO / SIMPLE PRICING</span>
      <h1>Start small. Build your store. Grow at your pace.</h1>
      <p>One clear plan for approved sellers, with an introductory launch offer and no confusing feature tiers.</p>
    </section>
    <section className="seller-pricing-offer" aria-label="MÉZORIA Store subscription pricing">
      <div className="seller-pricing-offer-copy">
        <span className="seller-pricing-kicker">INTRODUCTORY LAUNCH OFFER</span>
        <h2>MÉZORIA Store</h2>
        <p>Everything you need to run your independent storefront from one seller workspace.</p>
        <div className="seller-pricing-price"><strong>$3</strong><span>total for your first 2 months<br/>after the 4-day free trial</span></div>
        <p className="seller-pricing-renewal">Then $28/month. The renewal price is shown before you start.</p>
        <Link className="pill-button" to="/seller-apply">Apply to become a seller ↗</Link>
      </div>
      <div className="seller-pricing-timeline">
        <article><span>01 / TRY</span><strong>4 days free</strong><p>Explore your approved seller workspace before the introductory offer begins.</p></article>
        <article><span>02 / INTRODUCTORY</span><strong>$3 total · 2 months</strong><p>One introductory payment for the first two months after your trial.</p></article>
        <article><span>03 / STANDARD</span><strong>$28 / month</strong><p>Standard monthly price from the next billing period.</p></article>
      </div>
    </section>
    <section className="seller-pricing-includes">
      <div><span className="eyebrow">INCLUDED IN THE STORE PLAN</span><h2>One workspace. The tools to run your store.</h2></div>
      <ul>
        <li>Branded storefront and page editor</li>
        <li>Product catalogue, variants and inventory tools</li>
        <li>Orders, customer records and store notifications</li>
        <li>Coupons, store analytics and business settings</li>
        <li>Shipping and payment configuration</li>
        <li>Access to reviewed storefront themes</li>
      </ul>
    </section>
    <p className="seller-pricing-note">The free trial starts only after MÉZORIA approves and activates your seller store—not when someone creates a regular customer account or submits an application. When a billing period ends, an invoice appears in Subscription & billing. Pay using a configured method and submit proof for manual MÉZORIA verification. Store access resumes after approval; no automatic charge is made.</p>
    <div className="seller-pricing-footer-actions"><Link to="/website-builder">Back to Website Studio</Link><Link to="/terms">Read terms</Link><Link to="/contact">Ask a pricing question</Link></div>
  </main>;
}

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
      <div style={{display:'flex',gap:10,flexWrap:'wrap'}}><Link className="pill-button" to="/seller-apply">Apply to become a seller</Link><Link className="small-button" to="/website-builder/pricing">View seller pricing</Link><Link className="small-button" to="/seller-studio">Explore workspace overview</Link></div>
    </section>
  </main>;
}

export function SellerStudioPreview() {
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA SELLER WORKSPACE</span>
      <h1>Your store, in one place.</h1>
      <p>Create your own storefront, build a catalogue, customise its design and manage orders from one seller workspace.</p>
      <p style={{display:"flex",gap:10,flexWrap:"wrap"}}><Link className="pill-button" to="/seller-apply">Create or manage a store ↗</Link><Link className="small-button" to="/seller-onboarding-preview">Preview seller onboarding</Link></p>
    </section>
    <section className="content-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 16 }}>
      <article style={{ ...cardStyle, background: '#210910', color: '#F5EBDD' }}>
        <span className="eyebrow">STORE SWITCHER</span><h2 style={{ color: '#F5EBDD', fontSize: 30 }}>Create your first store</h2>
        <p style={{ ...muted, color: 'rgba(245,235,221,.76)' }}>Start with a private draft, customise your brand and submit it for MÉZORIA review before publishing.</p>
        <span style={{ display: 'inline-flex', border: '1px solid rgba(245,235,221,.3)', borderRadius: 999, padding: '9px 14px', fontSize: 12 }}>Store creation · Draft → Review → Published</span>
        <div style={{ marginTop: 16 }}><Link className="pill-button" to="/seller-apply">Create a store</Link></div>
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
      <p style={muted}>The seller subscription is billed separately at the published trial, introductory and monthly rates. Any marketplace commission or withdrawal fee must be shown before acceptance, with the gross amount, each deduction and the seller's estimated net amount.</p>
      <p><strong>Checkout and withdrawals remain gated:</strong> seller fees must be configured transparently and the isolated commerce backend must pass deployment reconciliation before transactions are enabled.</p>
      <div style={{display:'flex',gap:10,flexWrap:'wrap'}}><Link className="pill-button" to="/seller-apply">Open seller workspace</Link><Link className="small-button" to="/website-builder">Explore Website Studio</Link></div>
    </section>
  </main>;
}


const themeConcepts = [
  { id: 'atelier', name: 'Atelier Editorial', category: 'Fashion', description: 'A refined editorial storefront for apparel, accessories and visual collections.', tags: ['Editorial', 'Lookbook', 'Collections'], accent: '#4B1024' },
  { id: 'form', name: 'Form & Function', category: 'Digital', description: 'A calm, structured product experience for downloads, tools and learning resources.', tags: ['Digital goods', 'Resource pages', 'Bundles'], accent: '#665343' },
  { id: 'objects', name: 'Objects Studio', category: 'Lifestyle', description: 'A product-led layout for home, lifestyle and independent creative labels.', tags: ['Product story', 'Journal', 'Featured range'], accent: '#34483E' },
  { id: 'mono', name: 'Mono Portfolio', category: 'Portfolio', description: 'A clean portfolio concept for makers, studios and service-led businesses.', tags: ['Projects', 'Services', 'Enquiry'], accent: '#272727' },
];

type LiveThemeListing = {id:string;slug:string;title:string;description:string;category:string;current_version_id:string|null};
type LiveThemeVersion = {id:string;theme_id:string;version:string;changelog:string;created_at?:string;compatibility_min:number;compatibility_max:number;manifest?:{sections?:Array<{id?:string;kind?:string;title?:string;body?:string}>}};
type PublicThemeReview = {theme_id:string;rating:number;review_title:string;review_body:string;creator_response:string;created_at:string};
export function ThemeMarketPreview() {
  const [liveThemes,setLiveThemes] = useState<LiveThemeListing[]>([]);
  const [liveVersions,setLiveVersions] = useState<LiveThemeVersion[]>([]);
  const [publicThemeReviews,setPublicThemeReviews] = useState<PublicThemeReview[]>([]);
  const [liveLoading,setLiveLoading] = useState(!!supabase);
  const [liveError,setLiveError] = useState(supabase ? '' : 'Theme listings will appear when the marketplace database is connected.');
  useEffect(()=>{
    let active=true;
    async function loadLiveThemes(){
      if(!supabase)return;
      const [{data:themes,error:themesError},{data:versions,error:versionsError},{data:reviews}]=await Promise.all([
        supabase.from('marketplace_themes').select('id,slug,title,description,category,current_version_id').eq('status','published').order('title').limit(100),
        supabase.from('marketplace_theme_versions').select('id,theme_id,version,changelog,created_at,compatibility_min,compatibility_max,manifest').eq('status','published').order('created_at',{ascending:false}).limit(250),
        supabase.from('marketplace_theme_reviews').select('theme_id,rating,review_title,review_body,creator_response,created_at').eq('status','approved').order('created_at',{ascending:false}).limit(500),
      ]);
      if(!active)return;
      if(themesError||versionsError){setLiveError('Live theme catalogue is not available yet. The theme installation migration must be reviewed and applied first.');}
      else{setLiveThemes((themes||[]) as LiveThemeListing[]);setLiveVersions((versions||[]) as LiveThemeVersion[]);setPublicThemeReviews((reviews||[]) as PublicThemeReview[]);}
      setLiveLoading(false);
    }
    void loadLiveThemes();
    return ()=>{active=false;};
  },[]);
  const [liveThemeSearch,setLiveThemeSearch] = useState('');
  const [liveThemeCategory,setLiveThemeCategory] = useState('All');
  const [liveThemeSort,setLiveThemeSort] = useState('title-asc');
  const [liveThemePage,setLiveThemePage] = useState(1);
  const liveThemeCategories = useMemo(()=>['All',...Array.from(new Set(liveThemes.map(theme=>theme.category).filter(Boolean))).sort((a,b)=>a.localeCompare(b))],[liveThemes]);
  const visibleLiveThemes = useMemo(()=>{
    const term=liveThemeSearch.trim().toLowerCase();
    return liveThemes.filter(theme=>(liveThemeCategory==='All'||theme.category===liveThemeCategory)&&(!term||[theme.title,theme.description,theme.category,...liveVersions.filter(version=>version.theme_id===theme.id).map(version=>version.changelog||'')].some(value=>value.toLowerCase().includes(term))));
  },[liveThemes,liveVersions,liveThemeSearch,liveThemeCategory]);
  const sortedLiveThemes=useMemo(()=>[...visibleLiveThemes].sort((a,b)=>{
    if(liveThemeSort==='title-desc')return b.title.localeCompare(a.title);
    if(liveThemeSort==='newest'){
      const latest=(themeId:string)=>liveVersions.filter(version=>version.theme_id===themeId).reduce((date,version)=>Math.max(date,Date.parse(version.created_at||'')||0),0);
      return latest(b.id)-latest(a.id);
    }
    return a.title.localeCompare(b.title);
  }),[visibleLiveThemes,liveThemeSort,liveVersions]);
  const liveThemePageSize=12;
  const liveThemePageCount=Math.max(1,Math.ceil(sortedLiveThemes.length/liveThemePageSize));
  const safeLiveThemePage=Math.min(liveThemePage,liveThemePageCount);
  const pagedLiveThemes=sortedLiveThemes.slice((safeLiveThemePage-1)*liveThemePageSize,safeLiveThemePage*liveThemePageSize);
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState('atelier');
  const [search, setSearch] = useState('');
  const categories = ['All', ...Array.from(new Set(themeConcepts.map(theme => theme.category)))];
  const visible = useMemo(() => themeConcepts.filter(theme => { const term=search.trim().toLowerCase(); return (category === 'All' || theme.category === category) && (!term || [theme.name,theme.description,theme.category,...theme.tags].some(value => value.toLowerCase().includes(term))); }), [category,search]);
  const active = visible.find(theme => theme.id === selected) || visible[0] || null;
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA / THEME MARKET</span>
      <h1>A considered starting point for your storefront.</h1>
      <p>Explore early layout directions for the future theme marketplace. These are concept previews, not live downloadable or purchasable themes.</p>
    </section>
    <section className="content-section">
      <article style={{...cardStyle,marginBottom:20}}>
        <span className="eyebrow">APPROVED THEME CATALOGUE</span>
        <h2 style={{fontSize:28}}>Ready-to-install themes</h2>
        <p style={{display:"flex",gap:10,flexWrap:"wrap"}}><Link className="small-button" to="/theme-creator">Submit your theme</Link><Link className="small-button" to="/seller-apply">Open seller workspace</Link></p>
        <p style={muted}>Only reviewed, published theme versions appear here. Installations are managed from each seller storefront editor.</p>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:8,margin:'12px 0'}} aria-label="Search and filter approved themes">
          <label style={{display:'grid',gap:5,fontSize:13}}>Search approved themes<input type="search" value={liveThemeSearch} onChange={event=>{setLiveThemeSearch(event.target.value);setLiveThemePage(1);}} placeholder="Name, category or release notes" aria-label="Search approved themes"/></label>
          <label style={{display:'grid',gap:5,fontSize:13}}>Category<select value={liveThemeCategory} onChange={event=>{setLiveThemeCategory(event.target.value);setLiveThemePage(1);}} aria-label="Filter approved themes by category">{liveThemeCategories.map(item=><option key={item} value={item}>{item}</option>)}</select></label>
          <label style={{display:'grid',gap:5,fontSize:13}}>Sort<select value={liveThemeSort} onChange={event=>{setLiveThemeSort(event.target.value);setLiveThemePage(1);}} aria-label="Sort approved themes"><option value="title-asc">Name: A–Z</option><option value="title-desc">Name: Z–A</option><option value="newest">Latest release</option></select></label>
        </div>
        {!liveLoading&&!liveError&&liveThemes.length>0&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:10}}><small style={muted}>{visibleLiveThemes.length} of {liveThemes.length} approved themes · page {safeLiveThemePage}/{liveThemePageCount}</small>{(liveThemeSearch||liveThemeCategory!=='All')&&<button type="button" className="small-button" onClick={()=>{setLiveThemeSearch('');setLiveThemeCategory('All');setLiveThemePage(1);}}>Clear marketplace filters</button>}</div>}
        {liveLoading?<p role="status" style={muted}>Loading approved themes…</p>:liveError?<p role="status" style={muted}>{liveError}</p>:liveThemes.length===0?<p role="status" style={muted}>No approved themes are listed yet. Creator submissions and editorial approval will populate this catalogue.</p>:
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
            {pagedLiveThemes.map(theme=><article key={theme.id} style={{border:'1px solid rgba(75,16,36,.14)',borderRadius:14,padding:14,background:'#fff'}}>
              <small className="eyebrow">{theme.category}</small><h3 style={{margin:'8px 0'}}>{theme.title}</h3><p style={muted}>{theme.description}</p>{(()=>{const reviews=publicThemeReviews.filter(review=>review.theme_id===theme.id);const average=reviews.length?reviews.reduce((total,review)=>total+review.rating,0)/reviews.length:0;return <><p aria-label={reviews.length?average.toFixed(1)+' out of 5 from '+reviews.length+' approved reviews':'No approved reviews yet'} style={{fontSize:13,color:'#6f2437',fontWeight:600}}>{reviews.length?'★ '+average.toFixed(1)+' / 5 · '+reviews.length+' reviews':'No approved reviews yet'}</p>{reviews.filter(review=>review.creator_response).slice(0,2).map(review=><blockquote key={review.theme_id+review.created_at} style={{margin:'8px 0',padding:'9px 12px',borderLeft:'3px solid #c5a477',background:'#fffaf4',fontSize:13}}><strong>{review.review_title}</strong><p style={{margin:'4px 0',color:'#786970'}}>{review.creator_response}</p><small>Creator response</small></blockquote>)}</>;})()}
              <div style={{display:'grid',gap:6}}>{liveVersions.filter(version=>version.theme_id===theme.id&&version.compatibility_min<=1&&version.compatibility_max>=1).map(version=><small key={version.id}>Version {version.version}{version.changelog?' · '+version.changelog:''}</small>)}</div>{(()=>{const release=liveVersions.find(version=>version.id===theme.current_version_id)||liveVersions.find(version=>version.theme_id===theme.id&&version.compatibility_min<=1&&version.compatibility_max>=1);return release?.manifest?.sections?.length?<div style={{marginTop:12,padding:12,borderRadius:12,background:'#f5ebdd',border:'1px solid rgba(75,16,36,.12)'}}><small className="eyebrow">CURRENT RELEASE PREVIEW</small>{release.manifest.sections.map((section,index)=><div key={section.id||index} style={{padding:'9px 0',borderBottom:'1px solid rgba(75,16,36,.1)'}}><small>{section.kind||'section'}</small><strong style={{display:'block',margin:'3px 0'}}>{section.title||'Untitled section'}</strong><p style={{...muted,margin:0,fontSize:13}}>{section.body||''}</p></div>)}</div>:null;})()}
              <p style={{fontSize:12,color:'#786970'}}>Install from your approved seller store editor.</p>
              <Link className="small-button" to="/seller-apply">Open seller dashboard</Link>
            </article>)}
          </div>}
        {!liveLoading&&!liveError&&visibleLiveThemes.length>0&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginTop:14}}><small style={muted}>Showing {visibleLiveThemes.length?(safeLiveThemePage-1)*liveThemePageSize+1:0}–{Math.min(safeLiveThemePage*liveThemePageSize,visibleLiveThemes.length)} of {visibleLiveThemes.length}</small><div style={{display:'flex',gap:8,alignItems:'center'}}><button type="button" className="small-button" disabled={safeLiveThemePage<=1} onClick={()=>setLiveThemePage(page=>Math.max(1,page-1))}>Previous</button><span aria-live="polite" style={{fontSize:12}}>Page {safeLiveThemePage}/{liveThemePageCount}</span><button type="button" className="small-button" disabled={safeLiveThemePage>=liveThemePageCount} onClick={()=>setLiveThemePage(page=>Math.min(liveThemePageCount,page+1))}>Next</button></div></div>}
        {!liveLoading&&!liveError&&liveThemes.length>0&&visibleLiveThemes.length===0&&<p role="status" style={muted}>No approved themes match those filters. Try another search or category.</p>}
      </article>
      <h2>Explore design concepts</h2>
      <p style={muted}>Concepts below are visual inspiration only, not live marketplace products.</p>
      <label style={{display:'grid',gap:6,maxWidth:520,marginBottom:16}}>Search theme concepts<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search by name, style or feature" aria-label="Search theme concepts"/></label>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:12}}><p style={{...muted,margin:0}}>{visible.length} {visible.length===1?'concept':'concepts'} shown · preview only</p>{(search||category!=='All')&&<button type="button" className="small-button" onClick={()=>{setSearch('');setCategory('All');setSelected('atelier');}}>Clear filters</button>}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }} aria-label="Filter theme concepts">
        {categories.map(item => <button type="button" key={item} className="small-button" aria-pressed={category === item} onClick={() => { setCategory(item); const first = item === 'All' ? themeConcepts[0] : themeConcepts.find(theme => theme.category === item); if (first) setSelected(first.id); }} style={{ background: category === item ? '#4B1024' : '#fffaf4', color: category === item ? '#F5EBDD' : '#4B1024' }}>{item}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
        {visible.length?visible.map(theme => <button type="button" key={theme.id} onClick={() => setSelected(theme.id)} aria-pressed={selected === theme.id} style={{ textAlign: 'left', cursor: 'pointer', border: selected === theme.id ? '2px solid #4B1024' : '1px solid rgba(75,16,36,.14)', borderRadius: 18, overflow: 'hidden', padding: 0, background: '#fffaf4', color: '#24151b' }}>
          <div style={{ minHeight: 118, padding: 18, background: theme.accent, color: '#F5EBDD', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}><small style={{ letterSpacing: 2 }}>MÉZORIA / CONCEPT</small><strong style={{ fontFamily: 'Georgia,serif', fontSize: 25 }}>{theme.name}</strong></div>
          <div style={{ padding: 16 }}><small className="eyebrow">{theme.category}</small><p style={{ color: '#786970', lineHeight: 1.6 }}>{theme.description}</p><span style={{ color: '#4B1024', fontWeight: 600 }}> {selected === theme.id ? 'Selected preview' : 'View concept'}</span></div>
        </button>):<p role="status" style={muted}>No theme concepts match. Try another search or category.</p>}
      </div>
      {active?<article style={{ ...cardStyle, marginTop: 18 }}>
        <span className="eyebrow">SELECTED CONCEPT</span><h2 style={{ fontSize: 30 }}>{active.name}</h2><p style={muted}>{active.description}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{active.tags.map(tag => <span key={tag} style={{ border: '1px solid rgba(75,16,36,.18)', borderRadius: 999, padding: '7px 11px', fontSize: 12 }}>{tag}</span>)}</div>
        <p style={{ ...muted, marginTop: 16 }}>Compatibility, accessibility, responsive behaviour, licence, version history and full preview must be verified before any theme is listed for sale.</p>
        <strong style={{ color: '#4B1024' }}>Status: concept only · no purchase or download</strong>
      </article>:<p role="status" style={muted}>No concept is selected because there are no matching results.</p>}
    </section>
  </main>;
}


type EditorBlock = { id: string; kind: 'hero' | 'text' | 'products' | 'banner'; title: string; body: string };
const starterBlocks: EditorBlock[] = [
  { id: 'hero-1', kind: 'hero', title: 'A store with your point of view.', body: 'Introduce your brand and the products you care about.' },
  { id: 'text-1', kind: 'text', title: 'Designed with intention', body: 'Tell visitors what makes your collection different.' },
  { id: 'products-1', kind: 'products', title: 'Featured collection', body: 'Your selected products will appear in this section.' },
];

export function StudioEditorDemo() {
  const instanceId = useId();
  const [storeName, setStoreName] = useState('Your Store');
  const [blocks, setBlocks] = useState<EditorBlock[]>(starterBlocks);
  const [selected, setSelected] = useState('hero-1');
  const [notice, setNotice] = useState('Demo editor: drafts are saved only in this browser, not to a MÉZORIA account.');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem('mezoria-studio-editor-demo-v1');
        if (raw) {
          const saved = JSON.parse(raw) as { storeName?: unknown; blocks?: unknown };
          const validBlocks = Array.isArray(saved.blocks) && saved.blocks.length <= 40 && saved.blocks.every((item: unknown) => {
            if (!item || typeof item !== 'object') return false;
            const block = item as Record<string, unknown>;
            return typeof block.id === 'string' && typeof block.kind === 'string' && ['hero','text','products','banner'].includes(block.kind) && typeof block.title === 'string' && typeof block.body === 'string';
          });
          if (typeof saved.storeName === 'string' && validBlocks) {
            const recovered = saved.blocks as EditorBlock[];
            setStoreName(saved.storeName.slice(0, 60));
            setBlocks(recovered);
            setSelected(recovered[0]?.id || '');
            setNotice("Recovered this browser's local demo draft. It is not linked to an account.");
          }
        }
      } catch { setNotice('Local draft could not be read. You can continue with a fresh preview.'); }
      setHydrated(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try { window.localStorage.setItem('mezoria-studio-editor-demo-v1', JSON.stringify({ version: 1, storeName, blocks })); }
      catch { setNotice('Browser storage is unavailable; changes remain temporary until you leave this page.'); }
    });
    return () => { active = false; };
  }, [hydrated, storeName, blocks]);
  const active = blocks.find(block => block.id === selected) || blocks[0];
  function patch(patchValues: Partial<EditorBlock>) {
    setBlocks(current => current.map(block => block.id === selected ? { ...block, ...patchValues } : block));
    setNotice('Preview updated locally. Nothing has been published.');
  }
  function add(kind: EditorBlock['kind']) {
    const id = kind + '-' + (blocks.length + 1) + '-' + instanceId.replace(/:/g, '');
    const defaults: Record<EditorBlock['kind'], [string,string]> = {
      hero: ['Your brand headline', 'A short introduction to your store.'],
      text: ['Tell your story', 'Share a little more about your brand.'],
      products: ['New collection', 'Selected products will appear here.'],
      banner: ['A note for your visitors', 'Add a short announcement or offer.'],
    };
    const [title, body] = defaults[kind];
    setBlocks(current => [...current, { id, kind, title, body }]);
    setSelected(id);
    setNotice('Section added to this local preview.');
  }
  function move(index: number, direction: -1 | 1) {
    setBlocks(current => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  return <main style={{ color: '#24151b' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA / STUDIO EDITOR DEMO</span>
      <h1>Shape your storefront.</h1>
      <p>A local interactive prototype of the section editor. It does not connect to a store, database, billing or publishing service.</p>
    </section>
    <section className="content-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: 16, alignItems: 'start' }}>
      <aside style={{ ...cardStyle, display: 'grid', gap: 12 }}>
        <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>Store display name<input value={storeName} maxLength={60} onChange={e => setStoreName(e.target.value)} /></label>
        <strong>Page sections ({blocks.length})</strong>
        {blocks.map((block, index) => <div key={block.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" className="small-button" aria-pressed={selected === block.id} onClick={() => setSelected(block.id)} style={{ flex: 1, textAlign: 'left', background: selected === block.id ? '#4B1024' : '#fff', color: selected === block.id ? '#fff' : '#4B1024' }}>{index + 1}. {block.kind} · {block.title}</button>
          <button type="button" className="small-button" aria-label={'Move section '+(index+1)+' up'} disabled={index===0} onClick={() => move(index,-1)}>↑</button>
          <button type="button" className="small-button" aria-label={'Move section '+(index+1)+' down'} disabled={index===blocks.length-1} onClick={() => move(index,1)}>↓</button>
        </div>)}
        <strong>Add a section</strong>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {(['hero','text','products','banner'] as const).map(kind => <button type="button" className="small-button" key={kind} onClick={() => add(kind)}>+ {kind}</button>)}
        </div>
        <button type="button" className="small-button" disabled={!active} onClick={() => { setBlocks(current => current.filter(block => block.id !== selected)); const remaining=blocks.filter(block=>block.id!==selected); setSelected(remaining[0]?.id||''); setNotice('Section removed from the local preview.'); }}>Remove selected section</button>
      </aside>
      <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
        {active && <article style={cardStyle}>
          <span className="eyebrow">SECTION SETTINGS</span><h2 style={{ fontSize: 26 }}>Edit selected section</h2>
          <label style={{ display: 'grid', gap: 6, marginTop: 12, fontSize: 13 }}>Heading<input value={active.title} maxLength={100} onChange={e => patch({ title: e.target.value })}/></label>
          <label style={{ display: 'grid', gap: 6, marginTop: 12, fontSize: 13 }}>Description<textarea rows={3} maxLength={500} value={active.body} onChange={e => patch({ body: e.target.value })}/></label>
        </article>}
        <div style={{ ...cardStyle, display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}><strong>Preview size</strong><div style={{ display:'flex', gap:6 }}>{(['desktop','tablet','mobile'] as const).map(size=><button type="button" key={size} className="small-button" aria-pressed={viewport===size} onClick={()=>setViewport(size)} style={{ background:viewport===size?'#4B1024':'#fff',color:viewport===size?'#fff':'#4B1024' }}>{size}</button>)}</div></div>
        <article style={{ ...cardStyle, padding: 0, overflow: 'hidden', width: viewport==='mobile'? 'min(100%, 390px)':viewport==='tablet'?'min(100%, 768px)':'100%', marginInline:'auto', transition:'width .2s ease' }}>
          <div style={{ background: '#210910', color: '#F5EBDD', padding: '13px 18px', display: 'flex', justifyContent: 'space-between', gap: 10 }}><strong>{storeName || 'Your Store'}</strong><span style={{ fontSize: 12 }}>STOREFRONT PREVIEW · DEMO</span></div>
          {blocks.map(block => <section key={block.id} onClick={() => setSelected(block.id)} style={{ padding: 'clamp(22px,5vw,48px)', border: selected===block.id?'2px solid #C5A477':'2px solid transparent', background: block.kind==='hero'?'#F5EBDD':block.kind==='banner'?'#eadccf':'#fffaf4', cursor:'pointer' }}>
            <small className="eyebrow">{block.kind.toUpperCase()} SECTION</small><h2 style={{ fontSize: 'clamp(24px,4vw,38px)', margin:'10px 0' }}>{block.title}</h2><p style={{ ...muted, maxWidth: 560 }}>{block.body}</p>
            {block.kind==='products'&&<div style={{ display:'flex',gap:8,flexWrap:'wrap',marginTop:14 }}>{['Product preview 01','Product preview 02','Product preview 03'].map(item=><span key={item} style={{ background:'#f0e7df',padding:'12px 14px',borderRadius:10,fontSize:12 }}>{item}</span>)}</div>}
          </section>)}
          {!blocks.length&&<p style={{ padding:30 }}>Your page is empty. Add a section to begin.</p>}
        </article>
        <div style={{ ...cardStyle, display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap' }}><span style={{ ...muted,fontSize:12 }}>{notice}</span><strong style={{ color:'#4B1024' }}>LOCAL DRAFT · NOT PUBLISHED</strong></div>
      </div>
    </section>
  </main>;
}

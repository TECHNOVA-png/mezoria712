import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowUpRight, BriefcaseBusiness, GraduationCap, Heart, MessageCircle, Search, ShoppingBag, Store, Users, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import CookieConsent from '../privacy/CookieConsent';

type Props = { children: React.ReactNode; user: { id: string } | null };
type HomepageSettings = { announcement?: unknown; announcement_enabled?: unknown; announcement_audience?: unknown; announcement_starts_at?: unknown; announcement_ends_at?: unknown };
const defaultAnnouncement = 'A WORLD OF IDEAS, MADE TANGIBLE — WELCOME TO MÉZORIA';
const links = [
  { label: 'Home', to: '/' },
  { label: 'Shop', to: '/shop' },
  { label: 'Academy', to: '/academy' },
  { label: 'Affiliate', to: '/affiliate' },
  { label: 'Sell', to: '/seller-studio' },
  { label: 'Blog', to: '/blog' },
];
const desktopLinks = links;

export default function SiteShell({ children, user }: Props) {
  const [open, setOpen] = useState(false);
  const [opportunitiesOpen, setOpportunitiesOpen] = useState(false);
  const [announcement, setAnnouncement] = useState(defaultAnnouncement);
  const [announcementEnabled, setAnnouncementEnabled] = useState(true);
  const [announcementAudience, setAnnouncementAudience] = useState('all');
  const [announcementStarts, setAnnouncementStarts] = useState('');
  const [announcementEnds, setAnnouncementEnds] = useState('');
  const [now, setNow] = useState(Date.now());
  const accountPath = user ? '/dashboard' : '/login';
  const close = () => setOpen(false);
  useEffect(() => { if (!opportunitiesOpen) return; const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpportunitiesOpen(false); }; window.addEventListener("keydown", onKeyDown); return () => window.removeEventListener("keydown", onKeyDown); }, [opportunitiesOpen]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);
  const audienceMatches = announcementAudience === 'all' || (announcementAudience === 'members' && !!user) || (announcementAudience === 'guests' && !user);
  const startsInTime = !announcementStarts || new Date(announcementStarts).getTime() <= now;
  const endsInTime = !announcementEnds || new Date(announcementEnds).getTime() >= now;
  const announcementVisible = announcementEnabled && audienceMatches && startsInTime && endsInTime;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase) return () => { active = false; };
    supabase.from('site_settings').select('value').eq('key', 'homepage_settings').maybeSingle()
      .then(({ data, error }) => {
        if (!active || error || !data) return;
        const settings = (data.value || {}) as HomepageSettings;
        if (typeof settings.announcement === 'string') setAnnouncement(settings.announcement);
        if (typeof settings.announcement_enabled === 'boolean') setAnnouncementEnabled(settings.announcement_enabled);
        if (typeof settings.announcement_audience === 'string') setAnnouncementAudience(settings.announcement_audience);
        if (typeof settings.announcement_starts_at === 'string') setAnnouncementStarts(settings.announcement_starts_at);
        if (typeof settings.announcement_ends_at === 'string') setAnnouncementEnds(settings.announcement_ends_at);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="mezoria-site">
      <a className="skip-link" href="#main-content">Skip to content</a>
      {announcementVisible && announcement.trim() && <div className="announcement-bar">{announcement}</div>}
      <header className="site-header">
        <Link to="/" className="brand-lockup" aria-label="MÉZORIA LEARN · CREATE · GROW home" onClick={close}>
          <span className="brand-wordmark">MÉZORIA</span>
          <span className="brand-subline">LEARN · CREATE · GROW</span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {desktopLinks.map((link) => <NavLink key={link.to} to={link.to} end={link.to === '/'}>{link.label}</NavLink>)}
        </nav>

        <div className="header-tools">
          <Link to="/shop" className="header-icon-link" aria-label="Browse and search catalogue"><Search size={17} strokeWidth={1.5}/></Link>
          <Link to="/wishlist" className="header-icon-link" aria-label="Your wishlist"><Heart size={17} strokeWidth={1.5}/></Link>
          <Link to="/cart" className="header-cart" aria-label="Shopping cart"><ShoppingBag size={17} strokeWidth={1.5}/><span>Bag</span></Link>
          <Link to={accountPath} className="header-account">{user ? 'My account' : 'Sign in'} <ArrowUpRight size={14}/></Link>
          <button className="mobile-menu-toggle" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className={open ? 'menu-line line-one active' : 'menu-line line-one'} />
            <span className={open ? 'menu-line line-two active' : 'menu-line line-two'} />
            <span className={open ? 'menu-line line-three active' : 'menu-line line-three'} />
          </button>
        </div>
      </header>

      <div className={open ? 'mobile-drawer is-open' : 'mobile-drawer'} aria-hidden={!open} inert={!open}>
        <div className="drawer-topline"><span>EXPLORE MÉZORIA</span><button type="button" onClick={close} aria-label="Close navigation"><X size={19}/></button></div>
        <nav className="drawer-nav" aria-label="Mobile navigation">
          {links.map((link, index) => <NavLink key={link.to} to={link.to} end={link.to === '/'} onClick={close}><small>0{index + 1}</small>{link.label}<ArrowUpRight size={17}/></NavLink>)}
        </nav>
        <div className="drawer-account-actions">
          <Link to={user ? '/dashboard' : '/login'} onClick={close}>{user ? 'My account' : 'Sign in'} <ArrowUpRight size={15}/></Link>
          {user && <Link to="/my-services" onClick={close}>My service enquiries <ArrowUpRight size={15}/></Link>}
          {!user && <Link to="/register" onClick={close}>Create account <ArrowUpRight size={15}/></Link>}
        </div>
        <p className="drawer-note">A global community for learning, creating and growing.</p>
      </div>
      {open && <button className="drawer-backdrop" aria-label="Close menu" onClick={close}/>}

      <main id="main-content" tabIndex={-1}>{children}</main>

      <footer className="site-footer editorial-footer">
        <div className="footer-main">
          <div className="footer-brand-column">
            <Link to="/" className="brand-lockup footer-brand" onClick={close}><span className="brand-wordmark">MÉZORIA</span><span className="brand-subline">LEARN · CREATE · GROW</span></Link>
            <p>A global space for curious minds, creative ideas and everyday possibilities.</p>
            <Link className="footer-email" to="/contact">Get in touch <ArrowUpRight size={14}/></Link>
          </div>
          <div className="footer-link-column"><span className="footer-heading">DISCOVER</span><Link to="/shop">The Shop</Link><Link to="/stores">Independent Stores</Link><Link to="/academy">Academy</Link><Link to="/admissions">Admissions</Link><Link to="/services">Creative Services</Link><Link to="/blog">The Journal</Link><Link to="/affiliate">Affiliate Programme</Link><Link to="/seller-studio">Sell on MÉZORIA</Link><Link to="/website-builder">Website Studio</Link><Link to="/themes">Theme Market</Link></div>
          <div className="footer-link-column"><span className="footer-heading">YOUR MÉZORIA</span><Link to="/dashboard">My Account</Link>{user && <Link to="/my-services">My Service Enquiries</Link>}<Link to="/cart">Shopping Bag</Link><Link to="/community">Community</Link><Link to="/contact">Contact</Link></div>
          <div className="footer-link-column"><span className="footer-heading">INFORMATION</span><Link to="/shipping">Shipping</Link><Link to="/refund">Returns & Refunds</Link><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Service</Link><Link to="/cookies">Cookie Policy</Link><Link to="/privacy-request">Privacy requests</Link></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} MÉZORIA. ALL RIGHTS RESERVED.</span><span>MADE FOR WHAT'S NEXT.</span><a href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="IG Instagram">IG</a></div>
        <CookieConsent/>
      </footer>
      <div className="mz-opportunities">
        <button className="mz-opportunities-launch" type="button" aria-expanded={opportunitiesOpen} aria-controls="mz-opportunities-panel" onClick={() => setOpportunitiesOpen(value => !value)}>
          {opportunitiesOpen ? <X size={17}/> : <span aria-hidden="true">✦</span>}
          <span>{opportunitiesOpen ? 'Close' : 'Opportunities'}</span>
          {!opportunitiesOpen && <i aria-hidden="true"/>}
        </button>
        {opportunitiesOpen && <section className="mz-opportunities-panel" id="mz-opportunities-panel" aria-label="Explore MÉZORIA opportunities">
          <div className="mz-opportunities-heading"><span>YOUR NEXT STEP</span><strong>Find your place<br/>in the MÉZORIA world.</strong><button type="button" aria-label="Close opportunities" onClick={() => setOpportunitiesOpen(false)}><X size={16}/></button></div>
          <Link to="/admissions" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><GraduationCap size={17}/></span><span><b>Academy admissions</b><small>Find a learning pathway</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/affiliate" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><Users size={17}/></span><span><b>Become a partner</b><small>Apply to the affiliate programme</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/work-with-us" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><BriefcaseBusiness size={17}/></span><span><b>Work with MÉZORIA</b><small>Join the talent network</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/seller-studio" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><Store size={17}/></span><span><b>Open your store</b><small>Apply to become a seller</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/stores" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><Store size={17}/></span><span><b>Browse seller stores</b><small>Discover independent storefronts</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/services" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><BriefcaseBusiness size={17}/></span><span><b>Our services</b><small>Creative and digital support</small></span><ArrowUpRight size={15}/></Link>
          <Link to="/contact" onClick={() => setOpportunitiesOpen(false)}><span className="mz-opportunity-icon"><MessageCircle size={17}/></span><span><b>Contact MÉZORIA</b><small>Get help and ask a question</small></span><ArrowUpRight size={15}/></Link>
          <p>Explore opportunities at your own pace. Applications are reviewed separately.</p>
        </section>}
      </div>
      <a className="mezoria-whatsapp-float" href="https://wa.me/923042228767?text=Assalam-o-alaikum%20M%C3%89ZORIA%2C%20I%20need%20help." target="_blank" rel="noreferrer" aria-label="Chat with us — MÉZORIA on WhatsApp" style={{ position: 'fixed', right: '22px', bottom: '22px', zIndex: 119, display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '13px 18px', borderRadius: '999px', background: '#1f9d60', color: '#fff', textDecoration: 'none', boxShadow: '0 8px 28px rgba(0,0,0,.24)', fontWeight: 600 }}><MessageCircle size={20}/> Chat with us</a>
    </div>
  );
}

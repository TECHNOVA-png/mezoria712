import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, MoveUpRight, Sparkles } from 'lucide-react';
import { getPublishedProducts } from '../../services/productService';
import type { Product } from '../../types';

type Props = { heroImage: string };
const questions = [
  { q: 'What is MÉZORIA?', a: 'MÉZORIA is a creative digital ecosystem bringing together thoughtfully made products, learning experiences and services in one place.' },
  { q: 'Do you ship physical products internationally?', a: 'Physical hoodie orders are currently available within Pakistan. Digital products can be purchased and accessed from anywhere supported by our checkout.' },
  { q: 'How do digital product downloads work?', a: 'After you place an order, submit your payment proof. Once the payment is reviewed and approved, eligible downloads appear in your account.' },
  { q: 'Can I join the Academy or request a service?', a: 'Yes. Explore the Academy for learning opportunities or visit Services to share your project requirements with our team.' },
  { q: 'How does the affiliate programme work?', a: 'Approved affiliates receive a unique referral link and can track eligible referrals and commissions through their account dashboard.' },
];
const looks = [
  { name: 'THE EVERYDAY EDIT', note: 'Relaxed layers · Soft neutrals', image: '/product-covers/skull-roses-men.jpg', tone: 'look-sand' },
  { name: 'THE STREET EDIT', note: 'Graphic statement · Easy fit', image: '/product-covers/brave-sword.jpg', tone: 'look-rose' },
  { name: 'THE CUSTOM EDIT', note: 'Personal detail · Made yours', image: '/product-covers/custom-eyes-hoodie.jpg', tone: 'look-cream' },
];

function TopographicMark() {
  return <svg className="topographic-mark" viewBox="0 0 620 620" fill="none" aria-hidden="true">
    {Array.from({ length: 15 }, (_, i) => <ellipse key={i} cx="310" cy="310" rx={90 + i * 18} ry={120 + i * 14} transform="rotate(-28 310 310)" stroke="currentColor" strokeWidth=".7" opacity={.13 - i * .005}/>)}
  </svg>;
}

export default function HomePage({ heroImage }: Props) {
  const heroRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroArtY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -34]);
  const heroArtScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 0.96]);
  const heroArtRotateX = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, 3]);
  const [activeLook, setActiveLook] = useState(0);
  const [hoodies, setHoodies] = useState<Product[]>([]);
  const [hoodiesLoading, setHoodiesLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void getPublishedProducts().then((result) => {
      if (!active) return;
      setHoodies((result.products ?? []).filter((product) => product.product_type === 'physical'));
      setHoodiesLoading(false);
    }).catch(() => {
      if (active) setHoodiesLoading(false);
    });
    return () => { active = false; };
  }, []);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const look = looks[activeLook];

  return (
    <div className="home-editorial">
      <section className="norden-hero" ref={heroRef}>
        <TopographicMark/>
        <div className="hero-kicker"><span>AN INDEPENDENT CREATIVE ECOSYSTEM</span><span>EST. 2026 · ONLINE WORLDWIDE</span></div>
        <div className="norden-hero-grid">
          <div className="norden-copy">
            <p className="norden-overline">A LITTLE MORE POSSIBILITY.</p>
            <h1>Make space<br/>for <em>what's next.</em></h1>
            <p className="norden-description">A considered world of learning, design and digital essentials — created to move with your ideas.</p>
            <div className="norden-actions"><Link to="/shop" className="button-burgundy">Explore MÉZORIA <ArrowUpRight size={16}/></Link><Link to="/academy" className="text-arrow-link">Discover the Academy <ArrowRight size={15}/></Link></div>
            <div className="hero-index"><span>01 / 04</span><span>LEARN · CREATE · GROW</span></div>
          </div>
          <motion.div className="norden-art" style={{ y: heroArtY, scale: heroArtScale, rotateX: heroArtRotateX }}>
            <div className="hero-image-frame"><img src={heroImage} alt="MÉZORIA signature hoodie collection" fetchPriority="high" decoding="async" /></div>
            <div className="hero-image-caption"><span>THE MÉZORIA EDIT</span><span>DESIGNED FOR YOUR EVERYDAY ↗</span></div>
            <div className="hero-seal"><span>MAKE</span><b>ROOM</b><span>FOR MORE</span></div>
          </motion.div>
        </div>
        <div className="hero-bottomline"><span>THOUGHTFULLY MADE. OPEN TO THE WORLD.</span><a href="#virtualfit">SCROLL TO EXPLORE <ArrowDown size={13}/></a></div>
      </section>

      <section className="hanger-showcase" aria-labelledby="hanger-showcase-title">
        <div className="hanger-showcase-top"><span>THE MÉZORIA HOODIE EDIT · {hoodies.length.toString().padStart(2, '0')}</span><Link to="/shop?type=physical">VIEW THE COLLECTION <ArrowUpRight size={14}/></Link></div>
        <div className="hanger-showcase-heading"><p>THE PIECES WE KEEP COMING BACK TO</p><h2 id="hanger-showcase-title">A little room for<br/><em>your kind of style.</em></h2></div>
        <div className="hanger-rail hanger-product-rail" aria-label="MÉZORIA hoodie collection">
          <span className="hanger-rail-line" aria-hidden="true"/>
          {hoodiesLoading ? <p className="hanger-empty-state">Loading the hoodie collection…</p> : hoodies.length ? hoodies.map((product, i) => {
            const title = product.title.replace(/\s*[—-]?\s*mockups?/gi, '').trim();
            return <Link key={product.id} to={`/product/${encodeURIComponent(product.slug || product.id)}`} className="hanger-piece hanger-product-piece" aria-label={`Open ${title} product page`}>
              <span className="hanger-hook" aria-hidden="true"/><span className="hanger-shoulder" aria-hidden="true"/>
              {product.image_url ? <img src={product.image_url} alt={title} loading="lazy"/> : <span className="hanger-image-fallback">MÉZORIA</span>}
              <span className="hanger-piece-index">{(i + 1).toString().padStart(2, '0')}</span>
              <span className="hanger-product-name">{title}</span>
              <span className="hanger-product-price">{new Intl.NumberFormat('en-PK', { style: 'currency', currency: product.currency || 'PKR', maximumFractionDigits: 0 }).format(Number(product.sale_price ?? product.price ?? 0))}</span>
            </Link>;
          }) : <div className="hanger-empty-state"><p>New hoodie pieces are being prepared.</p><Link to="/shop?type=physical">Explore hoodies <ArrowUpRight size={14}/></Link></div>}
        </div>
        <div className="hanger-selection">
          <div><span>THE MÉZORIA HOODIE COLLECTION</span><h3>Choose a piece. Open its product page.</h3><p>See product photos, available sizes, colours and stock before ordering.</p></div>
          <Link to="/shop?type=physical" className="hanger-shop-link">VIEW ALL HOODIES <ArrowUpRight size={15}/></Link>
        </div>
        <p className="hanger-showcase-foot">PHYSICAL HOODIE ORDERS · PAKISTAN ONLY</p>
      </section>

      <motion.section className="manifesto-strip" initial={reduceMotion ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.65 }} transition={{ duration: 0.55, ease: "easeOut" }}><span>01 — THE MÉZORIA WORLD</span><p>Good ideas deserve <em>room to grow.</em></p><span>LEARN · CREATE · GROW</span></motion.section>

      <section className="virtualfit-section" id="virtualfit">
        <div className="section-intro"><span className="section-eyebrow">02 / VIRTUALFIT STUDIO</span><h2>Find your fit.<br/><em>Find your feeling.</em></h2><p>A closer look at the MÉZORIA hoodie edit. Switch between curated looks and discover the details that make each piece yours.</p></div>
        <div className="virtualfit-card">
          <div className="virtualfit-visual">
            <div className="virtualfit-glass-label"><Sparkles size={13}/> THE VIRTUALFIT EDIT</div>
            <AnimatePresence mode="wait"><motion.div key={look.name} className={`virtualfit-look ${look.tone}`} initial={{ opacity: 0, y: 14, scale: .985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: .985 }} transition={{ duration: .35 }}><img src={look.image} alt={look.name.toLowerCase().replaceAll(' ', ' ')}/><span className="look-index">0{activeLook + 1}</span></motion.div></AnimatePresence>
            <div className="virtualfit-corner-note">STYLE IS PERSONAL.<br/>MAKE IT YOURS.</div>
          </div>
          <div className="virtualfit-details">
            <span className="section-eyebrow">CURATED FOR YOU</span><h3>{look.name}</h3><p>{look.note}</p>
            <div className="look-selector" role="tablist" aria-label="Choose a VirtualFit look">{looks.map((item, i) => <button key={item.name} type="button" role="tab" aria-selected={activeLook === i} className={activeLook === i ? 'look-dot is-active' : 'look-dot'} onClick={() => setActiveLook(i)}><span>0{i + 1}</span>{item.name}</button>)}</div>
            <div className="virtualfit-note"><Check size={15}/><span>Explore the collection, choose your size and make it yours.</span></div>
            <Link to="/shop?type=physical" className="virtualfit-link">SHOP THE HOODIE EDIT <ArrowUpRight size={15}/></Link>
          </div>
        </div>
        <p className="virtualfit-disclaimer">VirtualFit is a curated style preview. It does not currently generate a live body-accurate try-on.</p>
      </section>

      <motion.section className="home-pillars" initial={reduceMotion ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.18 }} transition={{ duration: 0.6, ease: "easeOut" }}>
        <div className="pillars-heading"><span className="section-eyebrow">03 / EXPLORE THE ECOSYSTEM</span><h2>Different paths.<br/><em>One place to begin.</em></h2></div>
        <div className="pillar-list">
          <Link to="/shop" className="pillar-row"><span>01</span><div><h3>The Shop</h3><p>Digital essentials and signature pieces.</p></div><MoveUpRight size={21}/></Link>
          <Link to="/academy" className="pillar-row"><span>02</span><div><h3>The Academy</h3><p>Learn new skills and build your next chapter.</p></div><MoveUpRight size={21}/></Link>
          <Link to="/services" className="pillar-row"><span>03</span><div><h3>Creative Services</h3><p>Thoughtful digital work for growing ideas.</p></div><MoveUpRight size={21}/></Link>
          <Link to="/affiliate" className="pillar-row"><span>04</span><div><h3>Affiliate Programme</h3><p>Share what you love and earn on eligible referrals.</p></div><MoveUpRight size={21}/></Link>
        </div>
      </motion.section>

      <section className="faq-section">
        <div className="faq-heading"><span className="section-eyebrow">04 / GOOD TO KNOW</span><h2>A few things,<br/><em>answered.</em></h2><p>Everything you need to know before you explore.</p><Link to="/contact" className="text-arrow-link">Still have a question? Contact us <ArrowUpRight size={15}/></Link></div>
        <div className="faq-list">{questions.map((item, i) => <div className={openFaq === i ? 'faq-item is-open' : 'faq-item'} key={item.q}><button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)}><span className="faq-number">0{i + 1}</span><span>{item.q}</span><span className="faq-toggle">{openFaq === i ? '−' : '+'}</span></button><AnimatePresence initial={false}>{openFaq === i && <motion.div className="faq-answer" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .25 }}><p>{item.a}</p></motion.div>}</AnimatePresence></div>)}</div>
      </section>

      <motion.section className="home-final-cta" initial={reduceMotion ? false : { opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.6, ease: "easeOut" }}><span className="section-eyebrow">YOUR NEXT CHAPTER STARTS HERE</span><h2>Start with an idea.<br/><em>See where it takes you.</em></h2><Link to="/shop" className="button-cream">Explore MÉZORIA <ArrowUpRight size={16}/></Link><span className="cta-side-note">A GLOBAL COMMUNITY<br/>OF LEARNERS & CREATORS</span></motion.section>
    </div>
  );
}

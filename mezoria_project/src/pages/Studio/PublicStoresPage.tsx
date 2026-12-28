import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Store } from 'lucide-react';
import { supabase } from '../../config/supabase';

type PublicStore = { id: string; name: string; slug: string };

export default function PublicStoresPage() {
  const [stores, setStores] = useState<PublicStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadStores() {
      if (!supabase) {
        setError('The store directory is temporarily unavailable.');
        setLoading(false);
        return;
      }
      const { data, error: queryError } = await supabase
        .from('seller_stores')
        .select('id,name,slug')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(60);
      if (!active) return;
      if (queryError) setError('Public stores could not be loaded right now. Please try again shortly.');
      else setStores((data || []) as PublicStore[]);
      setLoading(false);
    }
    void loadStores();
    return () => { active = false; };
  }, []);

  return <main className="content-section" style={{ maxWidth: 1120, margin: '0 auto' }}>
    <section className="page-intro">
      <span className="eyebrow">MÉZORIA STORE DIRECTORY</span>
      <h1>Discover independent brands.</h1>
      <p>Explore public storefronts created by independent sellers in the MÉZORIA community.</p>
      <Link className="pill-button" to="/seller-studio">Open your own store <ArrowUpRight size={15}/></Link>
    </section>
    {loading ? <p role="status">Loading public stores…</p> : error ? <div className="glass-panel info-panel" role="status"><p>{error}</p></div> : stores.length === 0 ? <section className="glass-panel info-panel"><Store size={24}/><h2>The directory is growing.</h2><p>New independent storefronts will appear here after they are approved and published.</p><Link to="/seller-studio">Create a store ↗</Link></section> : <section aria-label="Published independent stores" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,250px),1fr))', gap: 16 }}>
      {stores.map(store => <article key={store.id} className="glass-panel info-panel" style={{ display: 'flex', flexDirection: 'column', minHeight: 190 }}>
        <span className="eyebrow">INDEPENDENT STORE</span>
        <h2 style={{ fontFamily: 'Georgia,serif', fontSize: 27 }}>{store.name}</h2>
        <p style={{ opacity: .72, overflowWrap: 'anywhere' }}>mezoria.store/s/{store.slug}</p>
        <div style={{ marginTop: 'auto' }}><Link className="small-button" to={'/s/' + encodeURIComponent(store.slug)}>Visit storefront <ArrowUpRight size={14}/></Link></div>
      </article>)}
    </section>}
  </main>;
}

import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Stats = { products: number; courses: number; orders: number; newMessages: number };
const initial: Stats = { products: 0, courses: 0, orders: 0, newMessages: 0 };

export function AdminOverview() {
  const [stats, setStats] = useState(initial);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) { setBusy(false); setError('Supabase is not configured.'); return; }
    async function load() {
      const [products, courses, orders, messages] = await Promise.all([
        supabase!.from('products').select('id', { count: 'exact', head: true }),
        supabase!.from('courses').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('id', { count: 'exact', head: true }),
        supabase!.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
      ]);
      const failure = [products, courses, orders, messages].find(x => x.error);
      if (!active) return;
      if (failure?.error) setError(failure.error.message);
      setStats({ products: products.count || 0, courses: courses.count || 0, orders: orders.count || 0, newMessages: messages.count || 0 });
      setBusy(false);
    }
    void load();
    return () => { active = false; };
  }, []);
  const cards: [string, number][] = [['Products', stats.products], ['Courses', stats.courses], ['Orders', stats.orders], ['New enquiries', stats.newMessages]];
  return <section className="admin-module"><h2>Overview</h2>{error && <p role="alert">{error}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 12 }}>
      {cards.map(([label, value]) => <article key={label} className="glass-card" style={{ padding: 18, borderRadius: 16 }}>
        <span style={{ opacity: .7, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
        <strong style={{ display: 'block', fontSize: 30, marginTop: 8 }}>{busy ? '—' : value}</strong>
      </article>)}
    </div></section>;
}

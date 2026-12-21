import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Stats = { products: number; courses: number; orders: number; pendingOrders: number; paidOrders: number; newMessages: number; paidRevenue: number; currency: string };
const initial: Stats = { products: 0, courses: 0, orders: 0, pendingOrders: 0, paidOrders: 0, newMessages: 0, paidRevenue: 0, currency: 'PKR' };

export function AdminOverview() {
  const [stats, setStats] = useState(initial);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) { setBusy(false); setError('Supabase is not configured.'); return; }
    async function load() {
      const [products, courses, orders, pendingOrders, paidOrders, messages, paidRows] = await Promise.all([
        supabase!.from('products').select('id', { count: 'exact', head: true }),
        supabase!.from('courses').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase!.from('orders').select('id', { count: 'exact', head: true }).in('status', ['paid','processing','fulfilled']),
        supabase!.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        supabase!.from('orders').select('total,currency').in('status', ['paid','processing','fulfilled']).limit(1000),
      ]);
      const failure = [products, courses, orders, pendingOrders, paidOrders, messages, paidRows].find(x => x.error);
      if (!active) return;
      if (failure?.error) setError(failure.error.message);
      const paid = paidRows.data || []; const currencies = Array.from(new Set(paid.map((x:any)=>x.currency||'PKR'))); const revenue = paid.reduce((sum:number,x:any)=>sum+Number(x.total||0),0); setStats({ products: products.count || 0, courses: courses.count || 0, orders: orders.count || 0, pendingOrders: pendingOrders.count || 0, paidOrders: paidOrders.count || 0, newMessages: messages.count || 0, paidRevenue: revenue, currency: currencies.length===1?currencies[0]:'Mixed currencies' });
      setBusy(false);
    }
    void load();
    return () => { active = false; };
  }, []);
  const cards: [string, string | number][] = [['Products', stats.products], ['Courses', stats.courses], ['All orders', stats.orders], ['Pending orders', stats.pendingOrders], ['Paid / processing', stats.paidOrders], ['New enquiries', stats.newMessages], ['Recorded paid revenue', new Intl.NumberFormat('en-PK',{maximumFractionDigits:2}).format(stats.paidRevenue)+' '+stats.currency]];
  return <section className="admin-module"><h2>Overview</h2>{error && <p role="alert">{error}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 12 }}>
      {cards.map(([label, value]) => <article key={label} className="glass-card" style={{ padding: 18, borderRadius: 16 }}>
        <span style={{ opacity: .7, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
        <strong style={{ display: 'block', fontSize: 30, marginTop: 8 }}>{busy ? '—' : value}</strong>
      </article>)}
    </div></section>;
}

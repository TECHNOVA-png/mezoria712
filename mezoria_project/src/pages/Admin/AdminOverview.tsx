import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type OrderRow = { created_at: string; total: number | string | null; currency: string | null; status: string };
type ActivityRow = { created_at: string; status?: string };
type Stats = {
  products: number; courses: number; orders: number; pendingOrders: number; paidOrders: number;
  newMessages: number; affiliates: number; clicks30d: number; conversions30d: number;
  revenueByCurrency: Record<string, number>;
};
type Point = { label: string; orders: number; clicks: number; conversions: number };

const initial: Stats = {
  products: 0, courses: 0, orders: 0, pendingOrders: 0, paidOrders: 0,
  newMessages: 0, affiliates: 0, clicks30d: 0, conversions30d: 0, revenueByCurrency: {},
};
const paidStatuses = ['paid', 'processing', 'fulfilled'];
const money = (value: number, currency: string) => new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value) + ' ' + currency;

export function AdminOverview() {
  const [stats, setStats] = useState(initial);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [clickRows, setClickRows] = useState<ActivityRow[]>([]);
  const [conversionRows, setConversionRows] = useState<ActivityRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) { setBusy(false); setError('Supabase is not configured.'); return; }
    async function load() {
      setBusy(true); setError('');
      const since = new Date(); since.setDate(since.getDate() - 29); since.setHours(0, 0, 0, 0);
      const [products, courses, allOrders, pending, paid, messages, affiliates, orderRows, clicks, conversions] = await Promise.all([
        supabase!.from('products').select('id', { count: 'exact', head: true }),
        supabase!.from('courses').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase!.from('orders').select('id', { count: 'exact', head: true }).in('status', paidStatuses),
        supabase!.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        supabase!.from('affiliates').select('id', { count: 'exact', head: true }),
        supabase!.from('orders').select('created_at,total,currency,status').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(2000),
        supabase!.from('affiliate_clicks').select('created_at').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(5000),
        supabase!.from('affiliate_conversions').select('created_at,status').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(2000),
      ]);
      if (!active) return;
      const failed = [products, courses, allOrders, pending, paid, messages, affiliates, orderRows, clicks, conversions].find(x => x.error);
      if (failed?.error) setError('Some analytics could not be loaded: ' + failed.error.message);
      const recentOrders = (orderRows.data || []) as OrderRow[];
      const recentClicks = (clicks.data || []) as ActivityRow[];
      const recentConversions = (conversions.data || []) as ActivityRow[];
      const revenueByCurrency: Record<string, number> = {};
      recentOrders.filter(o => paidStatuses.includes(o.status)).forEach(o => {
        const currency = o.currency || 'PKR';
        revenueByCurrency[currency] = (revenueByCurrency[currency] || 0) + Number(o.total || 0);
      });
      setOrders(recentOrders); setClickRows(recentClicks); setConversionRows(recentConversions);
      setStats({
        products: products.count || 0, courses: courses.count || 0, orders: allOrders.count || 0,
        pendingOrders: pending.count || 0, paidOrders: paid.count || 0, newMessages: messages.count || 0,
        affiliates: affiliates.count || 0, clicks30d: recentClicks.length,
        conversions30d: recentConversions.filter(x => !x.status || ['paid', 'approved', 'completed'].includes(x.status)).length,
        revenueByCurrency,
      });
      setBusy(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  const points = useMemo<Point[]>(() => {
    const result: Point[] = [];
    const now = new Date();
    for (let offset = 6; offset >= 0; offset--) {
      const day = new Date(now); day.setDate(now.getDate() - offset);
      const key = day.toISOString().slice(0, 10);
      const count = (rows: ActivityRow[]) => rows.filter(row => row.created_at.slice(0, 10) === key).length;
      result.push({
        label: day.toLocaleDateString(undefined, { weekday: 'short' }),
        orders: count(orders), clicks: count(clickRows), conversions: count(conversionRows),
      });
    }
    return result;
  }, [orders, clickRows, conversionRows]);
  const maxActivity = Math.max(1, ...points.flatMap(p => [p.orders, p.clicks, p.conversions]));
  const cards: [string, number][] = [
    ['Products', stats.products], ['Courses', stats.courses], ['All orders', stats.orders],
    ['Pending orders', stats.pendingOrders], ['Paid / processing', stats.paidOrders],
    ['New enquiries', stats.newMessages], ['Affiliate partners', stats.affiliates],
    ['Affiliate clicks · 30 days', stats.clicks30d], ['Conversions · 30 days', stats.conversions30d],
  ];

  return <section className="admin-module">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><h2>Business overview</h2><p>Live totals and the latest 30-day activity from your connected records.</p></div>
      <button type="button" className="small-button" onClick={() => window.location.reload()}>Refresh overview</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 12 }}>
      {cards.map(([label, value]) => <article key={label} className="glass-card" style={{ padding: 18, borderRadius: 16 }}>
        <span style={{ opacity: .7, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
        <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>{busy ? '—' : value.toLocaleString()}</strong>
      </article>)}
    </div>
    <article className="glass-card" style={{ padding: 20, borderRadius: 18, marginTop: 16 }}>
      <h3>Traffic & sales · last 7 days</h3>
      <p style={{ opacity: .7, fontSize: 12 }}>Daily recorded orders, affiliate clicks and conversions. No estimated or fabricated activity.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 8, alignItems: 'end', minHeight: 175, marginTop: 18 }}>
        {points.map(point => <div key={point.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <div title={`Orders: ${point.orders} · Clicks: ${point.clicks} · Conversions: ${point.conversions}`} style={{ height: 125, width: '100%', display: 'flex', alignItems: 'end', justifyContent: 'center', gap: 3 }}>
            {(['orders', 'clicks', 'conversions'] as const).map((key, index) => <div key={key} style={{ flex: 1, maxWidth: 16, height: `${Math.max(point[key] ? 5 : 2, point[key] / maxActivity * 100)}%`, borderRadius: '5px 5px 1px 1px', background: index === 0 ? '#4B1024' : index === 1 ? '#C5A477' : '#887A8A', opacity: point[key] ? 1 : .22 }} />)}
          </div>
          <small style={{ fontSize: 10 }}>{point.label}</small>
        </div>)}
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, marginTop: 12 }}>
        <span>■ Orders</span><span style={{ color: '#C5A477' }}>■ Affiliate clicks</span><span style={{ color: '#887A8A' }}>■ Conversions</span>
      </div>
    </article>
    <article className="glass-card" style={{ padding: 20, borderRadius: 18, marginTop: 16 }}>
      <h3>Recorded paid revenue · last 30 days</h3>
      {busy ? <p>Loading revenue…</p> : Object.keys(stats.revenueByCurrency).length
        ? <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{Object.entries(stats.revenueByCurrency).map(([currency, amount]) => <strong key={currency} style={{ fontSize: 22 }}>{money(amount, currency)}</strong>)}</div>
        : <p>No paid revenue recorded in the last 30 days.</p>}
      <small style={{ opacity: .7 }}>Currencies are kept separate; amounts are not converted using an assumed exchange rate.</small>
    </article>
  </section>;
}

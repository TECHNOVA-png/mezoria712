import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type OrderRow = { created_at: string; total: number | string | null; currency: string | null; status: string };
type ActivityRow = { created_at: string; status?: string };
type RegistrationRow = { created_at: string };
type FinanceRiskRow = { reconciliation_status: string; amount?: number; gross_refund?: number; currency: string };
type Stats = {
  products: number; courses: number; orders: number; pendingOrders: number; paidOrders: number;
  registrations: number; newMessages: number; affiliates: number; clicks30d: number; conversions30d: number;
  revenueByCurrency: Record<string, number>;
};
type Point = { label: string; orders: number; clicks: number; conversions: number; registrations: number };

const initial: Stats = {
  products: 0, courses: 0, orders: 0, pendingOrders: 0, paidOrders: 0, registrations: 0,
  newMessages: 0, affiliates: 0, clicks30d: 0, conversions30d: 0, revenueByCurrency: {},
};
const paidStatuses = ['paid', 'processing', 'fulfilled'];
const money = (value: number, currency: string) => new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value) + ' ' + currency;

export function AdminOverview() {
  const [stats, setStats] = useState(initial);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [clickRows, setClickRows] = useState<ActivityRow[]>([]);
  const [conversionRows, setConversionRows] = useState<ActivityRow[]>([]);
  const [registrationRows, setRegistrationRows] = useState<RegistrationRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [financeRisk, setFinanceRisk] = useState<{ payouts: FinanceRiskRow[]; refunds: FinanceRiskRow[] } | null>(null);

  const load = useCallback(async () => {
    if (!supabase) { setBusy(false); setError('Supabase is not configured.'); return; }
    setBusy(true); setError('');
    try {
      const since = new Date(); since.setDate(since.getDate() - 29); since.setHours(0, 0, 0, 0);
      const [products, courses, allOrders, pending, paid, registrations, messages, affiliates, orderRows, clicks, conversions, registrationActivity] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase.from('courses').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', paidStatuses),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        supabase.from('affiliates').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('created_at,total,currency,status').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(2000),
        supabase.from('affiliate_clicks').select('created_at').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(5000),
        supabase.from('affiliate_conversions').select('created_at,status').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(2000),
        supabase.from('profiles').select('created_at').gte('created_at', since.toISOString()).order('created_at', { ascending: true }).limit(5000),
      ]);
      const failed = [products, courses, allOrders, pending, paid, registrations, messages, affiliates, orderRows, clicks, conversions, registrationActivity].find(x => x.error);
      if (failed?.error) throw failed.error;

      const recentOrders = (orderRows.data || []) as OrderRow[];
      const recentClicks = (clicks.data || []) as ActivityRow[];
      const recentConversions = (conversions.data || []) as ActivityRow[];
      const recentRegistrations = (registrationActivity.data || []) as RegistrationRow[];
      const revenueByCurrency: Record<string, number> = {};
      recentOrders.filter(o => paidStatuses.includes(o.status)).forEach(o => {
        const currency = o.currency || 'PKR';
        revenueByCurrency[currency] = (revenueByCurrency[currency] || 0) + Number(o.total || 0);
      });
      setOrders(recentOrders); setClickRows(recentClicks); setConversionRows(recentConversions); setRegistrationRows(recentRegistrations);
      setStats({
        products: products.count || 0, courses: courses.count || 0, orders: allOrders.count || 0,
        pendingOrders: pending.count || 0, paidOrders: paid.count || 0, registrations: registrations.count || 0,
        newMessages: messages.count || 0, affiliates: affiliates.count || 0, clicks30d: recentClicks.length,
        conversions30d: recentConversions.filter(x => !x.status || ['paid', 'approved', 'completed'].includes(x.status)).length,
        revenueByCurrency,
      });
      // Finance risk panels are best-effort: staged finance migrations must not blank the core overview.
      const [payoutRisk, refundRisk] = await Promise.allSettled([
        supabase.rpc('admin_list_seller_payout_reconciliation'),
        supabase.rpc('admin_list_seller_refund_reconciliation'),
      ]);
      const payouts = payoutRisk.status === 'fulfilled' && !payoutRisk.value.error && Array.isArray(payoutRisk.value.data) ? payoutRisk.value.data as FinanceRiskRow[] : [];
      const refunds = refundRisk.status === 'fulfilled' && !refundRisk.value.error && Array.isArray(refundRisk.value.data) ? refundRisk.value.data as FinanceRiskRow[] : [];
      setFinanceRisk(payoutRisk.status === 'fulfilled' && !payoutRisk.value.error && refundRisk.status === 'fulfilled' && !refundRisk.value.error ? { payouts, refunds } : null);
    } catch {
      setError('The requested operation could not be completed. Please refresh and try again.');
    } finally {
      setBusy(false);
    }
  }, []);


  useEffect(() => { void load(); }, [load]);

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
        registrations: registrationRows.filter(row => row.created_at.slice(0, 10) === key).length,
      });
    }
    return result;
  }, [orders, clickRows, conversionRows, registrationRows]);
  const maxActivity = Math.max(1, ...points.flatMap(p => [p.orders, p.clicks, p.conversions, p.registrations]));
  const cards: [string, number][] = [
    ['All orders', stats.orders], ['Pending orders', stats.pendingOrders],
    ['Paid / processing', stats.paidOrders], ['New enquiries', stats.newMessages],
    ['Products', stats.products], ['Courses', stats.courses],
    ['Registered learners', stats.registrations], ['Affiliate partners', stats.affiliates],
    ['Affiliate clicks · 30 days', stats.clicks30d], ['Conversions · 30 days', stats.conversions30d],
  ];

  return <section className="admin-module admin-overview-module">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><h2>Business overview</h2><p>Live totals and the latest 30-day activity from connected records.</p></div>
      <button type="button" className="small-button" onClick={() => void load()} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh overview'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="admin-overview-stats" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 12 }}>
      {cards.map(([label, value],index) => <article key={label} className="glass-card" style={{ padding: 18, borderRadius: 16, borderTop:'4px solid '+['#4B1024','#C58A3A','#23865B','#B75A69','#526E9D','#887A8A','#3F8B91','#C5A477','#6887B7','#4E9670'][index] }}>
        <span style={{ opacity: .78, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</span>
        <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>{busy ? '—' : value.toLocaleString()}</strong>
      </article>)}
      {Object.entries(stats.revenueByCurrency).map(([currency,amount])=><article key={'revenue-'+currency} className="glass-card" style={{padding:18,borderRadius:16,borderTop:'4px solid #C5A477',background:'linear-gradient(145deg,#fff9ef,#fff)'}}>
        <span style={{opacity:.78,fontSize:11,textTransform:'uppercase',letterSpacing:1}}>Paid revenue · {currency}</span>
        <strong style={{display:'block',fontSize:25,marginTop:8}}>{busy?'—':money(amount,currency)}</strong>
        <small>Last 30 days · recorded paid orders</small>
      </article>)}
    </div>
    <details className="admin-overview-detail" style={{marginTop:14,border:'1px solid #e7d9cf',borderRadius:16,background:'#fffdf9',overflow:'hidden'}}>
      <summary style={{cursor:'pointer',padding:'16px 18px',fontWeight:700,color:'#4B1024'}}>Weekly activity & trends</summary>
      <details className="admin-overview-detail" style={{marginTop:14,border:'1px solid #e7d9cf',borderRadius:16,background:'#fffdf9',overflow:'hidden'}}>
      <summary style={{cursor:'pointer',padding:'16px 18px',fontWeight:700,color:'#4B1024'}}>Seller finance reconciliation & exceptions</summary>
      <details className="admin-overview-detail" style={{marginTop:14,border:'1px solid #e7d9cf',borderRadius:16,background:'#fffdf9',overflow:'hidden'}}>
      <summary style={{cursor:'pointer',padding:'16px 18px',fontWeight:700,color:'#4B1024'}}>Paid revenue details · last 30 days</summary>
      <article className="glass-card" style={{ padding: 20, borderRadius: 18, marginTop: 16 }}>
      <h3>Registrations, traffic & sales · last 7 days</h3>
      <p style={{ opacity: .7, fontSize: 12 }}>Daily recorded orders, new learner profiles, affiliate clicks and conversions. Visitor/page-view analytics are not yet instrumented, so no visitor totals are fabricated.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 8, alignItems: 'end', minHeight: 175, marginTop: 18 }}>
        {points.map(point => <div key={point.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <div title={`Orders: ${point.orders} · Registrations: ${point.registrations} · Clicks: ${point.clicks} · Conversions: ${point.conversions}`} style={{ height: 125, width: '100%', display: 'flex', alignItems: 'end', justifyContent: 'center', gap: 3 }}>
            {(['orders', 'registrations', 'clicks', 'conversions'] as const).map((key, index) => <div key={key} style={{ flex: 1, maxWidth: 16, height: `${Math.max(point[key] ? 5 : 2, point[key] / maxActivity * 100)}%`, borderRadius: '5px 5px 1px 1px', background: ['#4B1024', '#B88B62', '#C5A477', '#887A8A'][index], opacity: point[key] ? 1 : .22 }} />)}
          </div>
          <small style={{ fontSize: 10 }}>{point.label}</small>
        </div>)}
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, marginTop: 12 }}>
        <span>■ Orders</span><span>■ Registrations</span><span style={{ color: '#C5A477' }}>■ Affiliate clicks</span><span style={{ color: '#887A8A' }}>■ Conversions</span>
      </div>
    </article></details></details></details>
    <article className="glass-card" style={{ padding: 20, borderRadius: 18, marginTop: 16 }}>
      <h3>Seller finance risk · reconciliation</h3>
      {financeRisk ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
        <div><small>Payout ledger exceptions</small><strong style={{ display: 'block', fontSize: 25 }}>{financeRisk.payouts.filter(row => row.reconciliation_status !== 'matched').length}</strong></div>
        <div><small>Refund ledger exceptions</small><strong style={{ display: 'block', fontSize: 25 }}>{financeRisk.refunds.filter(row => row.reconciliation_status !== 'matched').length}</strong></div>
        {(['PKR', 'USD'] as const).map(currency => <div key={currency}><small>{currency} exception exposure</small><strong style={{ display: 'block', fontSize: 19 }}>{money(
          financeRisk.payouts.filter(row => row.currency === currency && row.reconciliation_status !== 'matched').reduce((sum, row) => sum + Number(row.amount || 0), 0) +
          financeRisk.refunds.filter(row => row.currency === currency && row.reconciliation_status !== 'matched').reduce((sum, row) => sum + Number(row.gross_refund || 0), 0), currency)}</strong></div>)}
      </div> : <p>Finance reconciliation summary is unavailable. Open the payout/refund review queues to inspect their status.</p>}
      <small style={{ opacity: .7 }}>Exception exposure combines recorded payout and refund amounts; currencies stay separate. This is an audit indicator, not a cash balance or transfer instruction.</small>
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

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type Profile = { id: string; full_name: string | null; phone: string | null; avatar_url: string | null; created_at: string };
type Role = { user_id: string; role: string };
type CountRow = { user_id: string };

const PAGE_SIZE = 25;

export function AdminUsersManager() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [orders, setOrders] = useState<CountRow[]>([]);
  const [enrollments, setEnrollments] = useState<CountRow[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setBusy(false);
      setError('Supabase is not configured.');
      return;
    }
    setBusy(true);
    setError('');
    const [profileResult, roleResult, orderResult, enrollmentResult] = await Promise.all([
      supabase.from('profiles').select('id,full_name,phone,avatar_url,created_at').order('created_at', { ascending: false }).limit(1000),
      supabase.from('user_roles').select('user_id,role').limit(2000),
      supabase.from('orders').select('user_id').not('user_id', 'is', null).limit(5000),
      supabase.from('enrollments').select('user_id').limit(5000),
    ]);
    const errors = [profileResult.error, roleResult.error, orderResult.error, enrollmentResult.error].filter(Boolean);
    if (errors.length) setError(errors.map(item => item?.message).join(' · '));
    setProfiles((profileResult.data || []) as Profile[]);
    setRoles((roleResult.data || []) as Role[]);
    setOrders((orderResult.data || []) as CountRow[]);
    setEnrollments((enrollmentResult.data || []) as CountRow[]);
    setBusy(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const roleByUser = useMemo(() => new Map(roles.map(item => [item.user_id, item.role])), [roles]);
  const activityByUser = useMemo(() => {
    const result = new Map<string, { orders: number; enrollments: number }>();
    const ensure = (id: string) => {
      const current = result.get(id) || { orders: 0, enrollments: 0 };
      result.set(id, current);
      return current;
    };
    orders.forEach(item => { if (item.user_id) ensure(item.user_id).orders += 1; });
    enrollments.forEach(item => { if (item.user_id) ensure(item.user_id).enrollments += 1; });
    return result;
  }, [orders, enrollments]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const rows = profiles.filter(profile => {
      const role = roleByUser.get(profile.id) || 'student';
      const matchesQuery = !term || [profile.full_name, profile.phone, profile.id, role].some(value => value?.toLowerCase().includes(term));
      return matchesQuery && (roleFilter === 'all' || role === roleFilter);
    });
    return rows.sort((a, b) => {
      if (sort === 'name') return (a.full_name || '').localeCompare(b.full_name || '');
      if (sort === 'orders') return (activityByUser.get(b.id)?.orders || 0) - (activityByUser.get(a.id)?.orders || 0);
      if (sort === 'enrollments') return (activityByUser.get(b.id)?.enrollments || 0) - (activityByUser.get(a.id)?.enrollments || 0);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [profiles, roleByUser, activityByUser, query, roleFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const adminCount = roles.filter(item => item.role === 'admin').length;
  const roleOptions = Array.from(new Set(roles.map(item => item.role))).sort();

  useEffect(() => { setPage(0); }, [query, roleFilter, sort]);

  return (
    <section className="admin-module">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2>Users & learners</h2>
          <p>Review registered profiles, account roles, order activity and course enrolments. Authentication emails are intentionally not exposed by the public profile table.</p>
        </div>
        <button type="button" className="small-button" onClick={() => void load()} disabled={busy}>{busy ? 'Loading…' : 'Refresh users'}</button>
      </div>

      <div className="admin-stats-grid">
        <article className="admin-stat-card"><span>Profiles loaded</span><strong>{profiles.length}</strong></article>
        <article className="admin-stat-card"><span>Admin roles</span><strong>{adminCount}</strong></article>
        <article className="admin-stat-card"><span>Orders linked</span><strong>{orders.length}</strong></article>
        <article className="admin-stat-card"><span>Course enrolments</span><strong>{enrollments.length}</strong></article>
      </div>

      <div className="admin-actions" style={{ alignItems: 'end', marginBottom: 16 }}>
        <label style={{ flex: '2 1 240px' }}>Search users
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, phone, account ID or role…" />
        </label>
        <label style={{ flex: '1 1 150px' }}>Role
          <select value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
            <option value="all">All roles</option>
            {roleOptions.map(role => <option key={role} value={role}>{role.replace(/_/g, ' ')}</option>)}
            {!roleOptions.includes('student') && <option value="student">student (default)</option>}
          </select>
        </label>
        <label style={{ flex: '1 1 160px' }}>Sort by
          <select value={sort} onChange={event => setSort(event.target.value)}>
            <option value="newest">Newest joined</option>
            <option value="name">Name A–Z</option>
            <option value="orders">Most orders</option>
            <option value="enrollments">Most enrolments</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="notice">{error}</p>}
      {busy ? <p>Loading learner profiles…</p> : visible.length ? visible.map(profile => {
        const activity = activityByUser.get(profile.id) || { orders: 0, enrollments: 0 };
        const role = roleByUser.get(profile.id) || 'student';
        return (
          <article className="order-card" key={profile.id}>
            <div style={{ minWidth: 0, width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong>{profile.full_name || 'Learner profile'}</strong>
                <span className="status-badge">{role.replace(/_/g, ' ')}</span>
              </div>
              <p style={{ overflowWrap: 'anywhere' }}>{profile.id}</p>
              <small>{profile.phone || 'No phone added'} · Joined {new Date(profile.created_at).toLocaleDateString()}</small>
              <p style={{ marginBottom: 0 }}>{activity.orders} orders · {activity.enrollments} course enrolments</p>
            </div>
          </article>
        );
      }) : <p>No matching learner profiles found.</p>}

      {!busy && filtered.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
          <small>Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length} matching profiles · up to 1,000 recent profiles loaded</small>
          <div className="admin-actions">
            <button type="button" className="small-button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))}>Previous</button>
            <small>Page {page + 1} of {totalPages}</small>
            <button type="button" className="small-button" disabled={page + 1 >= totalPages} onClick={() => setPage(value => Math.min(totalPages - 1, value + 1))}>Next</button>
          </div>
        </div>
      )}

      <small>Read-only role visibility is enabled. Role changes, account suspension and auth email lookup remain excluded because they require a dedicated server-side admin action; no client-side privilege escalation is permitted.</small>
    </section>
  );
}

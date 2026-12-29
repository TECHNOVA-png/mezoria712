import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';

type Row = {
  id: string;
  status: string;
  enrolled_at: string;
  user_id: string;
  course_id: string;
  courses: { title: string } | null;
};
const PAGE_SIZE = 20;

export function AdminEnrollments() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); setError('Supabase is not configured.'); return; }
    setLoading(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('enrollments')
        .select('id,status,enrolled_at,user_id,course_id,courses(title)')
        .order('enrolled_at', { ascending: false })
        .limit(5000);
      if (error) setError('Course enrolments could not be loaded. Please refresh and try again.');
      else setRows((data || []) as unknown as Row[]);
    } catch (caught) {
      setError('Course enrolments could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach(row => map.set(row.course_id, row.courses?.title || 'Untitled course'));
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const statuses = useMemo(() => Array.from(new Set(rows.map(row => row.status))).sort(), [rows]);
  const activeCount = rows.filter(row => row.status === 'active').length;
  const pendingCount = rows.filter(row => row.status === 'pending').length;
  const inactiveCount = rows.length - activeCount - pendingCount;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter(row => {
      const matchesSearch = !term || [
        row.courses?.title, row.user_id, row.course_id, row.id, row.status,
      ].some(value => value?.toLowerCase().includes(term));
      return matchesSearch &&
        (statusFilter === 'all' || row.status === statusFilter) &&
        (courseFilter === 'all' || row.course_id === courseFilter);
    });
  }, [rows, query, statusFilter, courseFilter]);

  const courseSummary = useMemo(() => courseOptions.map(([id, title]) => ({
    id, title, total: rows.filter(row => row.course_id === id).length,
    active: rows.filter(row => row.course_id === id && row.status === 'active').length,
  })).sort((a, b) => b.total - a.total), [courseOptions, rows]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  useEffect(() => { setPage(0); }, [query, statusFilter, courseFilter]);

  return <section className="admin-module admin-enrolment-manager">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><h2>Course enrolments</h2><p>Monitor registered learners and their current enrolment status across MÉZORIA courses.</p></div>
      <button type="button" className="small-button" onClick={() => void load()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh enrolments'}</button>
    </div>

    <div className="admin-stats-grid">
      <article className="admin-stat-card"><span>Total enrolments</span><strong>{rows.length}</strong></article>
      <article className="admin-stat-card"><span>Active</span><strong>{activeCount}</strong></article>
      <article className="admin-stat-card"><span>Pending</span><strong>{pendingCount}</strong></article>
      <article className="admin-stat-card"><span>Other statuses</span><strong>{inactiveCount}</strong></article>
    </div>

    <h3>Course performance · enrolment volume</h3>
    {courseSummary.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10, marginBottom: 18 }}>
      {courseSummary.map(course => <article className="glass-card" key={course.id} style={{ padding: 14, borderRadius: 14 }}>
        <strong>{course.title}</strong>
        <p style={{ margin: '8px 0 0' }}>{course.total} enrolments · {course.active} active</p>
      </article>)}
    </div> : <p>No course enrolments have been recorded yet.</p>}

    <div className="admin-actions" style={{ alignItems: 'end', marginBottom: 16 }}>
      <label style={{ flex: '2 1 230px' }}>Search learners
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Course, user ID or enrolment ID…" />
      </label>
      <label style={{ flex: '1 1 140px' }}>Status
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="all">All statuses</option>
          {statuses.map(status => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
        </select>
      </label>
      <label style={{ flex: '1 1 180px' }}>Course
        <select value={courseFilter} onChange={event => setCourseFilter(event.target.value)}>
          <option value="all">All courses</option>
          {courseOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
    </div>

    {error && <p role="alert">{error}</p>}
    {loading ? <p>Loading enrolments…</p> : visible.length ? visible.map(row => <article className="order-card" key={row.id}>
      <div style={{ minWidth: 0, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <strong>{row.courses?.title || 'Course'}</strong>
          <span className="status-badge">{row.status.replace(/_/g, ' ')}</span>
        </div>
        <p>Enrolled {new Date(row.enrolled_at).toLocaleDateString()}</p>
        <small style={{ overflowWrap: 'anywhere' }}>Learner: {row.user_id}</small>
        <br /><small style={{ overflowWrap: 'anywhere' }}>Enrolment: {row.id} · Course: {row.course_id}</small>
      </div>
    </article>) : <p>No enrolments match these filters.</p>}

    {!loading && filtered.length > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 14 }}>
      <small>Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length} matching records · latest 5,000 loaded</small>
      <div className="admin-actions">
        <button type="button" className="small-button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))}>Previous</button>
        <small>Page {page + 1} / {totalPages}</small>
        <button type="button" className="small-button" disabled={page + 1 >= totalPages} onClick={() => setPage(value => Math.min(totalPages - 1, value + 1))}>Next</button>
      </div>
    </div>}

    <small>Completion percentages and lesson-level progress are not shown because the connected schema currently exposes enrolment status only, not per-lesson completion records.</small>
  </section>;
}

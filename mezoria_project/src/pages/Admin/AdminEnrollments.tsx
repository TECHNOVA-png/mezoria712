import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Row = {
  id: string;
  status: string;
  enrolled_at: string;
  user_id: string;
  course_id: string;
  courses: { title: string } | null;
};

export function AdminEnrollments() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); setError('Supabase is not configured.'); return; }
    supabase.from('enrollments')
      .select('id,status,enrolled_at,user_id,course_id,courses(title)')
      .order('enrolled_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setRows((data || []) as unknown as Row[]);
        setLoading(false);
      });
    return () => { active = false; };
  }, []);
  return <section className="admin-module">
    <h2>Course enrolments</h2>
    {loading ? <p>Loading enrolments…</p> : error ? <p role="alert">{error}</p> :
      rows.length ? rows.map(row => <article className="order-card" key={row.id}>
        <div><strong>{row.courses?.title || 'Course'}</strong>
          <p>Status: {row.status} · {new Date(row.enrolled_at).toLocaleDateString()}</p>
          <small>User: {row.user_id} · Course: {row.course_id}</small>
        </div>
      </article>) : <p>No course enrolments have been created yet.</p>}
  </section>;
}

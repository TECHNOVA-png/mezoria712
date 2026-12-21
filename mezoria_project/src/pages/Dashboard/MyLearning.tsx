import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Enrollment = {
  id: string;
  status: string;
  enrolled_at: string;
  courses: { id: string; title: string; slug: string; image_url: string | null } | null;
};

export function MyLearning({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); return; }
    supabase.from('enrollments')
      .select('id,status,enrolled_at,courses(id,title,slug,image_url)')
      .eq('user_id', userId)
      .order('enrolled_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setRows((data || []) as unknown as Enrollment[]);
        setLoading(false);
      });
    return () => { active = false; };
  }, [userId]);

  return <section className="admin-module">
    <h2>My learning</h2>
    {loading ? <p>Loading your courses…</p> : error ? <p role="alert">{error}</p> :
      rows.length ? rows.map((row) => <article className="order-card" key={row.id}>
        <div>
          <strong>{row.courses?.title || 'MÉZORIA course'}</strong>
          <p>Access status: {row.status} · Joined {new Date(row.enrolled_at).toLocaleDateString()}</p>
        </div>
        <Link className="small-button" to="/academy">Open Academy ↗</Link>
      </article>) : <p>You have no active course enrolments yet. After your payment is approved and course access is granted, your courses will appear here.</p>}
  </section>;
}

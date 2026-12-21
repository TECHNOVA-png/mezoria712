import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Lesson = { id: string; title: string; description: string | null; content_url: string | null; sort_order: number; is_preview: boolean };
type Enrollment = {
  id: string;
  status: string;
  enrolled_at: string;
  courses: { id: string; title: string; slug: string; image_url: string | null; lessons: Lesson[] } | null;
};

export function MyLearning({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); setError('Supabase is not configured.'); return; }
    async function load() {
      const { data, error } = await supabase!
        .from('enrollments')
        .select('id,status,enrolled_at,courses(id,title,slug,image_url,lessons(id,title,description,content_url,sort_order,is_preview))')
        .eq('user_id', userId)
        .order('enrolled_at', { ascending: false });
      if (!active) return;
      if (error) setError(error.message);
      else setRows((data || []) as unknown as Enrollment[]);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [userId]);

  return <section className="admin-module">
    <h2>My learning</h2>
    {loading ? <p>Loading your courses…</p> : error ? <p role="alert">{error}</p> :
      rows.length ? rows.map((row) => <article className="order-card" key={row.id}>
        <div>
          <strong>{row.courses?.title || 'MÉZORIA course'}</strong>
          <p>Access: {row.status} · Joined {new Date(row.enrolled_at).toLocaleDateString()}</p>
          {row.status === 'active' && row.courses?.lessons?.length ? <div className="learning-lessons">
            <strong>Course lessons</strong>
            {row.courses.lessons.sort((a,b)=>a.sort_order-b.sort_order).map(lesson=><div className="cart-row" key={lesson.id}>
              <div><strong>{lesson.title}</strong>{lesson.description&&<p>{lesson.description}</p>}</div>
              {lesson.content_url ? <a className="small-button" href={lesson.content_url} target="_blank" rel="noreferrer">Open lesson ↗</a> : <span className="eyebrow">Coming soon</span>}
            </div>)}
          </div> : <p>Course lessons will appear here after your enrolment is active and lessons are published.</p>}
        </div>
      </article>) : <p>No active course enrolments yet. After your payment is approved, your course will appear here.</p>}
  </section>;
}

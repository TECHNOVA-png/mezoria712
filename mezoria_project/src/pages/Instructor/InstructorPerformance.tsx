import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../config/supabase';
import {useAuth} from '../../hooks/useAuth';

type QuizAnalyticsRow={course_id:string;course_title:string;quiz_id:string;quiz_title:string;is_published:boolean;is_required:boolean;attempt_count:number;passed_attempts:number;average_score:number;latest_attempt_at:string|null};
type AnalyticsRow={
 course_id:string;course_title:string;active_learners:number;published_quizzes:number;
 quiz_attempts:number;passed_attempts:number;average_quiz_score:number;
 assignment_submissions:number;graded_submissions:number;scheduled_sessions:number;
 attendance_records:number;present_or_late:number;average_lesson_progress:number;
};

export function InstructorPerformance(){
 const {user,loading:authLoading}=useAuth();
 const [rows,setRows]=useState<AnalyticsRow[]>([]);
 const [quizRows,setQuizRows]=useState<QuizAnalyticsRow[]>([]);
 const [courseId,setCourseId]=useState('all');
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [updatedAt,setUpdatedAt]=useState<string|null>(null);

 async function load(){
  if(!supabase||!user)return;
  setBusy(true);setError('');
  const [courseResult,quizResult]=await Promise.all([supabase.rpc('get_instructor_course_analytics'),supabase.rpc('get_instructor_quiz_analytics')]);
  if(courseResult.error){setError('Instructor performance data could not be loaded. Please refresh and try again.');setRows([]);}
  else setRows((courseResult.data||[]) as AnalyticsRow[]);
  if(quizResult.error){setError(old=>old||'Quiz performance data could not be loaded. Please refresh and try again.');setQuizRows([]);}
  else setQuizRows((quizResult.data||[]) as QuizAnalyticsRow[]);
  if(!courseResult.error&&!quizResult.error)setUpdatedAt(new Date().toISOString());
  setBusy(false);
 }
 useEffect(()=>{if(!authLoading&&user)void load();else if(!authLoading)setBusy(false);},[authLoading,user?.id]);
 const visible=useMemo(()=>rows.filter(row=>courseId==='all'||row.course_id===courseId),[rows,courseId]);
 const visibleQuizzes=useMemo(()=>quizRows.filter(row=>courseId==='all'||row.course_id===courseId),[quizRows,courseId]);
 const totals=useMemo(()=>{
  const sum=(key:keyof AnalyticsRow)=>visible.reduce((total,row)=>total+Number(row[key]||0),0);
  const attempts=sum('quiz_attempts');
  return {
   learners:sum('active_learners'),attempts,passed:sum('passed_attempts'),
   avgQuiz:attempts?visible.reduce((total,row)=>total+Number(row.average_quiz_score||0)*Number(row.quiz_attempts||0),0)/attempts:0,
   submissions:sum('assignment_submissions'),graded:sum('graded_submissions'),
   sessions:sum('scheduled_sessions'),attendance:sum('attendance_records'),
   present:sum('present_or_late'),
   avgProgress:visible.reduce((total,row)=>total+Number(row.average_lesson_progress||0)*Number(row.active_learners||0),0)/Math.max(1,visible.reduce((total,row)=>total+Number(row.active_learners||0),0))
  };
 },[visible]);
 function exportCsv(){
  const quote=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const header=['Course','Active learners','Average lesson progress (%)','Published quizzes','Quiz attempts','Passed attempts','Average quiz score (%)','Assignment submissions','Graded submissions','Scheduled sessions','Attendance records','Present or late'];
  const data=visible.map(row=>[row.course_title,row.active_learners,row.average_lesson_progress,row.published_quizzes,row.quiz_attempts,row.passed_attempts,row.average_quiz_score,row.assignment_submissions,row.graded_submissions,row.scheduled_sessions,row.attendance_records,row.present_or_late]);
  const csv=[header,...data].map(line=>line.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='mezoria-instructor-performance.csv';link.click();URL.revokeObjectURL(url);
 }
 function exportQuizCsv(){
  const quote=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const header=['Course','Quiz','Publication status','Required for certificate','Attempts','Passed attempts','Pass rate (%)','Average score (%)','Latest attempt'];
  const data=visibleQuizzes.map(row=>[row.course_title,row.quiz_title,row.is_published?'Published':'Draft',row.is_required?'Yes':'No',row.attempt_count,row.passed_attempts,row.attempt_count?Math.round(row.passed_attempts/row.attempt_count*100):0,row.average_score,row.latest_attempt_at||'']);
  const csv=[header,...data].map(line=>line.map(quote).join(',')).join('\\r\\n');
  const url=URL.createObjectURL(new Blob(['\\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='mezoria-instructor-quiz-analytics.csv';link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 if(authLoading||busy)return <section className="content-section"><div className="glass-panel info-panel">Loading course performance…</div></section>;
 if(!user)return <section className="content-section"><div className="glass-panel info-panel"><h2>Sign in required</h2><Link to="/login">Sign in</Link></div></section>;
 return <><section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · INSTRUCTOR</span><h1>Course performance.</h1><p>Aggregate learner progress, quiz outcomes, assignment reviews and attendance for your active assigned courses. Individual learner records and private answer keys are not exposed here.</p></section><section className="content-section"><div className="admin-module">
  <div className="admin-actions"><Link className="small-button" to="/instructor">← Teaching overview</Link><Link className="small-button" to="/instructor/actions">Grading & Q&A</Link><button className="small-button" type="button" onClick={()=>void load()} disabled={busy}>Refresh</button><button className="small-button" type="button" onClick={exportCsv} disabled={!visible.length}>Export CSV</button><button className="small-button" type="button" onClick={exportQuizCsv} disabled={!visibleQuizzes.length}>Export quiz CSV</button></div>
  <div className="form-grid"><label>Course<select value={courseId} onChange={event=>setCourseId(event.target.value)}><option value="all">All assigned courses</option>{rows.map(row=><option key={row.course_id} value={row.course_id}>{row.course_title}</option>)}</select></label></div>
  {error&&<p role="alert" className="notice">{error}</p>}
  {updatedAt&&<p><small>Updated {new Date(updatedAt).toLocaleString()}</small></p>}
  <div className="admin-stats-grid">
   <article className="admin-stat-card"><span>Active learners</span><strong>{totals.learners}</strong></article>
   <article className="admin-stat-card"><span>Average lesson progress</span><strong>{totals.avgProgress.toFixed(1)}%</strong></article>
   <article className="admin-stat-card"><span>Quiz pass rate · attempts</span><strong>{totals.attempts?Math.round(totals.passed/totals.attempts*100):0}%</strong></article>
   <article className="admin-stat-card"><span>Average quiz score</span><strong>{totals.avgQuiz.toFixed(1)}%</strong></article>
   <article className="admin-stat-card"><span>Assignments graded</span><strong>{totals.graded}/{totals.submissions}</strong></article>
   <article className="admin-stat-card"><span>Scheduled sessions</span><strong>{totals.sessions}</strong></article>
   <article className="admin-stat-card"><span>Present / late records</span><strong>{totals.present}/{totals.attendance}</strong></article>
  </div>
  <h2>Quiz analytics</h2><p>Per-quiz attempt totals and outcomes. Learner identities and answer keys are never included.</p>{visibleQuizzes.length?visibleQuizzes.map(quiz=><article className="order-card" key={quiz.quiz_id}><div style={{minWidth:0,flex:1}}><strong>{quiz.quiz_title}</strong><p>{quiz.course_title} · {quiz.is_published?'Published':'Draft'} · {quiz.is_required?'Required for certificate':'Practice quiz'}</p><p>{quiz.passed_attempts}/{quiz.attempt_count} passed · {quiz.attempt_count?Math.round(quiz.passed_attempts/quiz.attempt_count*100):0}% pass rate · {quiz.average_score}% average score</p><small>{quiz.latest_attempt_at?'Latest attempt '+new Date(quiz.latest_attempt_at).toLocaleString():'No attempts yet'}</small></div></article>):<p>No quiz analytics available for this course selection.</p>}
  <h2>Assigned course breakdown</h2>
  {visible.length?visible.map(row=><article className="order-card" key={row.course_id}><div style={{minWidth:0,flex:1}}><strong>{row.course_title}</strong><p>{row.active_learners} active learners · {row.average_lesson_progress}% average lesson progress</p><p>Quizzes: {row.passed_attempts}/{row.quiz_attempts} passed attempts · {row.average_quiz_score}% average score · {row.published_quizzes} published</p><p>Assignments: {row.graded_submissions}/{row.assignment_submissions} graded · Classes scheduled: {row.scheduled_sessions}</p><p>Attendance: {row.present_or_late}/{row.attendance_records} present or late</p></div></article>):<p>{error?'Performance data could not be loaded.':'No active course assignments are linked to this instructor account yet.'}</p>}
 </div></section></>;
}

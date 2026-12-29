import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../config/supabase';
import {useAuth} from '../../hooks/useAuth';

type Course={id:string;title:string};
type Session={id:string;course_id:string;title:string;starts_at:string;status:string};
type Learner={id:string;full_name:string|null};
type Mark={user_id:string;status:'present'|'absent'|'late'|'excused';note:string|null};

export function InstructorAttendance(){
 const {user,loading:authLoading}=useAuth();
 const [courses,setCourses]=useState<Course[]>([]);
 const [sessions,setSessions]=useState<Session[]>([]);
 const [courseId,setCourseId]=useState('');
 const [sessionId,setSessionId]=useState('');
 const [learners,setLearners]=useState<Learner[]>([]);
 const [marks,setMarks]=useState<Record<string,Mark>>({});
 const [busy,setBusy]=useState(true);
 const [saving,setSaving]=useState('');
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');

 async function load(){
  if(!supabase||!user)return;
  setBusy(true);setError('');
  const {data:links,error:linkError}=await supabase.from('course_instructors').select('course_id').eq('instructor_user_id',user.id).eq('status','active');
  if(linkError){setError('Assigned courses could not be loaded. Please refresh and try again.');setBusy(false);return;}
  const ids=[...new Set((links||[]).map(row=>row.course_id as string))];
  if(!ids.length){setCourses([]);setSessions([]);setLearners([]);setMarks({});setCourseId('');setSessionId('');setBusy(false);return;}
  const [courseResult,sessionResult]=await Promise.all([
   supabase.from('courses').select('id,title').in('id',ids).order('title'),
   supabase.from('course_class_sessions').select('id,course_id,title,starts_at,status').in('course_id',ids).order('starts_at',{ascending:false}).limit(500)
  ]);
  if(courseResult.error||sessionResult.error){setError('Assigned classes could not be loaded. Please refresh and try again.');setBusy(false);return;}
  const nextCourses=(courseResult.data||[]) as Course[];
  const nextSessions=(sessionResult.data||[]) as Session[];
  setCourses(nextCourses);setSessions(nextSessions);
  setCourseId(old=>nextCourses.some(row=>row.id===old)?old:nextCourses[0]?.id||'');
  setSessionId(old=>nextSessions.some(row=>row.id===old)?old:'');
  setBusy(false);
 }
 useEffect(()=>{if(!authLoading&&user)void load();else if(!authLoading)setBusy(false);},[authLoading,user?.id]);
 const courseSessions=useMemo(()=>sessions.filter(row=>row.course_id===courseId),[sessions,courseId]);
 useEffect(()=>{
  let active=true;
  async function loadRoster(){
   if(!supabase||!sessionId){setLearners([]);setMarks({});return;}
   const session=sessions.find(row=>row.id===sessionId);
   if(!session){setLearners([]);setMarks({});return;}
   const {data:enrolments,error:enrolError}=await supabase.from('enrollments').select('user_id').eq('course_id',session.course_id).eq('status','active').limit(2000);
   if(!active)return;
   if(enrolError){setError('The class enrolment list could not be loaded. Please refresh and try again.');return;}
   const ids=[...new Set((enrolments||[]).map(row=>row.user_id as string))];
   if(!ids.length){setLearners([]);setMarks({});return;}
   const [profileResult,attendanceResult]=await Promise.all([
    supabase.from('profiles').select('id,full_name').in('id',ids),
    supabase.from('course_class_attendance').select('user_id,status,note').eq('session_id',sessionId)
   ]);
   if(!active)return;
   if(profileResult.error||attendanceResult.error){setError('The class roster could not be loaded. Please refresh and try again.');return;}
   setLearners((profileResult.data||[]).map(row=>({id:row.id,full_name:row.full_name})) as Learner[]);
   setMarks(Object.fromEntries(((attendanceResult.data||[]) as Mark[]).map(row=>[row.user_id,row])));
  }
  void loadRoster();
  return()=>{active=false};
 },[sessionId,sessions]);
 async function mark(userId:string,status:Mark['status']){
  if(!supabase||!sessionId||saving)return;
  setSaving(userId);setMessage('');setError('');
  const {error:saveError}=await supabase.from('course_class_attendance').upsert({session_id:sessionId,user_id:userId,status,updated_at:new Date().toISOString()},{onConflict:'session_id,user_id'});
  setSaving('');
  if(saveError){setError('Attendance could not be saved. Please try again.');return;}
  setMarks(old=>({...old,[userId]:{user_id:userId,status,note:old[userId]?.note||null}}));
  setMessage('Attendance saved.');
 }
 if(authLoading||busy)return <section className="content-section"><div className="glass-panel info-panel">Loading assigned class rosters…</div></section>;
 if(!user)return <section className="content-section"><div className="glass-panel info-panel"><h2>Sign in required</h2><Link to="/login">Sign in</Link></div></section>;
 const counts=(['present','absent','late','excused'] as const).map(status=>({status,count:Object.values(marks).filter(row=>row.status===status).length}));
 return <><section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · INSTRUCTOR</span><h1>Class attendance.</h1><p>Mark attendance for active learners in sessions belonging to your assigned courses only.</p></section><section className="content-section"><div className="admin-module">
  <div className="admin-actions"><Link className="small-button" to="/instructor">← Teaching overview</Link><Link className="small-button" to="/instructor/schedule">Class schedule</Link><button type="button" className="small-button" disabled={busy} onClick={()=>void load()}>Refresh</button></div>
  <div className="form-grid"><label>Assigned course<select value={courseId} onChange={event=>{setCourseId(event.target.value);setSessionId('');}}><option value="">Choose course</option>{courses.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label><label>Class session<select value={sessionId} onChange={event=>setSessionId(event.target.value)}><option value="">Choose session</option>{courseSessions.map(row=><option key={row.id} value={row.id}>{row.title} · {new Date(row.starts_at).toLocaleString()}</option>)}</select></label></div>
  {error&&<p role="alert" className="notice">{error}</p>}
  {sessionId&&<><div className="admin-stats-grid">{counts.map(row=><article className="admin-stat-card" key={row.status}><span>{row.status}</span><strong>{row.count}</strong></article>)}</div><h2>Active enrolled learners · {learners.length}</h2>{learners.length?learners.map(learner=>{const current=marks[learner.id]?.status;return <article className="order-card" key={learner.id}><div style={{minWidth:0,flex:1}}><strong>{learner.full_name||'Learner'}</strong><small>Attendance: {current||'Not marked'}</small></div><div className="admin-actions">{(['present','absent','late','excused'] as const).map(status=><button key={status} type="button" className="small-button" disabled={saving===learner.id||current===status} onClick={()=>void mark(learner.id,status)}>{saving===learner.id?'Saving…':status}</button>)}</div></article>}):<p>No active learners are enrolled in this course.</p>}</>}
  {message&&<p role="status" aria-live="polite">{message}</p>}
 </div></section></>;
}

import {useEffect,useState,type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../config/supabase';
import {useAuth} from '../../hooks/useAuth';

type Course={id:string;title:string};
type Session={id:string;course_id:string;title:string;description:string;starts_at:string;ends_at:string;meeting_url:string|null;status:'scheduled'|'cancelled'|'completed'};
function localDateTime(date:Date){const offset=date.getTimezoneOffset();return new Date(date.getTime()-offset*60000).toISOString().slice(0,16);}

export function InstructorSchedule(){
 const {user,loading:authLoading}=useAuth();
 const [courses,setCourses]=useState<Course[]>([]);
 const [rows,setRows]=useState<Session[]>([]);
 const [courseId,setCourseId]=useState('');
 const [title,setTitle]=useState('');
 const [description,setDescription]=useState('');
 const [startsAt,setStartsAt]=useState(()=>localDateTime(new Date(Date.now()+86400000)));
 const [endsAt,setEndsAt]=useState(()=>localDateTime(new Date(Date.now()+90000000)));
 const [meetingUrl,setMeetingUrl]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');

 async function load(){
  if(!supabase||!user)return;
  setBusy(true);setError('');
  const {data:links,error:linkError}=await supabase.from('course_instructors').select('course_id').eq('instructor_user_id',user.id).eq('status','active');
  if(linkError){setError('Assigned courses could not be loaded. Please refresh and try again.');setBusy(false);return;}
  const ids=[...new Set((links||[]).map(row=>row.course_id as string))];
  if(!ids.length){setCourses([]);setRows([]);setCourseId('');setBusy(false);return;}
  const [courseResult,sessionResult]=await Promise.all([
   supabase.from('courses').select('id,title').in('id',ids).order('title'),
   supabase.from('course_class_sessions').select('id,course_id,title,description,starts_at,ends_at,meeting_url,status').in('course_id',ids).order('starts_at',{ascending:true}).limit(1000)
  ]);
  if(courseResult.error||sessionResult.error){setError('Assigned classes could not be loaded. Please refresh and try again.');setBusy(false);return;}
  const nextCourses=(courseResult.data||[]) as Course[];
  setCourses(nextCourses);setRows((sessionResult.data||[]) as Session[]);
  setCourseId(old=>nextCourses.some(course=>course.id===old)?old:nextCourses[0]?.id||'');
  setBusy(false);
 }
 useEffect(()=>{if(!authLoading&&user)void load();else if(!authLoading)setBusy(false);},[authLoading,user?.id]);

 async function create(event:FormEvent){
  event.preventDefault();
  if(!supabase||!user||!courseId||busy)return;
  const start=new Date(startsAt),end=new Date(endsAt),url=meetingUrl.trim();
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()>12*60*60*1000){setMessage('Choose a valid end time after the start, within 12 hours.');return;}
  if(url&&!/^https:\/\//i.test(url)){setMessage('Meeting links must use HTTPS.');return;}
  if(title.trim().length<3){setMessage('Class title must be at least 3 characters.');return;}
  setBusy(true);setMessage('');
  const {error:saveError}=await supabase.from('course_class_sessions').insert({course_id:courseId,created_by:user.id,title:title.trim(),description:description.trim(),starts_at:start.toISOString(),ends_at:end.toISOString(),meeting_url:url||null,status:'scheduled'});
  setBusy(false);
  if(saveError){setMessage('The class session could not be saved. Please try again.');return;}
  setTitle('');setDescription('');setMeetingUrl('');setMessage('Class session scheduled for enrolled learners.');await load();
 }
 async function updateStatus(row:Session,status:Session['status']){
  if(!supabase||busy)return;
  setBusy(true);setMessage('');
  const {error:updateError}=await supabase.from('course_class_sessions').update({status,updated_at:new Date().toISOString()}).eq('id',row.id);
  setBusy(false);
  if(updateError){setMessage('The class session could not be updated. Please try again.');return;}
  setMessage('Class status updated.');await load();
 }
 if(authLoading||busy&&!courses.length&&!error)return <section className="content-section"><div className="glass-panel info-panel">Loading your class schedule…</div></section>;
 if(!user)return <section className="content-section"><div className="glass-panel info-panel"><h2>Sign in required</h2><Link to="/login">Sign in</Link></div></section>;
 return <><section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · INSTRUCTOR</span><h1>Class schedule.</h1><p>Create and manage sessions only for courses assigned to your instructor account. Learners see published schedule details inside their learning area.</p></section><section className="content-section"><div className="admin-module">
  <div className="admin-actions"><Link className="small-button" to="/instructor">← Teaching overview</Link><Link className="small-button" to="/instructor/actions">Grading & Q&A</Link><button className="small-button" type="button" onClick={()=>void load()} disabled={busy}>Refresh</button></div>
  {error&&<p role="alert" className="notice">{error}</p>}
  {courses.length>0&&<form className="form-panel" onSubmit={create}><h2>Schedule a class</h2><label>Assigned course<select required value={courseId} onChange={event=>setCourseId(event.target.value)}>{courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label><label>Class title<input required minLength={3} maxLength={160} value={title} onChange={event=>setTitle(event.target.value)}/></label><label>Class details<textarea rows={3} maxLength={5000} value={description} onChange={event=>setDescription(event.target.value)} placeholder="Topics, preparation or instructions…"/></label><div className="form-grid"><label>Starts (your local time)<input type="datetime-local" required value={startsAt} onChange={event=>setStartsAt(event.target.value)}/></label><label>Ends (your local time)<input type="datetime-local" required value={endsAt} onChange={event=>setEndsAt(event.target.value)}/></label></div><label>Optional HTTPS meeting link<input type="url" value={meetingUrl} onChange={event=>setMeetingUrl(event.target.value)} placeholder="https://…"/></label><button className="pill-button" disabled={busy||title.trim().length<3}>{busy?'Saving…':'Schedule class'}</button></form>}
  <h2>Sessions · {rows.length}</h2>
  {rows.length?rows.map(row=><article className="order-card" key={row.id}><div style={{minWidth:0,flex:1}}><strong>{row.title}</strong><p>{courses.find(course=>course.id===row.course_id)?.title||'Assigned course'} · {new Date(row.starts_at).toLocaleString()} – {new Date(row.ends_at).toLocaleTimeString()}</p><p>{row.status.toUpperCase()}</p>{row.description&&<p>{row.description}</p>}{row.meeting_url&&<a href={row.meeting_url} target="_blank" rel="noopener noreferrer">Open meeting link ↗</a>}</div><div className="admin-actions">{row.status==='scheduled'?<><button type="button" className="small-button" disabled={busy} onClick={()=>void updateStatus(row,'completed')}>Mark completed</button><button type="button" className="small-button" disabled={busy} onClick={()=>void updateStatus(row,'cancelled')}>Cancel</button></>:row.status==='cancelled'?<button type="button" className="small-button" disabled={busy} onClick={()=>void updateStatus(row,'scheduled')}>Restore</button>:null}</div></article>):<p>No class sessions exist for your assigned courses yet.</p>}
  {message&&<p role="status" aria-live="polite">{message}</p>}
 </div></section></>;
}

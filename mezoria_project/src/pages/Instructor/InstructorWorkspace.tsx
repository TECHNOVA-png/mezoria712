import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../config/supabase';
import {useAuth} from '../../hooks/useAuth';

type Course={id:string;title:string;status?:string;description?:string|null};
type Assignment={id:string;course_id:string;title:string;status:string;due_at:string|null};
type Submission={id:string;assignment_id:string;status:string;is_late:boolean;submitted_at:string};
type Session={id:string;course_id:string;title:string;starts_at:string;ends_at:string;status:string};
type Attendance={id:string;session_id:string;status:string};

export function InstructorWorkspace(){
 const {user,loading}=useAuth();
 const [courses,setCourses]=useState<Course[]>([]);
 const [assignments,setAssignments]=useState<Assignment[]>([]);
 const [submissions,setSubmissions]=useState<Submission[]>([]);
 const [sessions,setSessions]=useState<Session[]>([]);
 const [attendance,setAttendance]=useState<Attendance[]>([]);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [refreshedAt,setRefreshedAt]=useState<string|null>(null);

 async function load(){
  if(!supabase||!user)return;
  setBusy(true);setError('');
  try{
   const {data:links,error:linkError}=await supabase.from('course_instructors').select('course_id').eq('instructor_user_id',user.id).eq('status','active');
   if(linkError)throw linkError;
   const ids=[...new Set((links||[]).map(row=>row.course_id as string))];
   if(!ids.length){setCourses([]);setAssignments([]);setSubmissions([]);setSessions([]);setAttendance([]);setRefreshedAt(new Date().toISOString());return;}
   const [courseResult,assignmentResult,sessionResult]=await Promise.all([
    supabase.from('courses').select('id,title,status,description').in('id',ids).order('title'),
    supabase.from('course_assignments').select('id,course_id,title,status,due_at').in('course_id',ids).order('created_at',{ascending:false}).limit(1000),
    supabase.from('course_class_sessions').select('id,course_id,title,starts_at,ends_at,status').in('course_id',ids).order('starts_at',{ascending:true}).limit(1000)
   ]);
   if(courseResult.error)throw courseResult.error;
   if(assignmentResult.error)throw assignmentResult.error;
   if(sessionResult.error)throw sessionResult.error;
   const nextAssignments=(assignmentResult.data||[]) as Assignment[];
   const nextSessions=(sessionResult.data||[]) as Session[];
   const assignmentIds=nextAssignments.map(row=>row.id);
   const sessionIds=nextSessions.map(row=>row.id);
   const [submissionResult,attendanceResult]=await Promise.all([
    assignmentIds.length?supabase.from('course_assignment_submissions').select('id,assignment_id,status,is_late,submitted_at').in('assignment_id',assignmentIds).limit(5000):Promise.resolve({data:[],error:null}),
    sessionIds.length?supabase.from('course_class_attendance').select('id,session_id,status').in('session_id',sessionIds).limit(5000):Promise.resolve({data:[],error:null})
   ]);
   if(submissionResult.error)throw submissionResult.error;
   if(attendanceResult.error)throw attendanceResult.error;
   setCourses((courseResult.data||[]) as Course[]);
   setAssignments(nextAssignments);
   setSubmissions((submissionResult.data||[]) as Submission[]);
   setSessions(nextSessions);
   setAttendance((attendanceResult.data||[]) as Attendance[]);
   setRefreshedAt(new Date().toISOString());
  }catch(err){setError(err instanceof Error?err.message:'Could not load your instructor workspace.');}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(!loading&&user)void load();else if(!loading){setBusy(false);setError('Sign in with your instructor account to continue.');}},[loading,user?.id]);
 const stats=useMemo(()=>({
  courses:courses.length,
  openAssignments:assignments.filter(row=>row.status==='published').length,
  ungraded:submissions.filter(row=>row.status!=='graded').length,
  upcoming:sessions.filter(row=>row.status==='scheduled'&&new Date(row.starts_at).getTime()>=Date.now()).length,
  late:submissions.filter(row=>row.is_late).length,
  present:attendance.filter(row=>row.status==='present'||row.status==='late').length
 }),[courses,assignments,submissions,sessions,attendance]);
 const courseRows=useMemo(()=>courses.map(course=>{
  const courseAssignments=assignments.filter(row=>row.course_id===course.id);
  const ids=new Set(courseAssignments.map(row=>row.id));
  const courseSubmissions=submissions.filter(row=>ids.has(row.assignment_id));
  const courseSessions=sessions.filter(row=>row.course_id===course.id);
  const sessionIds=new Set(courseSessions.map(row=>row.id));
  const courseAttendance=attendance.filter(row=>sessionIds.has(row.session_id));
  return {course,assignments:courseAssignments.length,submissions:courseSubmissions.length,ungraded:courseSubmissions.filter(row=>row.status!=='graded').length,sessions:courseSessions.length,attendance:courseAttendance.length};
 }),[courses,assignments,submissions,sessions,attendance]);
 if(loading||busy)return <section className="content-section"><div className="glass-panel info-panel"><p>Loading your course workspace…</p></div></section>;
 if(!user)return <section className="content-section"><div className="glass-panel info-panel"><h2>Instructor sign in required</h2><p>{error}</p><Link className="pill-button" to="/login">Sign in</Link></div></section>;
 return <><section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · TEACHING</span><h1>Instructor workspace.</h1><p>Your teaching overview, limited to courses assigned to your account. Instructor access never grants platform-wide admin permissions.</p></section><section className="content-section">
  {error&&<div className="notice" role="alert">{error}</div>}
  <div className="admin-module"><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2>Teaching overview</h2><p>{refreshedAt?'Updated '+new Date(refreshedAt).toLocaleString():'Your assigned course activity'}</p></div><div className="admin-actions"><Link className="small-button" to="/instructor/actions">Grading & Q&A ↗</Link><Link className="small-button" to="/instructor/performance">Course performance ↗</Link><Link className="small-button" to="/instructor/schedule">Manage class schedule ↗</Link><Link className="small-button" to="/instructor/attendance">Mark attendance ↗</Link><button type="button" className="small-button" onClick={()=>void load()} disabled={busy}>Refresh workspace</button></div></div>
   <div className="admin-stats-grid">
    <article className="admin-stat-card"><span>Assigned courses</span><strong>{stats.courses}</strong></article>
    <article className="admin-stat-card"><span>Published assignments</span><strong>{stats.openAssignments}</strong></article>
    <article className="admin-stat-card"><span>Awaiting grading</span><strong>{stats.ungraded}</strong></article>
    <article className="admin-stat-card"><span>Upcoming classes</span><strong>{stats.upcoming}</strong></article>
    <article className="admin-stat-card"><span>Late submissions</span><strong>{stats.late}</strong></article>
    <article className="admin-stat-card"><span>Present / late records</span><strong>{stats.present}</strong></article>
   </div>
   <h2>Your assigned courses</h2>
   {courseRows.length?courseRows.map(row=><article className="order-card" key={row.course.id}><div style={{minWidth:0,flex:1}}><strong>{row.course.title}</strong><p>{row.course.status||'Course'} · {row.assignments} assignments · {row.submissions} submissions</p><small>{row.ungraded} awaiting grading · {row.sessions} class sessions · {row.attendance} attendance records</small>{row.course.description&&<p>{row.course.description}</p>}</div><Link className="small-button" to="/instructor/actions">Manage course work ↗</Link></article>):<div className="notice">No active course assignments are linked to this instructor account yet. Ask an administrator to assign your profile to a course.</div>}
   <p style={{marginTop:20}}>For security, only active course assignments appear here. Removing an assignment revokes access through the database policies.</p>
  </div>
 </section></>;
}

import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../config/supabase';
import {useAuth} from '../../hooks/useAuth';

type Course={id:string;title:string};
type Assignment={id:string;course_id:string;title:string;max_points:number};
type Submission={id:string;assignment_id:string;user_id:string;response_text:string;attachment_url:string|null;status:string;is_late:boolean;submitted_at:string;points_awarded:number|null;feedback:string|null;version:number};
type Question={id:string;course_id:string;user_id:string;question_title:string;question_body:string;answer_body:string|null;status:'open'|'answered'|'closed';created_at:string};
type GradeDraft={points:string;feedback:string};

export function InstructorActions(){
 const {user,loading}=useAuth();
 const [courses,setCourses]=useState<Course[]>([]);
 const [assignments,setAssignments]=useState<Assignment[]>([]);
 const [submissions,setSubmissions]=useState<Submission[]>([]);
 const [questions,setQuestions]=useState<Question[]>([]);
 const [grades,setGrades]=useState<Record<string,GradeDraft>>({});
 const [answers,setAnswers]=useState<Record<string,string>>({});
 const [courseId,setCourseId]=useState('all');
 const [filter,setFilter]=useState<'pending'|'all'>('pending');
 const [busy,setBusy]=useState('');
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 async function load(){
  if(!supabase||!user)return;
  setError('');
  const {data:links,error:linkError}=await supabase.from('course_instructors').select('course_id').eq('instructor_user_id',user.id).eq('status','active');
  if(linkError){setError('Assigned courses could not be loaded. Please refresh and try again.');return;}
  const ids=[...new Set((links||[]).map(row=>row.course_id as string))];
  if(!ids.length){setCourses([]);setAssignments([]);setSubmissions([]);setQuestions([]);return;}
  const [courseResult,assignmentResult,questionResult]=await Promise.all([
   supabase.from('courses').select('id,title').in('id',ids).order('title'),
   supabase.from('course_assignments').select('id,course_id,title,max_points').in('course_id',ids).order('created_at',{ascending:false}).limit(1000),
   supabase.from('course_questions').select('id,course_id,user_id,question_title,question_body,answer_body,status,created_at').in('course_id',ids).order('created_at',{ascending:false}).limit(500)
  ]);
  const failed=courseResult.error||assignmentResult.error||questionResult.error;
  if(failed){setError('Instructor actions could not be loaded. Please refresh and try again.');return;}
  const nextAssignments=(assignmentResult.data||[]) as Assignment[];
  const assignmentIds=nextAssignments.map(row=>row.id);
  const submissionResult=assignmentIds.length?await supabase.from('course_assignment_submissions').select('id,assignment_id,user_id,response_text,attachment_url,status,is_late,submitted_at,points_awarded,feedback,version').in('assignment_id',assignmentIds).order('submitted_at',{ascending:false}).limit(2000):{data:[],error:null};
  if(submissionResult.error){setError('Assignment submissions could not be loaded. Please refresh and try again.');return;}
  const nextSubmissions=(submissionResult.data||[]) as Submission[];
  setCourses((courseResult.data||[]) as Course[]);
  setAssignments(nextAssignments);
  setSubmissions(nextSubmissions);
  setQuestions((questionResult.data||[]) as Question[]);
  setGrades(Object.fromEntries(nextSubmissions.map(row=>[row.id,{points:row.points_awarded==null?'':String(row.points_awarded),feedback:row.feedback||''}])));
 }
 useEffect(()=>{if(!loading&&user)void load();},[loading,user?.id]);
 const courseById=useMemo(()=>new Map(courses.map(row=>[row.id,row.title])),[courses]);
 const assignmentById=useMemo(()=>new Map(assignments.map(row=>[row.id,row])),[assignments]);
 const visibleSubmissions=submissions.filter(row=>(courseId==='all'||assignmentById.get(row.assignment_id)?.course_id===courseId)&&(filter==='all'||row.status!=='graded'));
 const visibleQuestions=questions.filter(row=>(courseId==='all'||row.course_id===courseId)&&row.status==='open');
 async function gradeSubmission(row:Submission){
  if(!supabase||!user||busy)return;
  const assignment=assignmentById.get(row.assignment_id),draft=grades[row.id];
  const points=Number(draft?.points);
  if(!assignment||!Number.isInteger(points)||points<0||points>assignment.max_points){setMessage('Enter a whole-number score within the assignment maximum.');return;}
  setBusy(row.id);setMessage('');
  const {error:saveError}=await supabase.from('course_assignment_submissions').update({points_awarded:points,feedback:draft.feedback.trim()||null,status:'graded',graded_by:user.id,graded_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',row.id);
  setBusy('');
  if(saveError){setMessage('The instructor action could not be saved. Please try again.');return;}
  setMessage('Grade and feedback saved.');await load();
 }
 async function answerQuestion(row:Question){
  if(!supabase||busy)return;
  const answer=(answers[row.id]||'').trim();
  if(answer.length<10){setMessage('Answer must contain at least 10 characters.');return;}
  setBusy(row.id);setMessage('');
  const {error:saveError}=await supabase.rpc('answer_course_question',{p_question_id:row.id,p_answer_body:answer,p_status:'answered'});
  setBusy('');
  if(saveError){setMessage('The instructor action could not be saved. Please try again.');return;}
  setMessage('Learner question answered.');await load();
 }
 if(loading)return <section className="content-section"><div className="glass-panel info-panel">Loading instructor tools…</div></section>;
 if(!user)return <section className="content-section"><div className="glass-panel info-panel"><h2>Sign in required</h2><Link to="/login">Sign in</Link></div></section>;
 return <><section className="page-intro"><span className="eyebrow">MÉZORIA ACADEMY · INSTRUCTOR</span><h1>Teaching actions.</h1><p>Grade learner submissions and answer course questions only in courses assigned to your instructor account.</p></section><section className="content-section"><div className="admin-module">
  <div className="admin-actions"><Link className="small-button" to="/instructor">← Teaching overview</Link><button className="small-button" type="button" onClick={()=>void load()} disabled={!!busy}>Refresh</button></div>
  <div className="form-grid"><label>Course<select value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="all">All assigned courses</option>{courses.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label><label>Submissions<select value={filter} onChange={e=>setFilter(e.target.value as 'pending'|'all')}><option value="pending">Awaiting grading</option><option value="all">All submissions</option></select></label></div>
  {error&&<p role="alert" className="notice">{error}</p>}
  <h2>Submissions to review · {visibleSubmissions.length}</h2>
  {visibleSubmissions.length?visibleSubmissions.map(row=>{const assignment=assignmentById.get(row.assignment_id);return <article className="order-card" key={row.id} style={{display:'block'}}><div className="admin-actions"><strong>{assignment?.title||'Assignment'}</strong><small>{courseById.get(assignment?.course_id||'')||'Assigned course'} · {row.is_late?'Late · ':''}{new Date(row.submitted_at).toLocaleString()} · v{row.version}</small></div><small>Learner ID: {row.user_id}</small><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{row.response_text}</p>{row.attachment_url&&<p><a href={row.attachment_url} target="_blank" rel="noopener noreferrer">Open attachment ↗</a></p>}<div className="form-grid"><label>Points (max {assignment?.max_points??'—'})<input type="number" min="0" max={assignment?.max_points??1000} step="1" value={grades[row.id]?.points??''} onChange={e=>setGrades(old=>({...old,[row.id]:{...(old[row.id]||{points:'',feedback:''}),points:e.target.value}}))}/></label><label>Feedback<textarea rows={2} maxLength={5000} value={grades[row.id]?.feedback??''} onChange={e=>setGrades(old=>({...old,[row.id]:{...(old[row.id]||{points:'',feedback:''}),feedback:e.target.value}}))}/></label></div><button className="small-button" type="button" disabled={busy===row.id} onClick={()=>void gradeSubmission(row)}>{busy===row.id?'Saving…':'Save grade & feedback'}</button></article>}):<p>No submissions in this view.</p>}
  <h2>Open learner questions · {visibleQuestions.length}</h2>
  {visibleQuestions.length?visibleQuestions.map(row=><article className="order-card" key={row.id} style={{display:'block'}}><strong>{row.question_title}</strong><small>{courseById.get(row.course_id)||'Course'} · {new Date(row.created_at).toLocaleString()} · Learner {row.user_id.slice(0,8)}</small><p style={{whiteSpace:'pre-wrap'}}>{row.question_body}</p><label>Your answer<textarea rows={3} minLength={10} maxLength={4000} value={answers[row.id]??''} onChange={e=>setAnswers(old=>({...old,[row.id]:e.target.value}))}/></label><button className="small-button" type="button" disabled={busy===row.id} onClick={()=>void answerQuestion(row)}>{busy===row.id?'Publishing…':'Publish answer'}</button></article>):<p>No open questions in the selected courses.</p>}
  {message&&<p role="status" aria-live="polite">{message}</p>}
 </div></section></>;
}

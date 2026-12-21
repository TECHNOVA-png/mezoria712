import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../config/supabase';

type Course = { id: string; title: string; status: string };
type Lesson = { id: string; course_id: string; title: string; description: string | null; content_url: string | null; sort_order: number; is_preview: boolean };

export function CourseLessonsManager() {
  const [courses,setCourses]=useState<Course[]>([]);
  const [lessons,setLessons]=useState<Lesson[]>([]);
  const [courseId,setCourseId]=useState('');
  const [lessonId,setLessonId]=useState('');
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [contentUrl,setContentUrl]=useState('');
  const [sortOrder,setSortOrder]=useState('0');
  const [preview,setPreview]=useState(false);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);

  async function loadCourses() {
    if(!supabase)return;
    const {data,error}=await supabase.from('courses').select('id,title,status').order('created_at',{ascending:false});
    if(error){setMessage(error.message);return;}
    setCourses((data||[]) as Course[]);
    if(!courseId && data?.[0])setCourseId(data[0].id);
  }
  async function loadLessons(id=courseId) {
    if(!supabase||!id)return;
    const {data,error}=await supabase.from('lessons').select('*').eq('course_id',id).order('sort_order');
    if(error){setMessage(error.message);return;}
    setLessons((data||[]) as Lesson[]);
  }
  useEffect(()=>{void loadCourses();},[]);
  useEffect(()=>{if(courseId)void loadLessons(courseId);},[courseId]);

  function edit(lesson:Lesson){
    setLessonId(lesson.id);setTitle(lesson.title);setDescription(lesson.description||'');
    setContentUrl(lesson.content_url||'');setSortOrder(String(lesson.sort_order));setPreview(lesson.is_preview);
  }
  function reset(){setLessonId('');setTitle('');setDescription('');setContentUrl('');setSortOrder('0');setPreview(false);}
  async function save(e:FormEvent){
    e.preventDefault();if(!supabase||!courseId)return;
    setBusy(true);setMessage('');
    const payload={course_id:courseId,title:title.trim(),description:description.trim()||null,content_url:contentUrl.trim()||null,sort_order:Math.max(0,Number(sortOrder)||0),is_preview:preview};
    const result=lessonId?await supabase.from('lessons').update(payload).eq('id',lessonId):await supabase.from('lessons').insert(payload);
    setBusy(false);
    if(result.error)setMessage(result.error.message);
    else{setMessage('Lesson saved. Enrolled students can now see it in My Learning.');reset();await loadLessons();}
  }
  async function remove(id:string){
    if(!supabase||!window.confirm('Delete this lesson?'))return;
    const {error}=await supabase.from('lessons').delete().eq('id',id);
    if(error)setMessage(error.message);else{setMessage('Lesson deleted.');await loadLessons();}
  }
  return <section className="admin-module">
    <h2>Course lessons</h2>
    <p>Add lesson details and a secure content URL. Only preview lessons or active enrolled users can read lesson records.</p>
    <label>Course<select value={courseId} onChange={e=>{setCourseId(e.target.value);reset();}}><option value="">Choose a course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title} · {c.status}</option>)}</select></label>
    {lessons.map(lesson=><article className="order-card" key={lesson.id}><div><strong>{lesson.sort_order+1}. {lesson.title}</strong><p>{lesson.is_preview?'Preview lesson':'Enrolled students only'}</p></div><div className="admin-actions"><button type="button" className="small-button" onClick={()=>edit(lesson)}>Edit</button><button type="button" className="small-button" onClick={()=>void remove(lesson.id)}>Delete</button></div></article>)}
    <form className="form-panel" onSubmit={save}>
      <h3>{lessonId?'Edit lesson':'Add lesson'}</h3>
      <label>Lesson title<input required value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>Description<textarea rows={2} value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <label>Lesson content URL<input type="url" value={contentUrl} onChange={e=>setContentUrl(e.target.value)} placeholder="Secure hosted video or resource URL"/></label>
      <label>Sort order<input type="number" min="0" step="1" value={sortOrder} onChange={e=>setSortOrder(e.target.value)}/></label>
      <label><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Public preview lesson</label>
      <div className="admin-actions"><button className="pill-button" disabled={busy||!courseId}>{busy?'Saving…':lessonId?'Update lesson':'Add lesson'}</button><button type="button" className="small-button" onClick={reset}>Clear</button></div>
      {message&&<p role="status">{message}</p>}
    </form>
  </section>;
}

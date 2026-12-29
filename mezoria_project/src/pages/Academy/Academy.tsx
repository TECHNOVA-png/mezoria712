import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';
type Course={id:string;title:string;slug:string;description:string|null;image_url:string|null;price:number|null;currency:string;status:string};
const money=(v:number|null,c='PKR')=>new Intl.NumberFormat('en-PK',{style:'currency',currency:c,maximumFractionDigits:0}).format(Number(v||0));
export default function AcademyPage(){const [courses,setCourses]=useState<Course[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [search,setSearch]=useState('');const [sort,setSort]=useState('newest');const filteredCourses=useMemo(()=>{const term=search.trim().toLowerCase();const filtered=courses.filter(course=>!term||[course.title,course.description||''].some(value=>value.toLowerCase().includes(term)));return [...filtered].sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):sort==='price-low'?Number(a.price??0)-Number(b.price??0):sort==='price-high'?Number(b.price??0)-Number(a.price??0):0);},[courses,search,sort]);useEffect(()=>{let active=true;async function load(){if(!supabase){setError('Learning catalogue is temporarily unavailable.');setLoading(false);return;}const {data,error}=await supabase.from('courses').select('id,title,slug,description,image_url,price,currency,status').eq('status','published').order('created_at',{ascending:false});if(!active)return;if(error)setError('Courses could not be loaded. Please refresh and try again.');else setCourses((data||[]) as Course[]);setLoading(false);}void load();return()=>{active=false};},[]);return <main className="academy-page"><section className="blog-hero"><span className="blog-kicker">MÉZORIA ACADEMY · LEARN WITH PURPOSE</span><h1>Build skills.<br/><em>Create your future.</em></h1><p>Practical learning for digital creators, students and future entrepreneurs. Explore published courses and learn at your own pace.</p><div className="academy-admissions-cta"><Link className="pill-button" to="/admissions">Admissions & pathways ↗</Link><span>ENQUIRIES REVIEWED BY THE MÉZORIA TEAM</span></div><div className="blog-hero-foot"><span>LEARN · PRACTISE · GROW</span><span>YOUR NEXT CHAPTER STARTS HERE</span></div></section><AcademyTutor/><section className="blog-listing"><div className="blog-section-head"><div><span className="blog-kicker">THE COURSE LIBRARY</span><h2>Explore <em>courses.</em></h2></div><span className="shop-count">{filteredCourses.length} MATCHING</span></div><div className="form-grid" style={{marginBottom:24}}><label htmlFor="academy-course-search">Search courses<input id="academy-course-search" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by course title or topic"/></label><label htmlFor="academy-course-sort">Sort courses<select id="academy-course-sort" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Recently added</option><option value="title">Course title A–Z</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label></div>{loading?<p>Loading the course catalogue…</p>:error?<div className="notice">{error}</div>:filteredCourses.length?<div className="academy-course-grid">{filteredCourses.map(course=><article className="academy-course-card" key={course.id}><div className="academy-course-image">{course.image_url?<img src={course.image_url} alt={course.title} loading="lazy"/>:<div className="academy-course-placeholder"><span>MÉZORIA ACADEMY</span><strong>{course.title}</strong><small>LEARN SOMETHING NEW</small></div>}</div><div className="academy-course-copy"><span className="blog-kicker">FEATURED LEARNING</span><h3>{course.title}</h3><p>{course.description||'A practical course designed to help you build useful skills.'}</p><div className="academy-course-foot"><strong>{course.price===null?'Contact for details':money(course.price,course.currency)}</strong><Link to={`/academy/${course.slug}`}>View course ↗</Link></div></div></article>)}</div>:<div className="academy-empty"><span>{courses.length?"NO MATCHES":"COMING INTO FOCUS"}</span><h3>{courses.length?"No courses match your search.":"New learning experiences are on the way."}</h3><p>{courses.length?"Try another keyword or clear your search to see all published courses.":"Our course catalogue is being prepared. Contact us for course and mentorship updates."}</p>{courses.length&&<button type="button" className="small-button" onClick={()=>setSearch('')}>Clear search</button>}<Link className="pill-button" to="/contact">Ask about learning ↗</Link></div>}</section></main>;}

function AcademyTutor(){
 const [input,setInput]=useState('');
 const [busy,setBusy]=useState(false);
 const [messages,setMessages]=useState<{role:'user'|'assistant';content:string}[]>([{role:'assistant',content:'Welcome to MÉZORIA Academy. Ask me about your lessons, course topics, concepts or practice questions.'}]);
 async function send(value=input){
  const question=value.trim();
  if(!question||busy)return;
  setInput('');
  setMessages(old=>[...old,{role:'user',content:question}]);
  setBusy(true);
  try{
   if(!supabase)throw new Error('Academy learning support is temporarily unavailable.');
   const {data,error}=await supabase.functions.invoke('mezoria-assistant',{body:{message:question,history:messages.slice(-6),context:'The user is inside MÉZORIA Academy. Act as an academic AI tutor: explain course concepts clearly, give practical examples and practice questions, and keep answers focused on learning. Do not make claims about orders, payments or store policies.'}});
   if(error){let detail='';try{const response=(error as any).context;if(response&&typeof response.json==='function'){const payload=await response.json();detail=typeof payload?.error==='string'?payload.error:'';}}catch{/* Preserve the original function error when no JSON body is available. */}throw new Error(detail||error.message||'The Academy tutor could not respond.');}
   if(typeof data?.reply!=='string'||!data.reply.trim())throw new Error(typeof data?.error==='string'?data.error:'The tutor returned an empty answer. Please try a shorter question.');
   setMessages(old=>[...old,{role:'assistant',content:data.reply}]);
  }catch(error){
   setMessages(old=>[...old,{role:'assistant',content:error instanceof Error?error.message:'The Academy tutor is temporarily unavailable. Please try again shortly.'}]);
  }finally{setBusy(false);}
 }
 return <section className="blog-listing" aria-labelledby="academy-tutor-title">
  <div className="glass-panel academy-tutor-panel" style={{padding:'clamp(18px,3vw,30px)',borderRadius:22,maxWidth:920,margin:'0 auto'}}>
   <span className="blog-kicker">MÉZORIA ACADEMY · LEARNING SUPPORT</span>
   <h2 id="academy-tutor-title">Your AI <em>tutor.</em></h2>
   <p>Ask about a topic, request a simple explanation or practise what you have learned.</p>
   <div className="academy-tutor-chat" aria-live="polite" style={{display:'grid',gap:10,maxHeight:300,overflowY:'auto',padding:'12px 0'}}>
    {messages.map((message,index)=><div key={index} className={`academy-tutor-message ${message.role}`} style={{justifySelf:message.role==='user'?'end':'stretch',maxWidth:'90%',padding:'11px 14px',borderRadius:14,background:message.role==='user'?'#4B1024':'#F5EBDD',color:message.role==='user'?'#fff':'#21151a',whiteSpace:'pre-wrap'}}>{message.content}</div>)}
    {busy&&<p role="status">Thinking…</p>}
   </div>
   <div className="academy-tutor-suggestions" style={{display:'flex',gap:8,flexWrap:'wrap',margin:'8px 0 14px'}}>
    {['Explain a topic simply','Give me an example','Create a practice quiz'].map(s=><button key={s} type="button" className="small-button" disabled={busy} onClick={()=>void send(s)}>{s}</button>)}
   </div>
   <form className="academy-tutor-form" onSubmit={event=>{event.preventDefault();void send();}} style={{display:'flex',gap:8,flexWrap:'wrap'}}>
    <input aria-label="Ask the Academy AI tutor" value={input} onChange={event=>setInput(event.target.value)} maxLength={2000} placeholder="Ask your learning question…" style={{flex:'1 1 220px',minWidth:0}}/>
    <button className="pill-button" type="submit" disabled={busy||!input.trim()}>{busy?'Thinking…':'Ask tutor'}</button>
   </form>
  </div>
 </section>;
}

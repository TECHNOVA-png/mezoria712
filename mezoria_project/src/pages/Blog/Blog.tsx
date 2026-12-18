import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock3 } from 'lucide-react';
import { supabase } from '../../config/supabase';
type Article={slug:string;title:string;excerpt:string;body:string;image_url?:string|null;published_at?:string|null;tags:string[];author:string;category:string;readTime:string};
const sample:Article[]=[
{slug:'build-digital-skills-that-travel-with-you',title:'Build digital skills that travel with you',excerpt:'A practical starting point for students who want to turn curiosity into real, portable skills.',category:'LEARNING & GROWTH',author:'MÉZORIA EDITORIAL',published_at:'2026-12-10',readTime:'6 min read',tags:['Digital skills','Students','Career'],body:`# Start with skills, not shortcuts

The internet makes opportunity feel close, but progress still comes from learning one useful skill at a time. If you are a student, creator or early-stage freelancer, the best place to begin is with a skill you can practise and show.

## Choose one direction for your first month

You do not need to learn everything at once. Pick one practical area: website development, design, content strategy, spreadsheets or AI-assisted workflows. Give yourself a clear outcome, such as building a small portfolio website or designing a complete social campaign.

## Learn by making

Watching tutorials can help you understand a concept, but a finished project shows what you can actually do. Build something small, ask for feedback and improve it. Save screenshots, notes and the final result so you can explain your process.

## Make your work easy to understand

A simple portfolio should answer three questions: what did you make, who does it help, and what tools did you use? Clear examples are more convincing than a long list of skills.

## Keep a steady rhythm

Try a repeatable weekly routine: learn a concept, apply it in a mini project, review what did not work and publish your progress. Consistency makes your skills stronger and your work easier to trust.

**Your next step:** choose one skill and define a tiny project you can finish this week.`},
{slug:'a-student-friendly-guide-to-ai-tools',title:'A student-friendly guide to using AI tools',excerpt:'Use AI to understand difficult ideas, practise actively and organise your study — without handing over your thinking.',category:'AI & PRODUCTIVITY',author:'MÉZORIA LEARNING DESK',published_at:'2026-12-12',readTime:'7 min read',tags:['AI tools','Study','Productivity'],body:`# Let AI support your learning

AI tools can explain a difficult topic in a different way, generate practice questions and help you organise revision. They are most useful when you stay involved in the thinking.

## Ask for explanations, not just answers

Instead of asking for a final answer, ask an AI assistant to explain the concept step by step, give a simple example and then ask you a question to check your understanding. If the explanation feels unclear, request another analogy.

## Turn notes into active practice

You can ask for flashcards, short quizzes or a mock test based on your own notes. Attempt the questions before looking at the solutions. This turns passive reading into retrieval practice.

## Check important information

AI can make mistakes, invent references or miss context. Compare important facts with your textbook, teacher's notes or a reliable primary source. Never submit generated work as your own without understanding and following your school's rules.

## Protect your privacy

Do not paste passwords, private student records, identity documents or sensitive personal information into an AI tool. Use only the information needed for the task.

## A simple prompt to try

“Explain [topic] for a first-year student. Start with the core idea, use one everyday example, list three common mistakes, then quiz me with five questions one at a time.”

Use the tool as a patient study partner — your understanding is still the goal.`},
{slug:'make-your-first-digital-product',title:'Make your first digital product useful and simple',excerpt:'From a small problem to a polished planner, template or guide: a beginner-friendly product workflow.',category:'CREATIVE BUSINESS',author:'MÉZORIA STUDIO',published_at:'2026-12-15',readTime:'8 min read',tags:['Digital products','Creators','Business'],body:`# Start with a real problem

A useful digital product does not need to be huge. It needs to help a clearly defined person complete a task more easily. A student may need a revision planner; a small business may need a content calendar; a freelancer may need a client onboarding checklist.

## Validate the idea before designing

Write down the problem, who experiences it and what a successful result looks like. Look at questions people already ask, review existing solutions and identify what you can make clearer or more convenient. Avoid copying another creator's work.

## Build the smallest complete version

Create only the pages or features needed to deliver the promised result. Check spelling, links, print margins, mobile readability and file compatibility. If it is a template, include a short getting-started guide.

## Present it honestly

Use clear preview images, a precise description and a list of what is included. State the file format, software requirements and whether the item is editable. Do not promise outcomes that the product cannot guarantee.

## Improve from real feedback

Ask early users where they got stuck. Fix confusing instructions, missing pages and usability issues before adding more features. A focused product that works well is better than a large bundle that feels unfinished.

**A useful first launch:** one audience, one problem, one polished product and one clear product page.`},
];
const date=(v?:string|null)=>v?new Date(v).toLocaleDateString('en',{month:'long',day:'numeric',year:'numeric'}):'MÉZORIA JOURNAL';
function blocks(body:string){return body.split('\n').map((line,i)=>{if(line.startsWith('# '))return <h2 key={i}>{line.slice(2)}</h2>;if(line.startsWith('## '))return <h3 key={i}>{line.slice(3)}</h3>;if(line.trim())return <p key={i}>{line.replace(/^\*\*(.*?)\*\*$/,'$1')}</p>;return null;});}
export function BlogPage(){const [remote,setRemote]=useState<Article[]>([]);useEffect(()=>{if(!supabase)return;supabase.from('blog_posts').select('title,slug,excerpt,body,image_url,published_at,tags').eq('status','published').order('published_at',{ascending:false}).then(({data,error})=>{if(error||!data)return;setRemote(data.map((p:any)=>({slug:p.slug,title:p.title,excerpt:p.excerpt||'',body:p.body||'',image_url:p.image_url,published_at:p.published_at,tags:p.tags||[],author:'MÉZORIA EDITORIAL',category:'THE JOURNAL',readTime:'5 min read'})));});},[]);const articles=remote.length?remote:sample;return <main className="blog-page"><header className="blog-hero"><span className="blog-kicker">MÉZORIA / THE JOURNAL</span><h1>Ideas to help you<br/><em>learn, make & grow.</em></h1><p>Thoughtful notes on digital skills, AI, creativity and building something of your own.</p><div className="blog-hero-foot"><span>LEARN WITH INTENTION</span><span>ISSUE NO. 01 — 2026</span></div></header><section className="blog-listing"><div className="blog-section-head"><div><span className="blog-kicker">THE LATEST STORIES</span><h2>Read something <em>good.</em></h2></div><span>{articles.length.toString().padStart(2,'0')} STORIES</span></div><div className="blog-grid">{articles.map((a,i)=><article className={i===0?'blog-card blog-card-featured':'blog-card'} key={a.slug}><Link className="blog-card-art" to={`/blog/${a.slug}`}>{a.image_url?<img src={a.image_url} alt=""/>:<div className="blog-art-placeholder"><span>MÉZORIA JOURNAL</span><strong>0{i+1}</strong><small>{a.category}</small></div>}</Link><div className="blog-card-copy"><span className="blog-kicker">{a.category}</span><h3><Link to={`/blog/${a.slug}`}>{a.title}</Link></h3><p>{a.excerpt}</p><div className="blog-card-meta"><span>{date(a.published_at)}</span><span>{a.readTime}</span><Link to={`/blog/${a.slug}`}>Read story <ArrowUpRight size={14}/></Link></div></div></article>)}</div></section></main>}
export function ArticlePage(){const {slug}=useParams();const [remote,setRemote]=useState<Article|null>(null);useEffect(()=>{let active=true;if(supabase&&slug)supabase.from('blog_posts').select('title,slug,excerpt,body,image_url,published_at,tags').eq('slug',slug).eq('status','published').maybeSingle().then(({data})=>{if(active&&data)setRemote({slug:data.slug,title:data.title,excerpt:data.excerpt||'',body:data.body||'',image_url:data.image_url,published_at:data.published_at,tags:data.tags||[],author:'MÉZORIA EDITORIAL',category:'THE JOURNAL',readTime:'5 min read'});});return()=>{active=false}},[slug]);const article=useMemo(()=>remote||sample.find(x=>x.slug===slug)||null,[remote,slug]);if(!article)return <main className="blog-page"><div className="article-not-found"><h1>Story not found.</h1><Link to="/blog">Back to the journal <ArrowRight size={15}/></Link></div></main>;return <main className="blog-page article-page"><div className="article-topline"><Link to="/blog"><ArrowLeft size={14}/> All stories</Link><span>{article.category}</span></div><header className="article-hero"><span className="blog-kicker">{article.category}</span><h1>{article.title}</h1><p>{article.excerpt}</p><div className="article-byline"><span>{article.author}</span><span><CalendarDays size={13}/>{date(article.published_at)}</span><span><Clock3 size={13}/>{article.readTime}</span></div></header>{article.image_url&&<div className="article-cover"><img src={article.image_url} alt=""/></div>}<article className="article-body">{blocks(article.body)}</article><div className="article-tags">{article.tags.map(t=><span key={t}>#{t}</span>)}</div><footer className="article-end"><BookOpen size={20}/><h2>Keep learning. Keep creating.</h2><Link to="/blog">Explore more stories <ArrowUpRight size={15}/></Link></footer></main>}

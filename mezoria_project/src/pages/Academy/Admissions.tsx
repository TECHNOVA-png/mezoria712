import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, GraduationCap, Sparkles } from 'lucide-react';
import { supabase } from '../../config/supabase';

const programmes = [
  { title: 'School & academic support', detail: 'Structured learning support for senior-school students and exam preparation.', image: 'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?auto=format&fit=crop&w=1000&q=85', tag: 'ACADEMIC PATHWAY' },
  { title: 'Digital skills & technology', detail: 'Practical pathways in AI tools, web development, design and digital work.', image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=85', tag: 'SKILLS PATHWAY' },
  { title: 'Creative business & entrepreneurship', detail: 'Build confidence in e-commerce, content, marketing and independent projects.', image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=85', tag: 'CREATOR PATHWAY' },
];

export default function AdmissionsPage() {
  const [form, setForm] = useState({ name: '', email: '', programme: programmes[0].title, level: '', schedule: 'Flexible', note: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setMessage('Admissions enquiries are temporarily unavailable. Please try again later.'); return; }
    setBusy(true); setMessage('');
    const body = [
      'Academy admission enquiry',
      'Programme: ' + form.programme,
      'Current level: ' + (form.level.trim() || 'Not specified'),
      'Preferred schedule: ' + form.schedule,
      'Additional note: ' + (form.note.trim() || 'None'),
    ].join('\n');
    try {
      const { error } = await supabase.from('contact_messages').insert({
        name: form.name.trim(), email: form.email.trim(),
        subject: 'Academy admission enquiry — ' + form.programme,
        message: body,
      });
      if (error) throw error;
      setMessage('Your admission enquiry has been received. Our team will review it and contact you with the relevant programme details. This is an enquiry, not a confirmed seat or enrolment.');
      setForm({ name: '', email: '', programme: programmes[0].title, level: '', schedule: 'Flexible', note: '' });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your enquiry could not be sent. Please try again.');
    } finally { setBusy(false); }
  }
  return <main className="admissions-page">
    <section className="admissions-hero">
      <div className="admissions-hero-copy">
        <span className="blog-kicker">MÉZORIA ACADEMY · ADMISSIONS</span>
        <h1>Your next chapter<br/><em>starts with a yes.</em></h1>
        <p>Find a learning path that meets you where you are. Explore academic support, digital skills and creative business learning—then tell us what you want to build.</p>
        <div className="admissions-hero-actions"><a className="pill-button" href="#admission-enquiry">Start an enquiry <ArrowUpRight size={15}/></a><Link className="text-arrow-link" to="/academy">Explore courses <ArrowRight size={15}/></Link></div>
        <div className="admissions-proofline"><span><CheckCircle2 size={15}/> Human-reviewed enquiries</span><span><BookOpen size={15}/> Clear programme guidance</span></div>
      </div>
      <div className="admissions-hero-image">
        <img src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1400&q=88" alt="Students learning together around a table" fetchPriority="high"/>
        <div className="admissions-image-caption"><span>LEARN WITH PURPOSE</span><strong>Make room<br/>for possibility.</strong><small>01 / MÉZORIA ACADEMY</small></div>
        <span className="admissions-image-seal"><GraduationCap size={22}/><b>LEARN<br/>GROW</b></span>
      </div>
    </section>
    <section className="admissions-pathways">
      <div className="admissions-section-heading"><div><span className="blog-kicker">CHOOSE YOUR DIRECTION</span><h2>Three ways to<br/><em>move forward.</em></h2></div><p>Tell us which pathway feels closest. We will help you understand the next steps, available learning formats and relevant courses.</p></div>
      <div className="admissions-programme-grid">{programmes.map((programme, index) => <article className="admissions-programme-card" key={programme.title}>
        <div className="admissions-programme-image"><img src={programme.image} alt="" loading="lazy"/><span>0{index + 1}</span></div>
        <div className="admissions-programme-copy"><span className="blog-kicker">{programme.tag}</span><h3>{programme.title}</h3><p>{programme.detail}</p><a href="#admission-enquiry" onClick={() => setForm(old => ({ ...old, programme: programme.title }))}>Enquire about this path <ArrowUpRight size={14}/></a></div>
      </article>)}</div>
    </section>
    <section className="admissions-process">
      <div className="admissions-process-intro"><span className="blog-kicker">A CLEAR, HUMAN PROCESS</span><h2>From interest<br/><em>to your first lesson.</em></h2><p>No automatic admission promises. We review your enquiry, confirm what is currently available and share the right next step before you commit.</p></div>
      <div className="admissions-steps">
        <article><b>01</b><div><strong>Send your enquiry</strong><p>Choose a pathway and tell us a little about your goals.</p></div></article>
        <article><b>02</b><div><strong>Review & guidance</strong><p>Our team reviews the request and follows up about fit, availability and requirements.</p></div></article>
        <article><b>03</b><div><strong>Confirm your place</strong><p>Any fees, schedule, access and enrolment steps are shared for your approval first.</p></div></article>
        <article><b>04</b><div><strong>Begin learning</strong><p>Once confirmed, your learning details and relevant resources are shared.</p></div></article>
      </div>
    </section>
    <section className="admissions-enquiry" id="admission-enquiry">
      <div className="admissions-enquiry-copy"><span className="blog-kicker">ADMISSIONS · ENQUIRY FORM</span><h2>Let's find<br/><em>your starting point.</em></h2><p>Share your details and the pathway you are interested in. We will respond with programme information and next steps.</p><div className="admissions-contact-note"><CalendarDays size={17}/><span>Submitting this form does not reserve a seat or create a paid enrolment.</span></div><Link to="/contact">Have another question? Contact MÉZORIA <ArrowUpRight size={14}/></Link></div>
      <form className="admissions-form" onSubmit={submit}>
        <label>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={form.name} onChange={e=>setForm(old=>({...old,name:e.target.value}))}/></label>
        <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={e=>setForm(old=>({...old,email:e.target.value}))}/></label>
        <label>Interested pathway<select value={form.programme} onChange={e=>setForm(old=>({...old,programme:e.target.value}))}>{programmes.map(p=><option key={p.title}>{p.title}</option>)}</select></label>
        <div className="admissions-form-split"><label>Current level (optional)<input maxLength={100} value={form.level} onChange={e=>setForm(old=>({...old,level:e.target.value}))} placeholder="e.g. Grade 11, beginner"/></label><label>Preferred schedule<select value={form.schedule} onChange={e=>setForm(old=>({...old,schedule:e.target.value}))}><option>Flexible</option><option>Weekday</option><option>Weekend</option><option>Evening</option></select></label></div>
        <label>What would you like to learn? (optional)<textarea rows={4} maxLength={1500} value={form.note} onChange={e=>setForm(old=>({...old,note:e.target.value}))} placeholder="Share your goals or questions…"/></label>
        <button className="pill-button" disabled={busy}>{busy?'Sending enquiry…':'Send admission enquiry'} <ArrowUpRight size={15}/></button>
        {message&&<p className="notice" role="status">{message}</p>}
        <small>We use these details only to respond to your enquiry under the MÉZORIA privacy policy.</small>
      </form>
    </section>
  </main>;
}

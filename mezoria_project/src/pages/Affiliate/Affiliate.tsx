import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight,ChartNoAxesCombined,Gift,Link2,Wallet } from 'lucide-react';
import { supabase } from '../../config/supabase';
type Affiliate={id:string;status:string;referral_code:string;public_id?:string|null;display_name:string;commission_rate:number;follower_count?:number;follower_verified?:boolean};
export default function AffiliatePage(){const [user,setUser]=useState<any>(null);const [application,setApplication]=useState<Affiliate|null>(null);const [stats,setStats]=useState<any[]>([]);const [statsLoading,setStatsLoading]=useState(true);const [statsError,setStatsError]=useState('');const [form,setForm]=useState({display_name:'',phone:'',instagram_url:'',tiktok_url:'',youtube_url:'',pinterest_url:'',facebook_url:'',website_url:'',blog_url:'',preferred_contact:'email',payout_method:'Payoneer',payout_details:'',follower_count:'',follower_proof_url:'',application_note:'',primary_platform:'Instagram',promotional_rules_accepted:false});const [busy,setBusy]=useState(false);const [payoutBusy,setPayoutBusy]=useState(false);const [message,setMessage]=useState('');useEffect(() => {
  const client = supabase;
  if (!client) {
    setStatsLoading(false);
    return;
  }
  let cancelled = false;
  async function loadAffiliate() {
    if (!client) return;
    const { data: authData, error: authError } = await client.auth.getUser();
    if (cancelled) return;
    if (authError) {
      setStatsError('Your sign-in status could not be verified. Please refresh or sign in again.');
      setStatsLoading(false);
      return;
    }
    const currentUser = authData.user;
    setUser(currentUser);
    if (!currentUser) {
      setStatsLoading(false);
      return;
    }
    const { data: affiliate, error: affiliateError } = await client
      .from('affiliates')
      .select('*')
      .eq('user_id', currentUser.id)
      .maybeSingle();
    if (cancelled) return;
    if (affiliateError) {
      setStatsError('Your partner application could not be checked. No new application has been submitted. Please refresh and try again.');
      setStatsLoading(false);
      return;
    }
    if (!affiliate) {
      setStatsLoading(false);
      return;
    }
    setApplication(affiliate as Affiliate);
    const [commissions, conversions, payouts, clicks] = await Promise.all([
      client.from('affiliate_commissions').select('id,amount,currency,status,created_at,available_at').eq('affiliate_id', affiliate.id).order('created_at', { ascending: false }),
      client.from('affiliate_conversions').select('id,order_id,amount,currency,status,created_at').eq('affiliate_id', affiliate.id).order('created_at', { ascending: false }),
      client.from('affiliate_payouts').select('id,amount,currency,status,payout_method,created_at').eq('affiliate_id', affiliate.id).order('created_at', { ascending: false }),
      client.from('affiliate_clicks').select('id,created_at,landing_path,utm_source,utm_campaign').eq('affiliate_id', affiliate.id).order('created_at', { ascending: false })
    ]);
    if (cancelled) return;
    const failed = [commissions, conversions, payouts, clicks].filter(result => result.error);
    if (failed.length) {
      setStatsError('Some affiliate reports could not be loaded. Metrics are hidden until the data connection is available.');
    } else {
      setStats([
        { kind: 'commissions', rows: commissions.data || [] },
        { kind: 'conversions', rows: conversions.data || [] },
        { kind: 'payouts', rows: payouts.data || [] },
        { kind: 'clicks', rows: clicks.data || [] }
      ]);
    }
    setStatsLoading(false);
  }
  void loadAffiliate().catch(() => {
    if (!cancelled) {
      setStatsError('Affiliate reports could not be loaded. Please refresh and try again.');
      setStatsLoading(false);
    }
  });
  return () => { cancelled = true; };
}, []);
function isPayoutEligible(row:any){return !!row.available_at&&new Date(row.available_at).getTime()<=Date.now();}function hasAvailablePayoutBalance(){const commissions=stats.find(x=>x.kind==='commissions')?.rows||[];const payouts=stats.find(x=>x.kind==='payouts')?.rows||[];const currencies=Array.from(new Set(commissions.filter((x:any)=>['approved','payable'].includes(x.status)&&isPayoutEligible(x)).map((x:any)=>x.currency)));return currencies.some((currency:any)=>{const earned=commissions.filter((x:any)=>x.currency===currency&&['approved','payable'].includes(x.status)&&isPayoutEligible(x)).reduce((sum:number,x:any)=>sum+Number(x.amount||0),0);const reserved=payouts.filter((x:any)=>x.currency===currency&&['requested','approved','paid'].includes(x.status)).reduce((sum:number,x:any)=>sum+Number(x.amount||0),0);return Number.isFinite(earned-reserved)&&earned-reserved>0;});}async function requestPayout(){const client=supabase;if(!client||!application||payoutBusy)return;setPayoutBusy(true);setMessage('');try{const {data,error}=await client.functions.invoke('affiliate-request-payout',{body:{}});if(error||data?.error)throw new Error(error?.message||data?.error||'Payout request failed.');const {data:rows,error:refreshError}=await client.from('affiliate_payouts').select('id,amount,currency,status,payout_method,created_at').eq('affiliate_id',application.id).order('created_at',{ascending:false});if(refreshError)throw new Error('Your payout request was submitted, but the updated history could not be loaded. Refresh the page to verify its status.');setStats(old=>[...old.filter(x=>x.kind!=='payouts'),{kind:'payouts',rows:rows||[]}]);setMessage('Payout request submitted for admin review.');}catch(error){setMessage(error instanceof Error?error.message:'Payout request failed. Please try again.');}finally{setPayoutBusy(false);}}async function apply(e:React.FormEvent){e.preventDefault();const client=supabase;if(!client||!user||busy)return;const followerCount=Number(form.follower_count);if(!form.display_name.trim()){setMessage('Enter the name you want partners to see.');return;}if(!Number.isSafeInteger(followerCount)||followerCount<500){setMessage('Enter a whole-number audience count of at least 500.');return;}if(!form.promotional_rules_accepted){setMessage('Please accept the MÉZORIA promotional rules before applying.');return;}const urlFields=['instagram_url','tiktok_url','youtube_url','pinterest_url','facebook_url','website_url','blog_url','follower_proof_url'] as const;const normalizedUrls:Record<string,string>={};for(const key of urlFields){const value=form[key].trim();if(!value){if(key==='follower_proof_url'){setMessage('Add a public profile or audience-proof URL.');return;}normalizedUrls[key]='';continue;}try{const parsed=new URL(value);if(!['http:','https:'].includes(parsed.protocol)){setMessage('Use an HTTP or HTTPS link for '+key.replace('_url','')+'.');return;}normalizedUrls[key]=parsed.toString();}catch{setMessage('Enter a valid HTTP or HTTPS link for '+key.replace('_url','')+'.');return;}}const payload={...form,display_name:form.display_name.trim(),phone:form.phone.trim(),follower_count:followerCount,payout_details:form.payout_details.trim(),application_note:form.application_note.trim(),...normalizedUrls};setBusy(true);setMessage('');try{const {data,error}=await client.functions.invoke('affiliate-apply',{body:payload});if(error||data?.error){setMessage(error?.message||data?.error||'Application could not be submitted.');return;}if(!data?.application||typeof data.application!=='object'){setMessage('The application service returned an unexpected response. Please refresh before trying again.');return;}setApplication(data.application);setMessage('Application submitted. Your referral link will activate after admin approval.');}catch(error){setMessage(error instanceof Error?error.message:'Application could not be submitted. Please try again.');}finally{setBusy(false);}}const url=application?window.location.origin+'/?ref='+encodeURIComponent(application.referral_code)+'&utm_source=affiliate&utm_medium=partner&utm_campaign=partner-share':'';async function shareReferralLink(){if(!url)return;try{if(navigator.share){await navigator.share({title:'Join me at MÉZORIA',text:'Explore learning, digital products and creative services at MÉZORIA.',url});}else{await navigator.clipboard.writeText(url);setMessage('Referral link copied.');}}catch(error){if(error instanceof Error&&error.name!=='AbortError')setMessage('Could not share the link. Please copy it instead.');}}function downloadStatement(){const commissions=stats.find(x=>x.kind==='commissions')?.rows||[];const conversions=stats.find(x=>x.kind==='conversions')?.rows||[];const payouts=stats.find(x=>x.kind==='payouts')?.rows||[];const clicks=stats.find(x=>x.kind==='clicks')?.rows||[];const rows:any[][]=[['record_type','record_id','date','status','amount','currency','details'],...commissions.map((x:any)=>['commission',x.id,x.created_at,x.status,x.amount,x.currency,x.available_at?'Available from '+x.available_at:'']),...conversions.map((x:any)=>['conversion',x.id,x.created_at,x.status,x.amount,x.currency,'Order '+(x.order_id||'')]),...payouts.map((x:any)=>['payout',x.id,x.created_at,x.status,x.amount,x.currency,(x.payout_method||'')+' '+(x.payout_reference||'')]),...clicks.map((x:any)=>['click',x.id,x.created_at,'tracked','','',((x.landing_path||'/')+' '+(x.utm_source||'')+' '+(x.utm_campaign||'')).trim()])];const safeCell=(value:unknown)=>{const raw=String(value??'');const protectedValue=/^\s*[=+@-]/.test(raw)?"'"+raw:raw;return '"'+protectedValue.replace(/"/g,'""')+'"';};const csv=rows.map(row=>row.map(safeCell).join(',')).join('\r\n');const blob=new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'});const objectUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.href=objectUrl;link.download='mezoria-affiliate-statement.csv';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);}return <main className="affiliate-page"><header className="affiliate-hero"><span className="blog-kicker">MÉZORIA / PARTNER WITH US</span><h1>Good things grow<br/><em>when shared.</em></h1><p>Share products, learning and creative services you genuinely believe in. Earn on eligible, verified referrals.</p><div className="affiliate-rate-grid"><article><Gift/><span>DIGITAL PRODUCTS</span><strong>Set by campaign</strong></article><article><ChartNoAxesCombined/><span>QUALIFIED SERVICES</span><strong>Set by campaign</strong></article><article><Wallet/><span>HOODIES</span><strong>Check eligibility</strong></article></div><small>Rates and product eligibility are determined by the active partner terms and campaign settings.</small></header><section className="affiliate-apply"><div><span className="blog-kicker">THE MÉZORIA PARTNER PROGRAM</span><h2>Grow with <em>purpose.</em></h2><p>Apply with your social or website profile. A minimum of 500 genuine followers is required. Our team manually reviews your profile and audience proof before approval. Partners with 500–999 verified followers receive a custom MÉZORIA promotional username (for example, mezoria_official00001) to use when promoting the brand; partners with 1,000+ verified followers may promote through their own social media account. This rule is about the social account used for promotion, not the payout destination. Every promotional video must tag MÉZORIA’s official social account and mention MÉZORIA in its caption or description. Each approved commission has a 14-day hold from the time it is recorded before it can be requested for payout; refunds, cancellations, disputes and fraud checks can delay or disqualify commission. Refunds, cancellations, disputes and fraud checks can delay or disqualify commission. Clicks are not sales, and payouts are manually reviewed.</p>{!user&&<Link className="pill-button" to="/login">Sign in to apply <ArrowUpRight size={15}/></Link>}{application&&<div className="affiliate-status"><strong>Application status: {application.status}</strong>{application.status==='approved'?<>{statsLoading&&<p role="status">Loading your affiliate reports…</p>}{statsError&&<p role="alert">{statsError}</p>}{!statsLoading&&!statsError&&<><p>{Number(application.follower_count||0)>=1000?<p>Promotion identity: <b>Use your verified social media account</b></p>:<p>Your MÉZORIA promotional username: <b>{application.public_id||'Assigned after approval'}</b></p>}</p><p>Your referral code: <b>{application.referral_code}</b></p><p>Verified audience: {application.follower_count||0} followers</p><p>{url}</p><div className="affiliate-link-actions"><button type="button" className="small-button" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage("Referral link copied.");}catch{setMessage("Clipboard unavailable. Select and copy the referral URL above.");}}}><Link2 size={14}/> Copy referral link</button><button type="button" className="small-button" onClick={shareReferralLink}>Share link</button></div>{Array.from(new Set([...(stats.find(x=>x.kind==='commissions')?.rows||[]).map((x:any)=>x.currency),...(stats.find(x=>x.kind==='payouts')?.rows||[]).map((x:any)=>x.currency)])).map(currency=><div key={currency}><h3>{currency} earnings</h3><div className="admin-stats-grid"><article className="admin-stat-card"><span>Pending commission</span><strong>{(stats.find(x=>x.kind==='commissions')?.rows||[]).filter((x:any)=>x.currency===currency&&x.status==='pending').reduce((n:number,x:any)=>n+Number(x.amount||0),0).toLocaleString()} {currency}</strong></article><article className="admin-stat-card"><span>Approved commissions</span><strong>{(stats.find(x=>x.kind==='commissions')?.rows||[]).filter((x:any)=>x.currency===currency&&['approved','payable'].includes(x.status)).reduce((n:number,x:any)=>n+Number(x.amount||0),0).toLocaleString()} {currency}</strong></article><article className="admin-stat-card"><span>On 14-day hold</span><strong>{(stats.find(x=>x.kind==='commissions')?.rows||[]).filter((x:any)=>x.currency===currency&&['approved','payable'].includes(x.status)&&!isPayoutEligible(x)).reduce((n:number,x:any)=>n+Number(x.amount||0),0).toLocaleString()} {currency}</strong></article><article className="admin-stat-card"><span>Already requested / approved</span><strong>{(stats.find(x=>x.kind==='payouts')?.rows||[]).filter((x:any)=>x.currency===currency&&['requested','approved'].includes(x.status)).reduce((n:number,x:any)=>n+Number(x.amount||0),0).toLocaleString()} {currency}</strong></article><article className="admin-stat-card"><span>Available to request</span><strong>{Math.max(0,(stats.find(x=>x.kind==='commissions')?.rows||[]).filter((x:any)=>x.currency===currency&&['approved','payable'].includes(x.status)&&isPayoutEligible(x)).reduce((n:number,x:any)=>n+Number(x.amount||0),0)-(stats.find(x=>x.kind==='payouts')?.rows||[]).filter((x:any)=>x.currency===currency&&['requested','approved','paid'].includes(x.status)).reduce((n:number,x:any)=>n+Number(x.amount||0),0)).toLocaleString()} {currency}</strong></article><article className="admin-stat-card"><span>Paid out</span><strong>{(stats.find(x=>x.kind==='payouts')?.rows||[]).filter((x:any)=>x.currency===currency&&x.status==='paid').reduce((n:number,x:any)=>n+Number(x.amount||0),0).toLocaleString()} {currency}</strong></article></div></div>)}<div className="admin-stats-grid"><article className="admin-stat-card"><span>Referral clicks</span><strong>{stats.find(x=>x.kind==='clicks')?.rows.length||0}</strong></article><article className="admin-stat-card"><span>Recorded conversions</span><strong>{stats.find(x=>x.kind==='conversions')?.rows.length||0}</strong></article><article className="admin-stat-card"><span>Recorded conversions per tracked click</span><strong>{((stats.find(x=>x.kind==='clicks')?.rows.length||0)>0?((stats.find(x=>x.kind==='conversions')?.rows.length||0)/(stats.find(x=>x.kind==='clicks')?.rows.length||1))*100:0).toFixed(1)}%</strong></article></div><h3>Recent referral activity</h3>{stats.find(x=>x.kind==='clicks')?.rows.length?stats.find(x=>x.kind==='clicks').rows.slice(0,10).map((x:any)=><p key={x.id}>Visit · {x.landing_path||'/'} · {new Date(x.created_at).toLocaleDateString()} {x.utm_source?`· Source: ${x.utm_source}`:''}{x.utm_campaign?` · Campaign: ${x.utm_campaign}`:''}</p>):<p>No referral clicks recorded yet. Share your link to start tracking visits.</p>}<h3>Commission history</h3><button className="small-button" type="button" disabled={statsLoading||!!statsError} onClick={downloadStatement}>Download statement CSV</button>{stats.find(x=>x.kind==='commissions')?.rows.length?stats.find(x=>x.kind==='commissions').rows.map((x:any)=><p key={x.id}>{x.status} · {x.amount} {x.currency} · {new Date(x.created_at).toLocaleDateString()}</p>):<p>No verified commissions yet.</p>}<h3>Referral orders</h3>{stats.find(x=>x.kind==='conversions')?.rows.length?stats.find(x=>x.kind==='conversions').rows.map((x:any)=><p key={x.id}>Order {x.order_id||'—'} · {x.status} · {x.amount} {x.currency}</p>):<p>No referred orders recorded yet.</p>}<h3>Payouts</h3><button className="small-button" disabled={payoutBusy||statsLoading||!!statsError||!hasAvailablePayoutBalance()} onClick={requestPayout}>{payoutBusy?'Submitting…':statsLoading?'Loading balance…':statsError?'Balance unavailable':hasAvailablePayoutBalance()?'Request available payout':'No available balance'}</button>{stats.find(x=>x.kind==='payouts')?.rows.length?stats.find(x=>x.kind==='payouts').rows.map((x:any)=><p key={x.id}>{x.status} · {x.amount} {x.currency} · {x.payout_method||'—'}{x.payout_reference?' · Reference '+x.payout_reference:''}{x.paid_at?' · Paid '+new Date(x.paid_at).toLocaleDateString():''}</p>):<p>No payout requests recorded yet.</p>}</>}</>:<p>Your referral link will be available after admin approval.</p>}</div>}</div>{statsLoading&&user&&!application&&<p role="status">Checking your partner application…</p>}{statsError&&!application&&<p role="alert">{statsError}</p>}{user&&!application&&!statsError&&<form className="glass-panel form-panel" onSubmit={apply}><h2>Apply to become a partner</h2>{Object.entries({display_name:'Display name',phone:'Phone / WhatsApp',instagram_url:'Instagram profile URL',tiktok_url:'TikTok profile URL',youtube_url:'YouTube URL',pinterest_url:'Pinterest URL',facebook_url:'Facebook URL',website_url:'Website URL',blog_url:'Blog URL',payout_details:'Payout details (optional)',follower_count:'Followers on selected primary social account (minimum 500)',follower_proof_url:'Public profile / audience insights proof URL',application_note:'Why would you like to join?'}).map(([key,label])=><label key={key}>{label}{key==='application_note'?<textarea rows={3} value={(form as any)[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<input required={['display_name','follower_count','follower_proof_url'].includes(key)} type={key==='follower_count'?'number':key.endsWith('_url')?'url':'text'} min={key==='follower_count'?500:undefined} step={key==='follower_count'?1:undefined} maxLength={key==='follower_count'?8:key.endsWith('_url')?2048:160} value={(form as any)[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}<label>Primary social account for follower verification<select value={form.primary_platform} onChange={e=>setForm({...form,primary_platform:e.target.value})}><option>Instagram</option><option>TikTok</option><option>YouTube</option><option>Pinterest</option><option>Facebook</option></select></label><label>Preferred payout<select value={form.payout_method} onChange={e=>setForm({...form,payout_method:e.target.value})}><option>Payoneer</option><option>JazzCash</option><option>Easypaisa</option><option>Bank transfer</option></select></label><label className="affiliate-rules-accept"><input type="checkbox" checked={form.promotional_rules_accepted} onChange={e=>setForm({...form,promotional_rules_accepted:e.target.checked})}/> I agree to use my own verified social account if I have 1,000+ genuine followers, or my assigned MÉZORIA username if I have 500–999; tag/mention MÉZORIA in every promotional video; disclose affiliate links; and follow the partner conduct rules.</label><button className="pill-button" disabled={busy}>{busy?'Submitting…':'Submit application'}</button>{message&&<p>{message}</p>}</form>}</section></main>}
export function MezoriaAssistant(){
 const [open,setOpen]=useState(false);
 const [input,setInput]=useState('');
 const [busy,setBusy]=useState(false);
 const [messages,setMessages]=useState<{role:'user'|'assistant';content:string}[]>([{role:'assistant',content:'Hi! I’m the MÉZORIA guide. I can help you explore hoodies, digital products, learning and creative services.'}]);
 const [lessonContext,setLessonContext]=useState('');
 useEffect(()=>{
  const sync=()=>{
   const expanded=Array.from(document.querySelectorAll<HTMLElement>('[data-mezoria-lesson-context][open]'));
   const cards=Array.from(new Set(expanded.map(node=>node.closest('.learning-lesson-card')||node)));
   const context=cards.map(card=>card.textContent?.replace(/\\s+/g,' ').trim()).filter(Boolean).join('\\n\\n');
   setLessonContext(context.slice(0,5000));
  };
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('toggle',sync,true);
  return()=>{observer.disconnect();document.removeEventListener('toggle',sync,true)};
 },[]);
 async function send(value=input){
  const question=value.trim();
  if(!question||busy)return;
  setInput('');
  setMessages(old=>[...old,{role:'user',content:question}]);
  setBusy(true);
  try{
   if(!supabase)throw new Error('The website connection is not configured yet.');
   const {data,error}=await supabase.functions.invoke('mezoria-assistant',{body:{message:question,history:messages.slice(-6),context:lessonContext}});
   if(error)throw error;
   setMessages(old=>[...old,{role:'assistant',content:data?.reply||data?.error||'Please try again in a moment.'}]);
  }catch(e:any){
   setMessages(old=>[...old,{role:'assistant',content:e?.message||'The assistant is temporarily unavailable. Please try again shortly.'}]);
  }finally{setBusy(false)}
 }
 return <div className="mz-assistant">
  <button className="mz-assistant-launch" aria-label="Open MÉZORIA assistant" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'×':'✦'}</button>
  {open&&<section className="mz-assistant-panel" aria-label="MÉZORIA AI tutor and guide">
   <header><span>MÉZORIA AI TUTOR & GUIDE</span><button type="button" aria-label="Close assistant" onClick={()=>setOpen(false)}>×</button></header>
   {lessonContext&&<div className="mz-assistant-context" role="status">Using the expanded lesson notes as context.</div>}
   <div className="mz-assistant-messages" aria-live="polite">{messages.map((m,i)=><p className={m.role} key={i}>{m.content}</p>)}{busy&&<p>Thinking…</p>}</div>
   <div className="mz-assistant-suggestions">{['Explain this lesson simply','Give me a practical example','Quiz me on this topic','Help me find a course'].map(s=><button type="button" key={s} disabled={busy} onClick={()=>send(s)}>{s}</button>)}</div>
   <form onSubmit={e=>{e.preventDefault();void send()}}><input value={input} onChange={e=>setInput(e.target.value)} maxLength={2000} aria-label="Ask MÉZORIA" placeholder="Ask MÉZORIA anything…"/><button type="submit" disabled={busy||!input.trim()}>Send</button></form>
  </section>}
 </div>
}

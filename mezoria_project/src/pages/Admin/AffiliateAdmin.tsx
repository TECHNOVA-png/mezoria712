import { useEffect,useMemo,useState, type FormEvent } from 'react';
import { RecoveryBalance } from './AffiliateRecoveryBalance';
import { supabase } from '../../config/supabase';
type Partner={id:string;display_name:string|null;email:string|null;phone:string|null;status:string;referral_code:string|null;public_id:string|null;follower_count:number;primary_platform?:string|null;follower_proof_url:string|null;follower_verified:boolean;commission_rate:number|null;created_at:string;application_note:string|null;instagram_url?:string|null;tiktok_url?:string|null;youtube_url?:string|null;pinterest_url?:string|null;facebook_url?:string|null;website_url?:string|null;blog_url?:string|null};
type Metrics={clicks:number;conversions:number;currencyTotals:Record<string,{total:number;pending:number;held:number;available:number;reserved:number;reversalRequired:number}>;sourceTotals:Record<string,number>;campaignTotals:Record<string,number>;};
export function AffiliateAdmin(){
 const [rows,setRows]=useState<Partner[]>([]);
const [metrics,setMetrics]=useState<Record<string,Metrics>>({});const [metricsErrors,setMetricsErrors]=useState<Record<string,boolean>>({});const [ordersByPartner,setOrdersByPartner]=useState<Record<string,any[]>>({});const [rates,setRates]=useState<Record<string,string>>({});const [campaigns,setCampaigns]=useState<any[]>([]);const [commissionRows,setCommissionRows]=useState<Record<string,any[]>>({});const [payoutRows,setPayoutRows]=useState<any[]>([]);const [payoutReservations,setPayoutReservations]=useState<any[]>([]);const [message,setMessage]=useState('');const [busy,setBusy]=useState('');const [partnersLoading,setPartnersLoading]=useState(true);const [partnersError,setPartnersError]=useState('');const [hasMorePartners,setHasMorePartners]=useState(false);const [partnerSearch,setPartnerSearch]=useState('');const [partnerStatusFilter,setPartnerStatusFilter]=useState('all');const [campaignFormOpen,setCampaignFormOpen]=useState(false);const [campaignName,setCampaignName]=useState('');const [campaignCode,setCampaignCode]=useState('');const [campaignRate,setCampaignRate]=useState('6');const [campaignTypes,setCampaignTypes]=useState<string[]>(['digital','course','physical','service']);const updateCampaignTypes=(eligible:string[])=>{setCampaignTypes(eligible);setCampaignRate(current=>{const previousDefault=campaignTypes.length===1&&campaignTypes[0]==='service'?'10':'6';if(current!==previousDefault)return current;return String(eligible.length===1&&eligible[0]==="service"?10:6);});};const [campaignDescription,setCampaignDescription]=useState('');const [campaignStart,setCampaignStart]=useState(new Date().toISOString().slice(0,16));const [campaignEnd,setCampaignEnd]=useState('');
 const filteredPartners=useMemo(()=>{const term=partnerSearch.trim().toLowerCase();return rows.filter(p=>{const matchesStatus=partnerStatusFilter==='all'||p.status===partnerStatusFilter;const haystack=[p.display_name,p.email,p.phone,p.referral_code,p.public_id,p.primary_platform].filter(Boolean).join(' ').toLowerCase();return matchesStatus&&(!term||haystack.includes(term));});},[rows,partnerSearch,partnerStatusFilter]);
 async function load(offset=0,append=false){
  if(!supabase){setPartnersError('Database connection is not configured.');setPartnersLoading(false);return;}
  setPartnersLoading(true);setPartnersError('');
  try{
   const {data,error}=await supabase.from('affiliates').select('id,display_name,email,phone,status,referral_code,public_id,follower_count,primary_platform,follower_proof_url,follower_verified,commission_rate,created_at,application_note,instagram_url,tiktok_url,youtube_url,pinterest_url,facebook_url,website_url,blog_url').order('created_at',{ascending:false}).range(offset,offset+49);
   if(error)throw error;
   const {data:campaignRows,error:campaignError}=await supabase.from('affiliate_campaigns').select('id,name,campaign_code,description,commission_rate,eligible_product_types,starts_at,ends_at,status,created_at').order('created_at',{ascending:false});
   if(campaignError)throw campaignError;
   setCampaigns(campaignRows||[]);
   const partners=(data||[]) as Partner[];setHasMorePartners(partners.length===50);setRows(previous=>append?[...previous,...partners]:partners);
   const next:Record<string,Metrics>={};const nextErrors:Record<string,boolean>={};const orderRows:Record<string,any[]>={};const nextRates:Record<string,string>={};const nextCommissionRows:Record<string,any[]>={};
   const partnerIds=partners.map(partner=>partner.id);
   const [clicks,conversions,commissions,reservations,payouts]=partnerIds.length?await Promise.all([
    supabase.from('affiliate_clicks').select('id,affiliate_id,utm_source,utm_campaign').in('affiliate_id',partnerIds),
    supabase.from('affiliate_conversions').select('*').in('affiliate_id',partnerIds).order('created_at',{ascending:false}),
    supabase.from('affiliate_commissions').select('id,affiliate_id,amount,currency,status,created_at,available_at,partner_visible_reason,reviewed_at,reversal_required,reversal_reason,reversal_detected_at').in('affiliate_id',partnerIds),
    supabase.from('affiliate_payout_commissions').select('commission_id,affiliate_id,amount,currency,payout_id').in('affiliate_id',partnerIds),
    supabase.from('affiliate_payouts').select('id,affiliate_id,status').in('affiliate_id',partnerIds)
   ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null},{data:[],error:null},{data:[],error:null}];
   const metricsQueryFailed=!!(clicks.error||conversions.error||commissions.error||reservations.error||payouts.error);
   const results=partners.map(p=>{
    const partnerClicks=(clicks.data||[]).filter((row:any)=>row.affiliate_id===p.id);
    const partnerConversions=(conversions.data||[]).filter((row:any)=>row.affiliate_id===p.id);
    const partnerCommissions=(commissions.data||[]).filter((row:any)=>row.affiliate_id===p.id);
    const partnerReservations=(reservations.data||[]).filter((row:any)=>row.affiliate_id===p.id);
    const partnerPayouts=(payouts.data||[]).filter((row:any)=>row.affiliate_id===p.id);
    const activePayoutIds=new Set(partnerPayouts.filter((row:any)=>['requested','approved','paid'].includes(row.status)).map((row:any)=>row.id));
    const reservedByCommission=partnerReservations.filter((row:any)=>activePayoutIds.has(row.payout_id)).reduce((acc:Record<string,number>,row:any)=>{acc[row.commission_id]=(acc[row.commission_id]||0)+Number(row.amount||0);return acc;},{});
    const currencyTotals=partnerCommissions.reduce((acc:any,c:any)=>{const currency=String(c.currency||'USD');const bucket=acc[currency]||(acc[currency]={total:0,pending:0,held:0,available:0,reserved:0,reversalRequired:0});const amount=Number(c.amount||0);const reserved=Math.min(amount,Math.max(0,reservedByCommission[c.id]||0));bucket.total+=c.status==='reversed'?-amount:amount;bucket.reserved+=reserved;if(c.reversal_required)bucket.reversalRequired+=amount;if(c.status==='pending')bucket.pending+=amount;if(c.status==='approved'&&!c.reversal_required){if(c.available_at&&new Date(c.available_at).getTime()<=Date.now())bucket.available+=Math.max(0,amount-reserved);else bucket.held+=amount;}return acc;},{});
    const sourceTotals=partnerClicks.reduce((acc:any,row:any)=>{const key=String(row.utm_source||'Unspecified');acc[key]=(acc[key]||0)+1;return acc;},{});
    const campaignTotals=partnerClicks.reduce((acc:any,row:any)=>{const key=String(row.utm_campaign||'Unspecified');acc[key]=(acc[key]||0)+1;return acc;},{});
    return {id:p.id,hasError:metricsQueryFailed,metrics:metricsQueryFailed?null:{clicks:partnerClicks.length,conversions:partnerConversions.length,currencyTotals,sourceTotals,campaignTotals},orders:metricsQueryFailed?[]:partnerConversions,rate:String(p.commission_rate??''),commissions:metricsQueryFailed?[]:partnerCommissions};
   });
   for(const result of results){if(result.hasError)nextErrors[result.id]=true;else if(result.metrics)next[result.id]=result.metrics;orderRows[result.id]=result.orders;nextRates[result.id]=result.rate;nextCommissionRows[result.id]=result.commissions;}
   setMetrics(previous=>append?{...previous,...next}:next);setMetricsErrors(previous=>append?{...previous,...nextErrors}:nextErrors);setOrdersByPartner(previous=>append?{...previous,...orderRows}:orderRows);setRates(previous=>append?{...previous,...nextRates}:nextRates);setCommissionRows(previous=>append?{...previous,...nextCommissionRows}:nextCommissionRows);
   if(Object.keys(nextErrors).length)setMessage('Some partner analytics could not be loaded. Affected partner metrics and records are hidden; check table permissions and refresh.');
  }catch(cause){
   setPartnersError(cause instanceof Error?'Affiliate applications could not be loaded. '+cause.message:'Affiliate applications could not be loaded. Please retry.');
  }finally{setPartnersLoading(false);}
 }
 useEffect(()=>{void load();void loadPayouts()},[]);
 async function loadPayouts(){
  if(!supabase)return;
  try{
   const [payoutResult,reservationResult]=await Promise.all([
    supabase.from('affiliate_payouts').select('id,affiliate_id,amount,currency,status,payout_method,payout_details,payout_reference,admin_note,created_at,paid_at').order('created_at',{ascending:false}).limit(100),
    supabase.from('affiliate_payout_commissions').select('payout_id,commission_id,amount,currency').order('created_at',{ascending:false}).limit(2000)
   ]);
   if(payoutResult.error)throw payoutResult.error;
   if(reservationResult.error)throw reservationResult.error;
   setPayoutRows(payoutResult.data||[]);
   setPayoutReservations(reservationResult.data||[]);
  }catch(cause){setMessage(cause instanceof Error?'Payout requests could not be loaded: '+cause.message:'Payout requests could not be loaded.');}
 }
 async function reviewPayout(id:string,action:'approve'|'mark_paid'|'reject'){
  if(!supabase||busy)return;
  let reference='';
  if(action==='mark_paid'){reference=window.prompt('Enter payout transaction/reference ID:')?.trim()||'';if(reference.length<4){setMessage('Enter a payout transaction reference with at least 4 characters.');return;}}
  const note=window.prompt('Optional admin note:')||'';
  setBusy(id);setMessage('');
  try{
   const {data,error}=await supabase.functions.invoke('admin-review-payout',{body:{payout_id:id,action,payout_reference:reference,admin_note:note.trim().slice(0,1000)}});
   if(error||data?.error)throw new Error(error?.message||data?.error||'Payout review failed.');
   setMessage('Payout '+(action==='mark_paid'?'marked paid':action+'d')+'.');
   await Promise.all([loadPayouts(),load()]);
  }catch(cause){setMessage(cause instanceof Error?cause.message:'Payout review failed. Please retry.');}
  finally{setBusy('');}
 }
 async function decide(id:string,status:'approved'|'rejected'|'verify_followers'){
  if(!supabase||busy)return;
  setBusy(id);setMessage('');
  try{
   const {data,error}=await supabase.functions.invoke('admin-review-affiliate',{body:{affiliate_id:id,decision:status==='approved'?'approve':status==='rejected'?'reject':'verify_followers'}});
   if(error||data?.error)throw new Error(error?.message||data?.error||'Affiliate review failed.');
   setMessage(status==='verify_followers'?'Follower evidence verified.':'Affiliate application '+status+'.');
   await load();
  }catch(cause){setMessage(cause instanceof Error?cause.message:'Affiliate review failed. Please retry.');}
  finally{setBusy('');}
 }
 async function reviewCommission(id:string,action:'approve'|'reverse'){
  if(!supabase||busy)return;
  const reason=action==='reverse'?(window.prompt('Enter the reason the partner will see (10–500 characters):')||'').trim():'';
  if(action==='reverse'&&(reason.length<10||reason.length>500)){setMessage('A clear partner-visible reversal reason of 10–500 characters is required.');return;}
  setBusy(id);setMessage('');
  try{
   const {data,error}=await supabase.functions.invoke('admin-review-commission',{body:{commission_id:id,action,reason}});
   if(error||data?.error)throw new Error(error?.message||data?.error||'Commission review failed.');
   setMessage('Commission '+action+'d.');
   await load();
  }catch(cause){setMessage(cause instanceof Error?cause.message:'Commission review failed. Please retry.');}
  finally{setBusy('');}
 }
 async function createCampaign(e?:FormEvent<HTMLFormElement>){
  e?.preventDefault();
  if(!supabase||busy)return;
  const name=campaignName.trim(),code=campaignCode.trim().toUpperCase(),rate=Number(campaignRate);
  if(name.length<3||name.length>100){setMessage('Campaign name must be 3–100 characters.');return;}
  if(!/^[A-Z0-9_-]{3,32}$/.test(code)){setMessage('Campaign code must be 3–32 letters, numbers, underscores or hyphens.');return;}
  if(!Number.isFinite(rate)||rate<=0||rate>100){setMessage('Commission rate must be above 0% and no more than 100%.');return;}
  if(!campaignTypes.length||campaignTypes.some(x=>!['digital','course','physical','service'].includes(x))){setMessage('Select at least one eligible category.');return;}
  const startsAt=new Date(campaignStart),endsAt=campaignEnd?new Date(campaignEnd):null;
  if(Number.isNaN(startsAt.getTime())||(endsAt&&Number.isNaN(endsAt.getTime()))||(endsAt&&endsAt.getTime()<=startsAt.getTime())){setMessage('Check the campaign start and end dates. End must be after start.');return;}
  if(campaignDescription.trim().length>500){setMessage('Description must be 500 characters or fewer.');return;}
  setBusy('campaign');setMessage('');
  try{
   const {error}=await supabase.from('affiliate_campaigns').insert({name,campaign_code:code,description:campaignDescription.trim()||null,commission_rate:rate,eligible_product_types:campaignTypes,starts_at:startsAt.toISOString(),ends_at:endsAt?.toISOString()||null,created_by:(await supabase.auth.getUser()).data.user?.id||null});
   if(error)throw error;
   setMessage('Campaign created. Referral links can now include ?ref=PARTNER_CODE&campaign='+code+'.');
   setCampaignFormOpen(false);setCampaignName('');setCampaignCode('');setCampaignRate('6');setCampaignTypes(['digital','course','physical','service']);setCampaignDescription('');setCampaignStart(new Date().toISOString().slice(0,16));setCampaignEnd('');
   await load();
  }catch(cause){setMessage(cause instanceof Error?cause.message:'Campaign could not be created.');}
  finally{setBusy('');}
 }
 async function setCampaignStatus(id:string,status:'active'|'paused'|'archived'){
  if(!supabase||busy)return;
  setBusy(id);setMessage('');
  try{const {error}=await supabase.from('affiliate_campaigns').update({status,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;await load();setMessage('Campaign status updated.');}
  catch(cause){setMessage(cause instanceof Error?cause.message:'Campaign status could not be updated.');}
  finally{setBusy('');}
 }
 async function saveRate(id:string){
  const value=Number(rates[id]);
  if(!supabase||busy)return;
  if(rates[id]?.trim()===''||!Number.isFinite(value)||value<0||value>100){setMessage('Enter a commission rate between 0 and 100%.');return;}
  setBusy(id);setMessage('');
  try{
   const {error}=await supabase.from('affiliates').update({commission_rate:value}).eq('id',id);
   if(error)throw error;
   setMessage('Commission rate updated. This applies to future eligible commissions.');
   await load();
  }catch(cause){setMessage(cause instanceof Error?cause.message:'Commission rate could not be saved. Please retry.');}
  finally{setBusy('');}
 }
 return <section className="admin-module admin-affiliate-workspace"><h2>Affiliate partners & performance</h2><p>Review applications, referral traffic, conversions and commission balances.</p>{partnersLoading&&<p role="status">Loading affiliate applications…</p>}{partnersError&&<p role="alert">{partnersError} <button className="small-button" onClick={()=>void load()}>Retry</button></p>}<p className="notice">Commission rates are manually assigned per partner and apply to future eligible conversions only. Campaign rates are captured at checkout/payment verification and never recalculate existing commissions.</p>{message&&<p role="status">{message}</p>}
 <h2>Affiliate campaigns</h2><p>Create time-bounded campaigns with category-specific commission rates. Share a partner link as <code>?ref=PARTNER_CODE&amp;campaign=CAMPAIGN_CODE</code>.</p><button type="button" className="small-button" disabled={busy==='campaign'} onClick={()=>setCampaignFormOpen(value=>!value)}>{campaignFormOpen?'Close form':'＋ Create campaign'}</button>
 {campaignFormOpen&&<form className="affiliate-campaign-form" onSubmit={e=>void createCampaign(e)}><div className="affiliate-campaign-form-head"><div><span className="eyebrow">NEW PROMOTION</span><h3>Set up a campaign</h3><p>Choose what can earn commission, the rate and the active dates.</p></div></div><div className="affiliate-campaign-fields"><label>Campaign name<input required minLength={3} maxLength={100} value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="e.g. Winter Hoodie Drop"/></label><label>Campaign code<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]+" value={campaignCode} onChange={e=>setCampaignCode(e.target.value.toUpperCase())} placeholder="WINTER26"/></label><label>Commission rate (%)<input required type="number" min="0.1" max="100" step="0.1" value={campaignRate} onChange={e=>setCampaignRate(e.target.value)}/></label><label>Campaign start date/time<input required type="datetime-local" value={campaignStart} onChange={e=>setCampaignStart(e.target.value)}/></label><label>Campaign end date/time (optional)<input type="datetime-local" value={campaignEnd} onChange={e=>setCampaignEnd(e.target.value)}/></label><label className="affiliate-campaign-description">Description (optional)<textarea rows={3} maxLength={500} value={campaignDescription} onChange={e=>setCampaignDescription(e.target.value)} placeholder="What is this promotion for?"/></label></div><fieldset className="affiliate-campaign-types"><legend>Eligible categories</legend>{[['digital','Digital products'],['course','Courses'],['physical','Hoodies / physical'],['service','Services']].map(([value,label])=><label key={value}><input type="checkbox" checked={campaignTypes.includes(value)} onChange={e=>updateCampaignTypes(e.target.checked?[...campaignTypes,value]:campaignTypes.filter(x=>x!==value))}/>{label}</label>)}</fieldset><p className="affiliate-campaign-help">Example partner link: <code>?ref=PARTNER_CODE&amp;campaign=CAMPAIGN_CODE</code>. A separate service-only campaign defaults to 10%; campaigns with any other category default to 6%. Campaigns track attribution; they do not charge you an advertising fee.</p><div className="admin-actions"><button className="pill-button" disabled={busy==='campaign'}>{busy==='campaign'?'Creating…':'Create campaign'}</button><button type="button" className="small-button" onClick={()=>setCampaignFormOpen(false)}>Cancel</button></div></form>}
 {campaigns.length?campaigns.map(c=><article className="affiliate-campaign-card" key={c.id}><div className="affiliate-campaign-card-main"><div><strong>{c.name}</strong><small className="affiliate-campaign-code">{c.campaign_code}</small></div><span className={'affiliate-campaign-status '+c.status}>{c.status}</span></div><p>{c.commission_rate}% commission · {(c.eligible_product_types||[]).map((x:string)=>({digital:'Digital products',course:'Courses',physical:'Hoodies',service:'Services'}[x]||x)).join(' · ')}</p>{c.description&&<p>{c.description}</p>}<small>{new Date(c.starts_at).toLocaleDateString()} – {c.ends_at?new Date(c.ends_at).toLocaleDateString():'No end date'}</small><div className="admin-actions">{c.status!=='active'&&<button type="button" className="small-button" disabled={busy===c.id} onClick={()=>void setCampaignStatus(c.id,'active')}>Activate</button>}{c.status==='active'&&<button type="button" className="small-button" disabled={busy===c.id} onClick={()=>void setCampaignStatus(c.id,'paused')}>Pause</button>}{c.status!=='archived'&&<button type="button" className="small-button" disabled={busy===c.id} onClick={()=>void setCampaignStatus(c.id,'archived')}>Archive</button>}</div></article>):<p>No campaigns created yet.</p>}
 <div className="admin-actions" aria-label="Filter affiliate partners"><label>Search loaded partners <input aria-label="Search affiliate partners" value={partnerSearch} onChange={e=>setPartnerSearch(e.target.value)} placeholder="Name, email, referral code…"/></label><label>Status <select aria-label="Filter affiliate status" value={partnerStatusFilter} onChange={e=>setPartnerStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label><span>{filteredPartners.length} of {rows.length} loaded</span></div>
 {!partnersLoading&&!partnersError&&rows.length?filteredPartners.map(p=>{const m=metrics[p.id];return <article className="order-card" key={p.id}><div><strong>{p.display_name||'New applicant'} · {p.status}</strong><p>{p.email||'No email'} · {p.phone||'No phone'}</p><small>Promotion identity: {Number(p.follower_count)>=1000?'Own verified social account':p.public_id||'Assigned on approval'} · Referral code: {p.referral_code||'Not assigned'} · Applied: {new Date(p.created_at).toLocaleDateString()}</small><p><b>Audience check:</b> {p.follower_count||0} followers on {p.primary_platform||'primary account'} · {p.follower_verified?'Verified':'Not verified'} {p.follower_proof_url&&<>· <a href={p.follower_proof_url} target="_blank" rel="noreferrer">Open proof ↗</a></>}</p><p><b>Social profiles:</b> {p.instagram_url&&<a href={p.instagram_url} target="_blank" rel="noreferrer">Instagram ↗ </a>}{p.tiktok_url&&<a href={p.tiktok_url} target="_blank" rel="noreferrer">TikTok ↗ </a>}{p.youtube_url&&<a href={p.youtube_url} target="_blank" rel="noreferrer">YouTube ↗ </a>}{p.pinterest_url&&<a href={p.pinterest_url} target="_blank" rel="noreferrer">Pinterest ↗ </a>}{p.facebook_url&&<a href={p.facebook_url} target="_blank" rel="noreferrer">Facebook ↗ </a>}{p.website_url&&<a href={p.website_url} target="_blank" rel="noreferrer">Website ↗ </a>}{p.blog_url&&<a href={p.blog_url} target="_blank" rel="noreferrer">Blog ↗</a>}{!p.instagram_url&&!p.tiktok_url&&!p.youtube_url&&!p.pinterest_url&&!p.facebook_url&&!p.website_url&&!p.blog_url?'No profile links supplied.':''}</p><div className="admin-actions"><label>Configured commission rate <input aria-label={`Custom commission rate for ${p.display_name||p.email||p.id}`} type="number" min="0" max="100" step="0.5" value={rates[p.id]??String(p.commission_rate??'')} onChange={e=>setRates(old=>({...old,[p.id]:e.target.value}))}/>%</label><button className="small-button" disabled={busy===p.id} onClick={()=>saveRate(p.id)}>Save rate</button></div>{p.application_note&&<p>{p.application_note}</p>}
 <p><b>Configured commission:</b> {p.commission_rate==null?'Not set':`${p.commission_rate}%`} · <b>Traffic:</b> {m?m.clicks:metricsErrors[p.id]?'Unavailable':'—'} clicks · <b>Conversions:</b> {m?m.conversions:metricsErrors[p.id]?'Unavailable':'—'}</p><p><b>Click sources:</b> {m?Object.entries(m.sourceTotals).map(([source,count])=><span key={source} style={{display:'block'}}>{source}: {count}</span>):metricsErrors[p.id]?'Unavailable':'Loading…'} · <b>Campaigns:</b> {m?Object.entries(m.campaignTotals).map(([campaign,count])=><span key={campaign} style={{display:'block'}}>{campaign}: {count}</span>):metricsErrors[p.id]?'Unavailable':'Loading…'}</p><p><b>Commission balances:</b> {m?Object.entries(m.currencyTotals).length?Object.entries(m.currencyTotals).map(([currency,b])=><span key={currency} style={{display:'block'}}>{currency} · Total {(b as any).total.toFixed(2)} · Pending {(b as any).pending.toFixed(2)} · 14-day hold {(b as any).held.toFixed(2)} · Available {(b as any).available.toFixed(2)} · Reserved {(b as any).reserved.toFixed(2)} · Reversal review {(b as any).reversalRequired.toFixed(2)}</span>):'No commissions recorded yet.':metricsErrors[p.id]?'Unavailable':'Loading…'}</p><details><summary>Commission records ({commissionRows[p.id]?.length||0})</summary>{(commissionRows[p.id]||[]).map((c:any)=><p key={c.id}>{c.amount} {c.currency} · {c.status}{c.available_at&&new Date(c.available_at).getTime()>Date.now()?' · On 14-day hold until '+new Date(c.available_at).toLocaleDateString():''} {c.reviewed_at?'· Reviewed '+new Date(c.reviewed_at).toLocaleDateString():''}{c.reversal_required?' · REVERSAL REVIEW REQUIRED: '+(c.reversal_reason||'Check payout reconciliation'):''}{c.partner_visible_reason?' · Reason: '+c.partner_visible_reason:''} {c.status==='pending'&&<button className="small-button" disabled={busy===c.id} onClick={()=>reviewCommission(c.id,'approve')}>Approve commission</button>}{['pending','approved'].includes(c.status)&&<button className="small-button" disabled={busy===c.id} onClick={()=>reviewCommission(c.id,'reverse')}>Reverse commission</button>}</p>)}</details><details><summary>View referred orders ({ordersByPartner[p.id]?.length||0})</summary>{(ordersByPartner[p.id]||[]).length?(ordersByPartner[p.id]||[]).map((c:any,i:number)=><p key={c.id||i}>{c.order_id||c.order?.id?'Order: '+(c.order_id||c.order?.id):c.service_enquiry_id?'Service enquiry: '+c.service_enquiry_id:'Recorded conversion'} · {c.status||'Recorded'} · {c.created_at?new Date(c.created_at).toLocaleString():'Date unavailable'}</p>):<p>No conversion records are currently available.</p>}</details>
 {p.status==='approved'&&p.referral_code&&<p>Referral link: <code>{window.location.origin}/?ref={p.referral_code}</code></p>}
 </div><div className="admin-actions"><button className="small-button" disabled={busy===p.id||p.follower_verified||Number(p.follower_count)<500} onClick={()=>decide(p.id,'verify_followers')}>Verify 500+ audience</button><button className="small-button" disabled={busy===p.id||p.status==='approved'||!p.follower_verified} onClick={()=>decide(p.id,'approved')}>{busy===p.id?'Saving…':'Approve'}</button><button className="small-button" disabled={busy===p.id||p.status==='rejected'} onClick={()=>decide(p.id,'rejected')}>Reject</button></div></article>}): <>{!partnersLoading&&!partnersError&&<p>{rows.length?'No loaded partners match these filters.':'No affiliate applications yet.'}</p>}</>}{hasMorePartners&&<button className="small-button" disabled={partnersLoading} onClick={()=>void load(rows.length,true)}>{partnersLoading?'Loading…':'Load next 50 partners'}</button>}<h2>Paid commission recovery ledger</h2><p>Refunded orders with already-paid affiliate commissions create recoverable balances. This ledger does not claw back an affiliate's bank transfer automatically.</p>{rows.map(p=><details key={'recovery-'+p.id}><summary>{p.display_name||p.email||p.id} · {p.public_id||p.referral_code||'Partner'}</summary><RecoveryBalance affiliateId={p.id}/></details>)}<h2>Affiliate payout requests</h2>{payoutRows.length?payoutRows.map(p=><article className="order-card" key={p.id}><strong>{p.amount} {p.currency} · {p.status}</strong><p>Method: {p.payout_method||'—'} · Requested: {new Date(p.created_at).toLocaleDateString()}</p><p>Details: {p.payout_details||'—'}</p>{(()=>{const reserved=payoutReservations.filter((row:any)=>row.payout_id===p.id);return <details><summary>Reserved commissions ({reserved.length})</summary>{reserved.length?reserved.map((row:any)=><p key={row.commission_id}>{row.amount} {row.currency} · Commission {row.commission_id.slice(0,8).toUpperCase()}</p>):<p>No exact commission reservations are recorded. Reconcile before settlement.</p>}</details>;})()}{p.payout_reference&&<p>Reference: {p.payout_reference}</p>}<div className="admin-actions">{p.status==='requested'&&<><button className="small-button" disabled={busy===p.id} onClick={()=>reviewPayout(p.id,'approve')}>Approve payout</button><button className="small-button" disabled={busy===p.id} onClick={()=>reviewPayout(p.id,'reject')}>Reject</button></>}{p.status==='approved'&&<><button className="small-button" disabled={busy===p.id} onClick={()=>reviewPayout(p.id,'mark_paid')}>Mark paid</button><button className="small-button" disabled={busy===p.id} onClick={()=>reviewPayout(p.id,'reject')}>Reject</button></>}</div></article>):<p>No payout requests yet.</p>}</section>;
}

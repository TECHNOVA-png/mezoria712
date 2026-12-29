import { useEffect,useState,type FormEvent } from 'react';
import { supabase } from '../../config/supabase';

type Review={id:string;customer_name:string;quote:string;rating:number;product_label:string|null;image_url:string|null;is_published:boolean;sort_order:number};
type Setting={key:string;value:unknown;updated_at:string};
type HomepageSettings=Record<string,unknown>&{announcement?:string;announcement_enabled?:boolean;announcement_audience?:string;announcement_starts_at?:string|null;announcement_ends_at?:string|null};
const toLocalInput=(value:string)=>{const date=new Date(value);if(Number.isNaN(date.getTime()))return '';return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)};
export function AdminContentSettings(){
 const [reviews,setReviews]=useState<Review[]>([]);const [settings,setSettings]=useState<Setting[]>([]);const [reviewId,setReviewId]=useState('');const [name,setName]=useState('');const [quote,setQuote]=useState('');const [rating,setRating]=useState('5');const [label,setLabel]=useState('');const [image,setImage]=useState('');const [published,setPublished]=useState(false);const [key,setKey]=useState('');const [value,setValue]=useState('{}');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);const [founderName,setFounderName]=useState('MÉZORIA Founder');const [signatureUrl,setSignatureUrl]=useState('');
 const [announcement,setAnnouncement]=useState('A WORLD OF IDEAS, MADE TANGIBLE — WELCOME TO MÉZORIA');const [announcementEnabled,setAnnouncementEnabled]=useState(true);const [announcementAudience,setAnnouncementAudience]=useState('all');const [announcementStarts,setAnnouncementStarts]=useState('');const [announcementEnds,setAnnouncementEnds]=useState('');const [freeDeliveryLimit,setFreeDeliveryLimit]=useState('500');const [deliveryFee,setDeliveryFee]=useState('');
 async function load(){
  if(!supabase)return;
  const [r,s,home,certificate]=await Promise.all([
   supabase.from('testimonials').select('*').order('sort_order').order('created_at',{ascending:false}),
   supabase.from('site_settings').select('key,value,updated_at').order('key'),
   supabase.from('site_settings').select('value').eq('key','homepage_settings').maybeSingle(),
   supabase.from('site_settings').select('value').eq('key','certificate_branding').maybeSingle()
  ]);
  if(r.error||s.error||home.error||certificate.error){setMessage('Content settings could not be loaded. Please refresh and try again.');return;}
  setReviews((r.data||[]) as Review[]);setSettings((s.data||[]) as Setting[]);const shipping=(s.data||[]).find((item:any)=>item.key==='shipping_settings')?.value as {free_delivery_order_limit?:number;delivery_fee_pkr?:number|null}|undefined;if(shipping){if(Number.isInteger(Number(shipping.free_delivery_order_limit))&&Number(shipping.free_delivery_order_limit)>=0)setFreeDeliveryLimit(String(shipping.free_delivery_order_limit));if(shipping.delivery_fee_pkr!==null&&shipping.delivery_fee_pkr!==undefined)setDeliveryFee(String(shipping.delivery_fee_pkr));}
  const homepage=(home.data?.value||{}) as HomepageSettings;
  if(typeof homepage.announcement==='string')setAnnouncement(homepage.announcement);
  if(typeof homepage.announcement_enabled==='boolean')setAnnouncementEnabled(homepage.announcement_enabled);if(typeof homepage.announcement_audience==='string')setAnnouncementAudience(homepage.announcement_audience);if(typeof homepage.announcement_starts_at==='string')setAnnouncementStarts(toLocalInput(homepage.announcement_starts_at));if(typeof homepage.announcement_ends_at==='string')setAnnouncementEnds(toLocalInput(homepage.announcement_ends_at));
  const branding=certificate.data?.value as {founder_name?:string;founder_signature_url?:string}|null;
  if(branding?.founder_name)setFounderName(branding.founder_name);
  if(branding?.founder_signature_url)setSignatureUrl(branding.founder_signature_url);
 }
 useEffect(()=>{void load()},[]);
 function edit(r:Review){setReviewId(r.id);setName(r.customer_name);setQuote(r.quote);setRating(String(r.rating));setLabel(r.product_label||'');setImage(r.image_url||'');setPublished(r.is_published);}
 async function saveReview(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);const payload={customer_name:name.trim(),quote:quote.trim(),rating:Number(rating),product_label:label.trim()||null,image_url:image.trim()||null,is_published:published};const result=reviewId?await supabase.from('testimonials').update(payload).eq('id',reviewId):await supabase.from('testimonials').insert({...payload,sort_order:reviews.length});setBusy(false);if(result.error)setMessage('The content change could not be saved. Please try again.');else{setMessage('Review saved.');setReviewId('');setName('');setQuote('');setRating('5');setLabel('');setImage('');setPublished(false);await load();}}
 async function removeReview(id:string){if(!supabase||!window.confirm('Delete this review?'))return;const {error}=await supabase.from('testimonials').delete().eq('id',id);if(error)setMessage('The content change could not be saved. Please try again.');else{setMessage('Review deleted.');await load();}}
 async function saveCertificateBranding(){if(!supabase)return;setBusy(true);const {error}=await supabase.from('site_settings').upsert({key:'certificate_branding',value:{founder_name:founderName.trim()||'MÉZORIA Founder',founder_signature_url:signatureUrl.trim()||null},updated_at:new Date().toISOString()},{onConflict:'key'});setBusy(false);setMessage(error?'Certificate branding could not be saved. Please try again.':'Certificate branding saved.');}
 async function saveAnnouncement(e:FormEvent){
  e.preventDefault();if(!supabase)return;
  if(!announcement.trim()||announcement.trim().length>140){setMessage('Announcement must contain 1–140 characters.');return;}if(announcementAudience!=='all'&&announcementAudience!=='signed_in'&&announcementAudience!=='guests'){setMessage('Choose a valid announcement audience.');return;}if(announcementStarts&&announcementEnds&&new Date(announcementEnds)<=new Date(announcementStarts)){setMessage('End time must be later than start time.');return;}
  setBusy(true);setMessage('');
  const {data:current,error:readError}=await supabase.from('site_settings').select('value').eq('key','homepage_settings').maybeSingle();
  if(readError){setBusy(false);setMessage('Homepage settings could not be loaded. Please refresh and try again.');return;}
  const currentValue=(current?.value&&typeof current.value==='object'&&!Array.isArray(current.value)?current.value:{}) as HomepageSettings;
  const {error}=await supabase.from('site_settings').upsert({key:'homepage_settings',value:{...currentValue,announcement:announcement.trim(),announcement_enabled:announcementEnabled,announcement_audience:announcementAudience,announcement_starts_at:announcementStarts?new Date(announcementStarts).toISOString():null,announcement_ends_at:announcementEnds?new Date(announcementEnds).toISOString():null},updated_at:new Date().toISOString()},{onConflict:'key'});
  setBusy(false);if(error)setMessage('The content change could not be saved. Please try again.');else{setMessage(announcementEnabled?'Announcement published to all website visitors.':'Announcement hidden from website visitors.');await load();}
 }
 async function saveShippingSettings(){
  if(!supabase)return;
  const limit=Number(freeDeliveryLimit);const fee=deliveryFee.trim()===''?null:Number(deliveryFee);
  if(!Number.isInteger(limit)||limit<0){setMessage('Free-delivery order limit must be a whole number of 0 or more.');return;}
  if(fee!==null&&(!Number.isFinite(fee)||fee<0||fee>100000)){setMessage('Delivery fee must be a valid PKR amount between 0 and 100,000.');return;}
  setBusy(true);setMessage('');
  const {error}=await supabase.from('site_settings').upsert({key:'shipping_settings',value:{free_delivery_order_limit:limit,delivery_fee_pkr:fee},updated_at:new Date().toISOString()},{onConflict:'key'});
  setBusy(false);setMessage(error?'Hoodie delivery policy could not be saved. Please try again.':'Hoodie delivery policy saved.');if(!error)await load();
 }
 async function saveSetting(e:FormEvent){e.preventDefault();if(!supabase)return;let parsed:unknown;try{parsed=JSON.parse(value)}catch{setMessage('Setting value must be valid JSON.');return;}setBusy(true);const {error}=await supabase.from('site_settings').upsert({key:key.trim(),value:parsed,updated_at:new Date().toISOString()},{onConflict:'key'});setBusy(false);if(error)setMessage('The content change could not be saved. Please try again.');else{setMessage('Site setting saved.');setKey('');setValue('{}');await load();}}
 return <section className="admin-module">
  <h2>Content, announcements & site settings</h2><p>Manage the public announcement bar, moderate genuine testimonials and maintain structured site configuration.</p>
  <form className="form-panel" onSubmit={saveAnnouncement}>
   <h3>Website announcement</h3><p>Shown in the top announcement bar to all website visitors. Changes are saved in the existing public-readable homepage settings.</p>
   <label>Announcement text<input required maxLength={140} value={announcement} onChange={e=>setAnnouncement(e.target.value)} placeholder="Share a launch, update or important notice"/></label>
   <small>{announcement.length}/140 characters · Audience: {announcementAudience==='all'?'all visitors':announcementAudience==='signed_in'?'signed-in members':'guests'} · Optional schedule</small>
   <label>Audience<select value={announcementAudience} onChange={e=>setAnnouncementAudience(e.target.value)}><option value="all">Everyone</option><option value="signed_in">Signed-in members</option><option value="guests">Guests only</option></select></label>\n   <div className="form-grid"><label>Start showing at (optional)<input type="datetime-local" value={announcementStarts} onChange={e=>setAnnouncementStarts(e.target.value)}/></label><label>Stop showing at (optional)<input type="datetime-local" value={announcementEnds} onChange={e=>setAnnouncementEnds(e.target.value)}/></label></div>\n   <label><input type="checkbox" checked={announcementEnabled} onChange={e=>setAnnouncementEnabled(e.target.checked)}/> Enable announcement</label>
   <button className="pill-button" disabled={busy||!announcement.trim()}>{busy?'Saving…':'Save announcement'}</button>
  </form>
  <form className="form-panel" onSubmit={e=>{e.preventDefault();void saveShippingSettings();}}>
   <h3>Hoodie delivery policy</h3>
   <p>First 500 physical hoodie orders receive free standard delivery by default. After that, checkout uses the PKR fee set here. The server applies the promotion atomically when the order is created.</p>
   <label>Free-delivery order limit<input type="number" min="0" step="1" required value={freeDeliveryLimit} onChange={e=>setFreeDeliveryLimit(e.target.value)}/></label>
   <label>Standard delivery fee after promotion (PKR)<input type="number" min="0" max="100000" step="0.01" value={deliveryFee} onChange={e=>setDeliveryFee(e.target.value)} placeholder="Enter the delivery fee"/></label>
   {!deliveryFee.trim()&&<small>Fee not configured: checkout will safely pause physical orders after the free-delivery limit instead of guessing a price.</small>}
   <button className="pill-button" disabled={busy}>{busy?'Saving…':'Save delivery policy'}</button>
  </form>
  <form className="form-panel" onSubmit={saveReview}><h3>{reviewId?'Edit review':'Add customer review'}</h3><label>Customer name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Review<textarea required rows={4} maxLength={2000} value={quote} onChange={e=>setQuote(e.target.value)}/></label><label>Rating<select value={rating} onChange={e=>setRating(e.target.value)}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label><label>Product / course label<input value={label} onChange={e=>setLabel(e.target.value)}/></label><label>Customer image URL<input type="url" value={image} onChange={e=>setImage(e.target.value)}/></label><label><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> Publish this review</label><div className="admin-actions"><button className="pill-button" disabled={busy||!name.trim()||!quote.trim()}>{busy?'Saving…':reviewId?'Update review':'Add review'}</button><button type="button" className="small-button" onClick={()=>{setReviewId('');setName('');setQuote('');setRating('5');setLabel('');setImage('');setPublished(false)}}>Clear</button></div></form>
  <h3>Review moderation</h3>{reviews.length?reviews.map(r=><article className="order-card" key={r.id}><div><strong>{r.customer_name} · {r.rating}/5</strong><p>{r.quote}</p><small>{r.product_label||'General'} · {r.is_published?'Published':'Hidden'}</small></div><div className="admin-actions"><button className="small-button" onClick={()=>edit(r)}>Edit</button><button className="small-button" onClick={()=>void removeReview(r.id)}>Delete</button></div></article>):<p>No customer reviews have been added.</p>}
  <h3>Certificate branding</h3><p>Set the founder name and signature image URL. The issued certificate page reads this branding automatically.</p><div className="form-panel"><label>Founder name<input value={founderName} onChange={e=>setFounderName(e.target.value)}/></label><label>Founder signature image URL<input type="url" value={signatureUrl} onChange={e=>setSignatureUrl(e.target.value)} placeholder="https://… or public site-media URL"/></label><button type="button" className="pill-button" disabled={busy} onClick={()=>void saveCertificateBranding()}>{busy?'Saving…':'Save certificate branding'}</button></div>
  <h3>Site configuration</h3><p>Settings are stored as JSON values. Keep secret keys out of this table and the browser.</p><form className="form-panel" onSubmit={saveSetting}><label>Setting key<input required value={key} onChange={e=>setKey(e.target.value)} placeholder="homepage_notice"/></label><label>JSON value<textarea required rows={4} value={value} onChange={e=>setValue(e.target.value)}/></label><button className="pill-button" disabled={busy||!key.trim()}>{busy?'Saving…':'Save setting'}</button></form>{settings.map(s=><article className="order-card" key={s.key}><div><strong>{s.key}</strong><p><code>{JSON.stringify(s.value)}</code></p><small>Updated {new Date(s.updated_at).toLocaleString()}</small></div><button className="small-button" onClick={()=>{setKey(s.key);setValue(JSON.stringify(s.value,null,2))}}>Edit</button></article>)}{message&&<p role="status">{message}</p>}
 </section>;
}

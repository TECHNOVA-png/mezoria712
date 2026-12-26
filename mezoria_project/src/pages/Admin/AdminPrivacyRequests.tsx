import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Row = {id:string;user_id:string|null;request_type:string;details:string;status:string;admin_note:string|null;identity_verified_at:string|null;fulfilled_at:string|null;created_at:string;updated_at:string};
type EventRow = {id:string;request_id:string;actor_type:string;event_type:string;old_status:string|null;new_status:string|null;created_at:string};
type OutboxRow = {id:string;request_id:string;event_type:string;delivery_status:string;attempt_count:number;created_at:string};
export default function AdminPrivacyRequests(){
 const [rows,setRows]=useState<Row[]>([]);const [events,setEvents]=useState<EventRow[]>([]);const [outbox,setOutbox]=useState<OutboxRow[]>([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');
 async function load(){
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setError('Sign in with an administrator account.');setLoading(false);return;}
  const {data:role}=await supabase.from('user_roles').select('role').eq('user_id',user.id).eq('role','admin').maybeSingle();
  if(!role){setError('Administrator access is required.');setLoading(false);return;}
  const {data,error:queryError}=await supabase.from('privacy_requests').select('*').order('created_at',{ascending:false}).limit(200);
  if(queryError){setError('Privacy requests could not be loaded. Check that both privacy migrations have been applied.');setLoading(false);return;}
  const next=(data||[]) as Row[];setRows(next);
  const {data:outboxData}=await supabase.from('privacy_notification_outbox').select('id,request_id,event_type,delivery_status,attempt_count,created_at').order('created_at',{ascending:false}).limit(100);
  setOutbox((outboxData||[]) as OutboxRow[]);
  if(next.length){const {data:eventData}=await supabase.from('privacy_request_events').select('id,request_id,actor_type,event_type,old_status,new_status,created_at').in('request_id',next.map(row=>row.id)).order('created_at',{ascending:false}).limit(500);setEvents((eventData||[]) as EventRow[]);}
  else setEvents([]);
  setLoading(false);
 }
 useEffect(()=>{
  void load();
  if(!supabase)return;
  const channel=supabase.channel('admin-privacy-request-notifications')
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'privacy_requests'},()=>{setNotice('A new customer privacy request was received.');void load();})
   .subscribe();
  return()=>{void supabase?.removeChannel(channel);};
 },[]);
 async function update(row:Row,status:string,note:string){
  if(!supabase)return;
  if(row.request_type==='deletion'&&status==='fulfilled'&&!row.identity_verified_at){setError('Verify the requester identity before marking a deletion request fulfilled.');return;}
  setBusy(row.id);setNotice('');setError('');
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setError('Your session expired. Sign in again.');setBusy('');return;}
  const {error:saveError}=await supabase.from('privacy_requests').update({status,admin_note:note.trim()||null,updated_at:new Date().toISOString()}).eq('id',row.id);
  if(saveError)setError('Could not update this request. Verify administrator access and retry.');
  else{setNotice('Privacy request updated.');await load();}
  setBusy('');
 }
 async function verifyIdentity(row:Row){
  if(!supabase||!row.user_id)return;
  const method=window.prompt('Enter the non-sensitive verification method used (for example, verified reply from the account email). Never enter passwords, PINs or one-time codes.');
  if(!method||method.trim().length<6||method.trim().length>300){setError('Enter a brief verification method before recording identity verification.');return;}
  const confirmed=window.confirm('Confirm that you independently completed this verification? This does not delete data.');
  if(!confirmed)return;
  setBusy(row.id);setError('');setNotice('');
  const note='Identity verification method: '+method.trim();
  const {error:saveError}=await supabase.from('privacy_requests').update({identity_verified_at:new Date().toISOString(),admin_note:note}).eq('id',row.id);
  if(saveError)setError('Identity verification could not be recorded.');
  else{setNotice('Identity verification recorded. Review retention obligations before fulfilling deletion.');await load();}
  setBusy('');
 }
 return <section className="admin-module privacy-admin">
  <div className="privacy-admin-heading"><div><span className="eyebrow">CUSTOMER DATA RIGHTS</span><h2>Privacy requests</h2><p>Review, verify and track customer access, correction, export and deletion requests.</p></div><button className="small-button" type="button" onClick={()=>void load()} disabled={loading}>Refresh</button></div>
  <p><Link to="/admin">← Back to admin</Link></p>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status" aria-live="polite">{notice}</p>}
  <section className="privacy-outbox-panel"><h3>Notification queue</h3><p>Privacy lifecycle alerts are queued without request details. Email delivery remains disabled until an approved provider is configured.</p>{outbox.length?outbox.slice(0,10).map(item=><div className="privacy-outbox-row" key={item.id}><span>{item.event_type.replace(/_/g,' ')}</span><small>{item.delivery_status} · {item.attempt_count} attempts · {new Date(item.created_at).toLocaleString()}</small></div>):<small>No privacy notifications queued.</small>}</section>
  {loading?<p>Loading requests…</p>:rows.length?rows.map(row=><article className="glass-panel privacy-admin-card" key={row.id}>
   <div className="privacy-admin-card-head"><div><strong>{row.request_type.replace('_',' ')}</strong><small>{new Date(row.created_at).toLocaleString()} · {row.user_id?'User '+row.user_id:'Account removed'}</small></div><span className={'privacy-status status-'+row.status}>{row.status.replace('_',' ')}</span></div>
   <p>{row.details}</p>
   {row.request_type==='deletion'&&<div className="privacy-verification-state"><strong>{row.identity_verified_at?'Identity verified':'Identity not verified'}</strong><small>Verification is an administrative record only. Deletion still requires a separate manual review of legal and financial retention obligations.</small>{!row.identity_verified_at&&<button type="button" className="small-button" disabled={busy===row.id||!row.user_id} onClick={()=>void verifyIdentity(row)}>Record verified identity</button>}</div>}
   <label>Internal handling note<textarea rows={2} maxLength={2000} defaultValue={row.admin_note||''} id={'privacy-note-'+row.id}/></label>
   <div className="privacy-admin-actions">{['received','in_review','fulfilled','declined'].map(status=><button type="button" className="small-button" key={status} disabled={busy===row.id||row.status===status||(row.request_type==='deletion'&&status==='fulfilled'&&!row.identity_verified_at)} onClick={()=>{const el=document.getElementById('privacy-note-'+row.id) as HTMLTextAreaElement|null;void update(row,status,el?.value||'')}}>{status.replace('_',' ')}</button>)}</div>
   <ol className="privacy-event-timeline">{events.filter(event=>event.request_id===row.id).map(event=><li key={event.id}><strong>{event.event_type.replace(/_/g,' ')}</strong><small>{event.actor_type} · {new Date(event.created_at).toLocaleString()}{event.new_status?' · '+event.new_status.replace('_',' '):''}</small></li>)}</ol>
   {busy===row.id&&<small>Saving…</small>}
  </article>):<p>No privacy requests received.</p>}
 </section>;
}

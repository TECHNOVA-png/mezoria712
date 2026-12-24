import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Row = {id:string;user_id:string;request_type:string;details:string;status:string;admin_note:string|null;created_at:string;updated_at:string};
export default function AdminPrivacyRequests(){
 const [rows,setRows]=useState<Row[]>([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');
 async function load(){if(!supabase){setError('Supabase is not configured.');setLoading(false);return;}setLoading(true);setError('');
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError('Sign in with an administrator account.');setLoading(false);return;}
  const {data:role}=await supabase.from('user_roles').select('role').eq('user_id',user.id).eq('role','admin').maybeSingle();
  if(!role){setError('Administrator access is required.');setLoading(false);return;}
  const {data,error:queryError}=await supabase.from('privacy_requests').select('*').order('created_at',{ascending:false}).limit(200);
  if(queryError)setError('Privacy requests could not be loaded. Check the privacy-request migration and RLS policies.');
  else setRows((data||[]) as Row[]);
  setLoading(false);
 }
 useEffect(()=>{void load();},[]);
 async function update(row:Row,status:string,note:string){if(!supabase)return;setBusy(row.id);setNotice('');setError('');
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError('Your session expired. Sign in again.');setBusy('');return;}
  const {error:saveError}=await supabase.from('privacy_requests').update({status,admin_note:note.trim()||null,updated_at:new Date().toISOString()}).eq('id',row.id);
  if(saveError)setError('Could not update this request. Verify administrator access and retry.');
  else{setNotice('Privacy request updated.');await load();}
  setBusy('');
 }
 return <section className="admin-module privacy-admin">
  <div className="privacy-admin-heading"><div><span className="eyebrow">CUSTOMER DATA RIGHTS</span><h2>Privacy requests</h2><p>Review and track customer access, correction, export and deletion requests.</p></div><button className="small-button" type="button" onClick={()=>void load()} disabled={loading}>Refresh</button></div>
  <p><Link to="/admin">← Back to admin</Link></p>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {loading?<p>Loading requests…</p>:rows.length?rows.map(row=><article className="glass-panel privacy-admin-card" key={row.id}>
   <div className="privacy-admin-card-head"><div><strong>{row.request_type.replace('_',' ')}</strong><small>{new Date(row.created_at).toLocaleString()} · User {row.user_id}</small></div><span className={'privacy-status status-'+row.status}>{row.status.replace('_',' ')}</span></div>
   <p>{row.details}</p><label>Internal handling note<textarea rows={2} maxLength={2000} defaultValue={row.admin_note||''} id={'privacy-note-'+row.id}/></label>
   <div className="privacy-admin-actions">{['received','in_review','fulfilled','declined'].map(status=><button type="button" className="small-button" key={status} disabled={busy===row.id||row.status===status} onClick={()=>{const el=document.getElementById('privacy-note-'+row.id) as HTMLTextAreaElement|null;void update(row,status,el?.value||'')}}>{status.replace('_',' ')}</button>)}</div>
   {busy===row.id&&<small>Saving…</small>}
  </article>):<p>No privacy requests received.</p>}
 </section>;
}

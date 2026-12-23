import { useCallback,useEffect,useMemo,useState } from 'react';
import { supabase } from '../../config/supabase';
type Profile={id:string;full_name:string|null;phone:string|null;avatar_url:string|null;created_at:string};
type Role={user_id:string;role:string};
type CountRow={user_id:string};
export function AdminUsersManager(){
 const [profiles,setProfiles]=useState<Profile[]>([]);const [roles,setRoles]=useState<Role[]>([]);const [orders,setOrders]=useState<CountRow[]>([]);const [enrollments,setEnrollments]=useState<CountRow[]>([]);const [query,setQuery]=useState('');const [busy,setBusy]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{if(!supabase){setBusy(false);setError('Supabase is not configured.');return;}setBusy(true);setError('');
 const [p,r,o,e]=await Promise.all([
 supabase.from('profiles').select('id,full_name,phone,avatar_url,created_at').order('created_at',{ascending:false}).limit(1000),
 supabase.from('user_roles').select('user_id,role').limit(2000),
 supabase.from('orders').select('user_id').not('user_id','is',null).limit(5000),
 supabase.from('enrollments').select('user_id').limit(5000)
 ]);
 const failure=[p,r,o,e].find(x=>x.error);if(failure?.error)setError(failure.error.message);
 setProfiles((p.data||[]) as Profile[]);setRoles((r.data||[]) as Role[]);setOrders((o.data||[]) as CountRow[]);setEnrollments((e.data||[]) as CountRow[]);setBusy(false);
 },[]);
 useEffect(()=>{void load()},[load]);
 const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return profiles.filter(p=>!q||[p.full_name,p.phone,p.id].some(x=>x?.toLowerCase().includes(q)))},[profiles,query]);
 const roleByUser=new Map(roles.map(x=>[x.user_id,x.role]));const count=(rows:CountRow[],id:string)=>rows.filter(x=>x.user_id===id).length;
 return <section className="admin-module"><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2>Users & learners</h2><p>Review registered profiles, account roles, order counts and course enrolments. Authentication emails are intentionally not exposed by the public profile table.</p></div><button type="button" className="small-button" onClick={()=>void load()} disabled={busy}>{busy?'Loading…':'Refresh users'}</button></div><div className="admin-stats-grid"><article className="admin-stat-card"><span>Profiles loaded</span><strong>{profiles.length}</strong></article><article className="admin-stat-card"><span>Admin roles</span><strong>{roles.filter(x=>x.role==='admin').length}</strong></article><article className="admin-stat-card"><span>Enrolment records</span><strong>{enrollments.length}</strong></article></div><label>Search by name, phone or account ID<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search learners…"/></label>{error&&<p role="alert">{error}</p>}{busy?<p>Loading learner profiles…</p>:filtered.length?filtered.map(p=><article className="order-card" key={p.id}><div style={{minWidth:0}}><strong>{p.full_name||'Learner profile'}</strong><p style={{overflowWrap:'anywhere'}}>{p.id}</p><small>{p.phone||'No phone added'} · Joined {new Date(p.created_at).toLocaleDateString()}</small><p style={{marginBottom:0}}>{count(orders,p.id)} orders · {count(enrollments,p.id)} course enrolments · {roleByUser.get(p.id)||'student'}</p></div></article>):<p>No matching learner profiles found.</p>}<small>Showing up to the latest 1,000 profiles. Role changes and account suspension are deliberately excluded from this read-only manager; those require a dedicated secure server-side admin action.</small></section>;
}

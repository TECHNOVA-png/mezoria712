import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../hooks/useAuth';

type Release = { id:string; theme_id:string; version:string; changelog:string; created_at:string; status:string };
type Submission = {
 id:string; theme_id:string; version_id:string; creator_user_id:string; submission_type:string; status?:string;
 licence_type:string; licence_terms_version:string; creator_notes:string; created_at:string;
 theme?:{title?:string;slug?:string}|null; version?:{version?:string}|null;
};

const panel:React.CSSProperties={background:'#fffaf4',border:'1px solid rgba(75,16,36,.14)',borderRadius:18,padding:20};
const field:React.CSSProperties={display:'grid',gap:6,marginBottom:14};
const input:React.CSSProperties={width:'100%',padding:'11px 12px',border:'1px solid #d8c9c5',borderRadius:10,background:'#fff',color:'#24151b'};
const button:React.CSSProperties={border:0,borderRadius:999,padding:'11px 18px',background:'#4B1024',color:'#F5EBDD',fontWeight:700,cursor:'pointer'};

export function ThemeCreatorPortal(){
 const {user}=useAuth();
 const [title,setTitle]=useState('');const [slug,setSlug]=useState('');const [description,setDescription]=useState('');
 const [category,setCategory]=useState('Storefront');const [version,setVersion]=useState('1.0.0');
 const [licence,setLicence]=useState('commercial');const [rights,setRights]=useState(false);const [notes,setNotes]=useState('');const [updateThemeId,setUpdateThemeId]=useState('');const [updateVersion,setUpdateVersion]=useState('1.1.0');
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [items,setItems]=useState<Submission[]>([]);const [releases,setReleases]=useState<Release[]>([]);const [rollbackSource,setRollbackSource]=useState('');const [rollbackVersion,setRollbackVersion]=useState('1.2.0');
 async function load(){if(!supabase||!user)return;const {data,error}=await supabase.from('marketplace_theme_submissions').select('id,theme_id,version_id,submission_type,status,licence_type,licence_terms_version,creator_notes,created_at,theme:marketplace_themes(title,slug),version:marketplace_theme_versions(version)').order('created_at',{ascending:false}).limit(30);if(error){setMessage(error.message);return;}setItems((data||[]) as unknown as Submission[]);const themeIds=Array.from(new Set((data||[]).map((row:any)=>row.theme_id)));if(themeIds.length){const history=await supabase.from('marketplace_theme_versions').select('id,theme_id,version,changelog,created_at,status').in('theme_id',themeIds).eq('status','published').order('created_at',{ascending:false});if(history.error)setMessage(history.error.message);else setReleases((history.data||[]) as Release[]);}}
 useEffect(()=>{void load();},[user]);
 async function submit(e:FormEvent){e.preventDefault();if(!supabase||!user)return;setBusy(true);setMessage('');try{
  const safeSlug=slug.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const manifest={schema_version:'1',sections:[{id:'hero',kind:'hero',title:title.trim(),body:description.trim().slice(0,500)}]};
  const created=await supabase.rpc('create_marketplace_theme_draft',{p_slug:safeSlug,p_title:title.trim(),p_description:description.trim(),p_category:category.trim(),p_version:version.trim(),p_manifest:manifest,p_changelog:'Initial creator submission'});
  if(created.error)throw created.error;
  const ids=created.data as {theme_id:string;version_id:string};
  const sent=await supabase.rpc('submit_marketplace_theme',{p_theme_id:ids.theme_id,p_version_id:ids.version_id,p_rights_confirmed:rights,p_licence_type:licence,p_terms_version:'2026-12-v1',p_creator_notes:notes.trim()});
  if(sent.error)throw sent.error;
  setMessage('Submitted successfully. Your theme is now in the admin review queue; it will not appear publicly until approved.');
  setTitle('');setSlug('');setDescription('');setNotes('');setRights(false);await load();
 }catch(error){setMessage(error instanceof Error?error.message:'Could not submit this theme.');}finally{setBusy(false);}}
 const eligibleThemes=Array.from(new Map(items.filter(item=>item.status==='approved'||item.status==='rejected').map(item=>[item.theme_id,item])).values());
 const rollbackThemes=Array.from(new Map(releases.map(item=>[item.theme_id,item])).values());
 async function withdraw(item:Submission){if(!supabase||busy)return;setBusy(true);setMessage('');try{const {error}=await supabase.rpc('withdraw_marketplace_theme_submission',{p_submission_id:item.id});if(error)throw error;setMessage('Pending submission withdrawn.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not withdraw submission.');}finally{setBusy(false);}}
 async function createRollback(e:FormEvent){e.preventDefault();if(!supabase||!rollbackSource||!updateThemeId)return;const source=releases.find(x=>x.id===rollbackSource);if(!source)return;setBusy(true);setMessage('');try{const created=await supabase.rpc('create_marketplace_theme_rollback_draft',{p_theme_id:source.theme_id,p_source_version_id:source.id,p_new_version:rollbackVersion,p_changelog:'Restore previous approved release'});if(created.error)throw created.error;const ids=created.data as {theme_id:string;version_id:string};const sent=await supabase.rpc('submit_marketplace_theme',{p_theme_id:ids.theme_id,p_version_id:ids.version_id,p_rights_confirmed:true,p_licence_type:licence,p_terms_version:'2026-12-v1',p_creator_notes:'Rollback draft created from previously approved release '+source.version});if(sent.error)throw sent.error;setMessage('Rollback submitted as a new version for admin review. The current live version is unchanged until approval.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not create rollback draft.');}finally{setBusy(false);}}
 async function submitUpdate(e:FormEvent){e.preventDefault();if(!supabase||!user||!updateThemeId||!rights)return;setBusy(true);setMessage('');try{
  const selected=eligibleThemes.find(item=>item.theme_id===updateThemeId);
  const manifest={schema_version:'1',sections:[{id:'hero',kind:'hero',title:selected?.theme?.title||'Storefront',body:notes.trim().slice(0,500)}]};
  const created=await supabase.rpc('create_marketplace_theme_version_draft',{p_theme_id:updateThemeId,p_version:updateVersion.trim(),p_manifest:manifest,p_changelog:notes.trim()||'Creator update'});
  if(created.error)throw created.error;
  const ids=created.data as {theme_id:string;version_id:string};
  const sent=await supabase.rpc('submit_marketplace_theme',{p_theme_id:ids.theme_id,p_version_id:ids.version_id,p_rights_confirmed:true,p_licence_type:licence,p_terms_version:'2026-12-v1',p_creator_notes:notes.trim()});
  if(sent.error)throw sent.error;
  setMessage('Version update submitted for admin review. The currently published version remains live until approval.');
  setNotes('');await load();
 }catch(error){setMessage(error instanceof Error?error.message:'Could not submit this version update.');}finally{setBusy(false);}}
 if(!user)return <main className="content-section"><p>Sign in to submit a theme.</p><Link to="/login">Sign in</Link></main>;
 return <main style={{maxWidth:1040,margin:'0 auto',padding:'32px 18px',color:'#24151b'}}>
  <p className="eyebrow">MÉZORIA THEME MARKETPLACE</p><h1>Creator submission portal</h1><p style={{color:'#786970',lineHeight:1.7}}>Submit a theme for review. Only approved themes become public or installable. Do not upload assets you do not own or have permission to license.</p>
  <section style={panel}><h2>Submit a new theme</h2><form onSubmit={submit}>
   <label style={field}>Theme name<input style={input} required minLength={2} maxLength={100} value={title} onChange={e=>{setTitle(e.target.value);if(!slug)setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));}}/></label>
   <label style={field}>Unique URL slug<input style={input} required minLength={3} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>setSlug(e.target.value)}/></label>
   <label style={field}>Description<textarea style={input} required maxLength={2000} rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></label>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
    <label style={field}>Category<input style={input} required maxLength={60} value={category} onChange={e=>setCategory(e.target.value)}/></label>
    <label style={field}>Version<input style={input} required pattern="[0-9]+[.][0-9]+[.][0-9]+" value={version} onChange={e=>setVersion(e.target.value)}/></label>
    <label style={field}>Creator licence<select style={input} value={licence} onChange={e=>setLicence(e.target.value)}><option value="personal">Personal</option><option value="commercial">Commercial</option><option value="extended_commercial">Extended commercial</option></select></label>
   </div>
   <label style={field}>Notes for reviewer<textarea style={input} rows={2} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Explain included sections, intended use and any dependencies."/></label>
   <label style={{display:'flex',gap:10,alignItems:'flex-start',margin:'16px 0'}}><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/><span>I confirm I own or have permission to license every submitted design, image, font and other asset, and that this submission does not contain malicious or executable code.</span></label>
   <button style={button} disabled={busy||!rights}>{busy?'Submitting…':'Submit for admin review'}</button>
  </form>{message&&<p role="status" aria-live="polite" style={{marginTop:14}}>{message}</p>}</section>
  {eligibleThemes.length>0&&<section style={{...panel,marginTop:18}}><h2>Submit a version update or resubmission</h2><p style={{color:'#786970'}}>Approved versions stay live during review. Rejected drafts can be resubmitted as a new version after changes.</p><form onSubmit={submitUpdate}>
   <label style={field}>Your approved theme<select style={input} required value={updateThemeId} onChange={e=>setUpdateThemeId(e.target.value)}><option value="">Choose a theme</option>{eligibleThemes.map(item=><option key={item.theme_id} value={item.theme_id}>{item.theme?.title||item.theme_id}</option>)}</select></label>
   <label style={field}>New semantic version<input style={input} required pattern="[0-9]+[.][0-9]+[.][0-9]+" value={updateVersion} onChange={e=>setUpdateVersion(e.target.value)}/></label>
   <label style={field}>Update notes<textarea style={input} rows={2} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Describe the changes in this release."/></label>
   <label style={field}>Licence for this release<select style={input} value={licence} onChange={e=>setLicence(e.target.value)}><option value="personal">Personal</option><option value="commercial">Commercial</option><option value="extended_commercial">Extended commercial</option></select></label>
   <label style={{display:'flex',gap:10,alignItems:'flex-start',margin:'16px 0'}}><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/><span>I confirm the new version's design and included assets are mine or properly licensed.</span></label>
   <button style={button} disabled={busy||!rights||!updateThemeId}>{busy?'Submitting…':'Submit version update'}</button>
  </form></section>}
  {rollbackThemes.length>0&&<section style={{...panel,marginTop:18}}><h2>Restore a previous release</h2><p style={{color:'#786970'}}>Rollback creates a new version using a previously approved manifest. It does not replace the live version until an admin approves it.</p><form onSubmit={createRollback}>
   <label style={field}>Theme<select style={input} required value={updateThemeId} onChange={e=>{setUpdateThemeId(e.target.value);setRollbackSource('');}}><option value="">Choose a theme</option>{rollbackThemes.map(item=><option key={item.theme_id} value={item.theme_id}>{items.find(x=>x.theme_id===item.theme_id)?.theme?.title||item.theme_id}</option>)}</select></label>
   <label style={field}>Previously approved release<select style={input} required value={rollbackSource} onChange={e=>setRollbackSource(e.target.value)}><option value="">Choose a release</option>{releases.filter(item=>item.theme_id===updateThemeId).map(item=><option key={item.id} value={item.id}>v{item.version} · {new Date(item.created_at).toLocaleDateString()}</option>)}</select></label>
   <label style={field}>New version number<input style={input} required pattern="[0-9]+[.][0-9]+[.][0-9]+" value={rollbackVersion} onChange={e=>setRollbackVersion(e.target.value)}/></label>
   <button style={button} disabled={busy||!rollbackSource||!updateThemeId}>Submit rollback for review</button>
  </form></section>}
  <section style={{...panel,marginTop:18}}><h2>Your submissions</h2>{items.length?items.map(item=><article key={item.id} style={{padding:'14px 0',borderBottom:'1px solid #eadfda'}}><strong>{item.theme?.title||'Theme submission'}</strong><p style={{margin:'5px 0',color:'#786970'}}>v{item.version?.version||'—'} · {item.submission_type} · {item.status||'pending'} · {item.licence_type.replaceAll('_',' ')}</p><span>{new Date(item.created_at).toLocaleString()} · Terms {item.licence_terms_version}</span>{item.status==='pending'&&<button style={{...button,marginTop:10,background:'#786970'}} disabled={busy} onClick={()=>void withdraw(item)}>Withdraw pending submission</button>}</article>):<p style={{color:'#786970'}}>No submissions yet.</p>}</section>
 </main>;
}

export function AdminThemeReview(){
 const {user,loading}=useAuth();const [allowed,setAllowed]=useState(false);const [ready,setReady]=useState(false);
 const [items,setItems]=useState<Submission[]>([]);const [themes,setThemes]=useState<Array<{id:string;title:string;slug:string;status:string}>>([]);const [licences,setLicences]=useState<Array<{id:string;theme_id:string;version_id:string;licence_type:string;terms_version:string;created_at:string}>>([]);const [busy,setBusy]=useState('');const [note,setNote]=useState<Record<string,string>>({});const [message,setMessage]=useState('');
 async function load(){if(!supabase)return;const {data,error}=await supabase.from('marketplace_theme_submissions').select('id,theme_id,version_id,creator_user_id,submission_type,licence_type,licence_terms_version,creator_notes,created_at,theme:marketplace_themes(title,slug),version:marketplace_theme_versions(version)').eq('status','pending').order('created_at',{ascending:true}).limit(100);if(error){setMessage(error.message);return;}setItems((data||[]) as unknown as Submission[]);const [themeResult,licenceResult]=await Promise.all([supabase.from('marketplace_themes').select('id,title,slug,status').eq('status','published').order('title'),supabase.from('marketplace_theme_licence_records').select('id,theme_id,version_id,licence_type,terms_version,created_at').order('created_at',{ascending:false}).limit(100)]);if(themeResult.error)setMessage(themeResult.error.message);else setThemes(themeResult.data||[]);if(licenceResult.error)setMessage(licenceResult.error.message);else setLicences(licenceResult.data||[]);}
 useEffect(()=>{if(loading)return;if(!supabase||!user){setReady(true);return;}let active=true;void supabase.from('user_roles').select('role').eq('user_id',user.id).maybeSingle().then(({data,error})=>{if(!active)return;if(error)setMessage(error.message);const isAdmin=data?.role==='admin';setAllowed(isAdmin);setReady(true);if(isAdmin)void load();});return()=>{active=false;};},[user,loading]);
 async function archiveTheme(theme:{id:string;title:string}){if(!supabase||busy)return;const reason=window.prompt('Reason for delisting '+theme.title+' (optional):')||'';setBusy(theme.id);setMessage('');try{const {error}=await supabase.rpc('archive_marketplace_theme',{p_theme_id:theme.id,p_reason:reason});if(error)throw error;setMessage('Theme archived from public marketplace. Existing seller installations are not forcibly changed.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Could not archive theme.');}finally{setBusy('');}}
 async function review(item:Submission,decision:'approve'|'reject'){if(!supabase||busy)return;setBusy(item.id);setMessage('');try{const {error}=await supabase.rpc('review_marketplace_theme_submission',{p_submission_id:item.id,p_decision:decision,p_review_note:(note[item.id]||'').trim()});if(error)throw error;setMessage(decision==='approve'?'Theme approved and published.':'Submission rejected and version marked rejected.');await load();}catch(error){setMessage(error instanceof Error?error.message:'Review action failed.');}finally{setBusy('');}}
 if(!ready)return <main className="content-section">Checking administrator access…</main>;
 if(!allowed)return <main className="content-section"><p>Administrator access required.</p><Link to="/admin">Return to admin</Link></main>;
 return <main style={{maxWidth:1100,margin:'0 auto',padding:'32px 18px',color:'#24151b'}}><p className="eyebrow">ADMIN OPERATIONS</p><h1>Theme review queue</h1><p style={{color:'#786970'}}>Review creator rights declarations, licence selection and theme details before public listing.</p>
 {message&&<p role="status" aria-live="polite">{message}</p>}
 {items.length?items.map(item=><article key={item.id} style={{...panel,marginBottom:14}}><div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><h2>{item.theme?.title||'Untitled theme'}</h2><p>{item.theme?.slug} · v{item.version?.version} · {item.submission_type}</p></div><strong>{item.licence_type.replaceAll('_',' ')}</strong></div><p>{item.creator_notes||'No creator notes supplied.'}</p><small>Creator: {item.creator_user_id} · {new Date(item.created_at).toLocaleString()} · Terms {item.licence_terms_version}</small><label style={{...field,marginTop:12}}>Reviewer note<textarea style={input} rows={2} maxLength={2000} value={note[item.id]||''} onChange={e=>setNote(old=>({...old,[item.id]:e.target.value}))}/></label><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button style={button} disabled={!!busy} onClick={()=>void review(item,'approve')}>{busy===item.id?'Saving…':'Approve & publish'}</button><button style={{...button,background:'#6f2437'}} disabled={!!busy} onClick={()=>void review(item,'reject')}>Reject submission</button></div></article>):<section style={panel}>No pending theme submissions.</section>}
 <section style={{...panel,marginTop:20}}><h2>Published theme controls</h2><p style={{color:'#786970'}}>Archive delists a theme and blocks new installs. Existing seller installations are left intact.</p>{themes.length?themes.map(theme=><div key={theme.id} style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',padding:'12px 0',borderBottom:'1px solid #eadfda'}}><span><strong>{theme.title}</strong><small style={{display:'block'}}>{theme.slug}</small></span><button style={{...button,background:'#786970'}} disabled={!!busy} onClick={()=>void archiveTheme(theme)}>{busy===theme.id?'Saving…':'Archive listing'}</button></div>):<p>No published themes.</p>}</section>
 <section style={{...panel,marginTop:20}}><h2>Creator licence register</h2><p style={{color:'#786970'}}>Approved release declarations are immutable audit records.</p>{licences.length?licences.map(record=><div key={record.id} style={{padding:'10px 0',borderBottom:'1px solid #eadfda'}}><strong>{themes.find(theme=>theme.id===record.theme_id)?.title||'Theme release'}</strong><p style={{margin:'4px 0'}}>{record.licence_type.replaceAll('_',' ')} · terms {record.terms_version} · {new Date(record.created_at).toLocaleString()}</p></div>):<p>No approved licence records yet.</p>}</section>
 </main>;
}

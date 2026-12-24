import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type RequestRow = { id: string; request_type: string; details: string; status: string; created_at: string };
type EventRow = { id:string;request_id:string;event_type:string;old_status:string|null;new_status:string|null;created_at:string };
const types = [{value:'access',label:'Access my data'},{value:'export',label:'Request a data copy'},{value:'correction',label:'Correct my information'},{value:'deletion',label:'Request account/data deletion'},{value:'other',label:'Other privacy question'}];

export default function PrivacyRequestPage() {
  const [user,setUser] = useState<{id:string;email?:string}|null>(null);
  const [loading,setLoading] = useState(true);
  const [kind,setKind] = useState('access');
  const [details,setDetails] = useState('');
  const [rows,setRows] = useState<RequestRow[]>([]);
  const [events,setEvents] = useState<EventRow[]>([]);
  const [busy,setBusy] = useState(false);
  const [exportBusy,setExportBusy] = useState(false);
  const [message,setMessage] = useState('');

  async function load(currentId?: string) {
    if (!supabase) { setMessage('Privacy requests are temporarily unavailable.'); setLoading(false); return; }
    const {data:{user:current},error:authError} = await supabase.auth.getUser();
    if (authError || !current) { setUser(null); setLoading(false); return; }
    setUser({id:current.id,email:current.email});
    const {data,error} = await supabase.from('privacy_requests').select('id,request_type,details,status,created_at').eq('user_id',currentId||current.id).order('created_at',{ascending:false}).limit(50);
    if (error) setMessage('Could not load your privacy requests. Please retry.');
    else {
      const requests=(data||[]) as RequestRow[];setRows(requests);
      if(requests.length){
        const {data:eventData}=await supabase.from('privacy_request_events').select('id,request_id,event_type,old_status,new_status,created_at').in('request_id',requests.map(row=>row.id)).order('created_at',{ascending:false}).limit(100);
        setEvents((eventData||[]) as EventRow[]);
      }else setEvents([]);
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function submit(event:FormEvent) {
    event.preventDefault();
    if (!supabase || !user || details.trim().length < 10 || details.trim().length > 2000) return;
    setBusy(true); setMessage('');
    const {error} = await supabase.from('privacy_requests').insert({user_id:user.id,request_type:kind,details:details.trim()});
    if (error) setMessage('Your request could not be submitted. Please try again or contact support.');
    else { setDetails(''); setMessage('Your privacy request has been received. You can track its status below.'); await load(user.id); }
    setBusy(false);
  }

  async function exportData(){
    if(!supabase||!user)return;
    setExportBusy(true);setMessage('');
    try{
      const [{data:authData,error:authError},{data:profile,error:profileError},{data:orders,error:ordersError},{data:downloads,error:downloadsError},{data:requests,error:requestsError}]=await Promise.all([
        supabase.auth.getUser(),
        supabase.from('profiles').select('id,full_name,avatar_url,phone,created_at,updated_at').eq('id',user.id).maybeSingle(),
        supabase.from('orders').select('id,customer_email,customer_name,status,currency,subtotal,discount_total,total,payment_provider,paid_at,created_at,updated_at,fulfilment_status,shipping_provider,tracking_number,shipped_at,delivered_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(500),
        supabase.from('downloads').select('id,order_item_id,product_id,expires_at,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(500),
        supabase.from('privacy_requests').select('id,request_type,details,status,created_at,updated_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(200)
      ]);
      if(authError||!authData.user||authData.user.id!==user.id||profileError||ordersError||downloadsError||requestsError)throw new Error('Export query could not be completed.');
      const orderIds=(orders||[]).map(row=>row.id);
      let payments:unknown[]=[];
      if(orderIds.length){
        const {data,error}=await supabase.from('payments').select('id,order_id,provider,status,amount,currency,created_at').in('order_id',orderIds).limit(500);
        if(error)throw new Error('Payment export could not be completed.');
        payments=data||[];
      }
      const payload={exported_at:new Date().toISOString(),account:{id:user.id,email:authData.user.email,created_at:authData.user.created_at},profile,orders:orders||[],payments,downloads:downloads||[],privacy_requests:requests||[],excluded:{payment_webhook_payloads:'Not included; internal security records.',private_payment_proof_files:'Not included; stored separately in private storage.',administrator_notes:'Not included.'}};
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='mezoria-personal-data-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage('Your account data export has been generated in this browser.');
    }catch{setMessage('We could not generate your export. Please retry or submit an access request.');}
    finally{setExportBusy(false);}
  }

  if (loading) return <section className="content-section">Loading privacy request centre…</section>;
  if (!user) return <section className="content-section"><div className="glass-panel info-panel"><h1>Privacy request centre.</h1><p>Sign in to submit and track a request about your personal information.</p><Link className="pill-button" to="/login">Sign in</Link></div></section>;

  return <section className="content-section privacy-request-page">
    <span className="eyebrow">YOUR DATA · YOUR CHOICE</span><h1>Privacy request centre.</h1>
    <p>Submit a request to access, correct, export or ask us to delete your information. We may need to verify your identity and retain certain transaction records where the law requires it. Submitting a request does not instantly delete your account or records.</p>
    <div className="glass-panel privacy-export-panel"><div><strong>Download a copy of your account data</strong><p>Creates a JSON file containing your profile, order summaries, payment summaries, download records and privacy requests. Private payment proofs and internal webhook payloads are excluded.</p></div><button type="button" className="pill-button" disabled={exportBusy} onClick={()=>void exportData()}>{exportBusy?'Preparing export…':'Download my data'}</button></div>
    <form className="glass-panel form-panel" onSubmit={submit}>
      <label>What would you like to request?<select value={kind} onChange={e=>setKind(e.target.value)}>{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
      <label>Details<textarea required minLength={10} maxLength={2000} rows={5} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Tell us what information or action you are requesting. Do not include passwords, payment PINs or one-time codes."/></label>
      <button className="pill-button" disabled={busy || details.trim().length<10}>{busy?'Submitting…':'Submit privacy request'}</button>
      {message && <p role="status" aria-live="polite">{message}</p>}
    </form>
    <div className="privacy-request-history"><h2>Your requests</h2>{rows.length ? rows.map(row=><article className="glass-panel privacy-request-card" key={row.id}><div><strong>{types.find(t=>t.value===row.request_type)?.label||row.request_type}</strong><small>{new Date(row.created_at).toLocaleString()}</small></div><span className={'privacy-status status-'+row.status}>{row.status.replace('_',' ')}</span><p>{row.details}</p><ol className="privacy-event-timeline">{events.filter(event=>event.request_id===row.id).map(event=><li key={event.id}><strong>{event.event_type.replace(/_/g,' ')}</strong><small>{new Date(event.created_at).toLocaleString()}{event.new_status?' · '+event.new_status.replace('_',' '):''}</small></li>)}</ol></article>) : <p>No privacy requests submitted yet.</p>}</div>
    <p><Link to="/settings">Account settings</Link> · <Link to="/privacy">Privacy policy</Link></p>
  </section>;
}

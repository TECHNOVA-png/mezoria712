import { useCallback,useEffect,useState } from 'react';
import { supabase } from '../../config/supabase';
import { AdminSellerPayoutReconciliation } from './AdminSellerPayoutReconciliation';

type PayoutEvent={from_status:string|null;to_status:string;note:string|null;actor_user_id:string|null;created_at:string};
type Payout={id:string;store_id:string;store_name:string;requested_by:string;amount:number;currency:string;destination:{method:string;account_title:string;account_reference:string;provider_label?:string};status:string;review_note:string|null;created_at:string;reviewed_at:string|null};
const money=(amount:number,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(Number(amount));
export function AdminSellerPayoutReview(){
 const [rows,setRows]=useState<Payout[]>([]);const [notes,setNotes]=useState<Record<string,string>>({});
 const [references,setReferences]=useState<Record<string,string>>({});const [busy,setBusy]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [history,setHistory]=useState<Record<string,PayoutEvent[]>>({});const [historyBusy,setHistoryBusy]=useState('');
 const refresh=useCallback(async()=>{if(!supabase){setError('Supabase is not configured.');setLoading(false);return;}setLoading(true);setError('');
  try{const {data,error:rpcError}=await supabase.rpc('admin_list_seller_store_payout_requests');if(rpcError)throw rpcError;setRows((Array.isArray(data)?data:[]) as Payout[]);}
  catch(cause){setError('The requested operation could not be completed. Please refresh and try again.');}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function loadHistory(id:string){if(!supabase)return;setHistoryBusy(id);setError('');try{const {data,error}=await supabase.rpc('admin_list_seller_payout_history',{p_request_id:id});if(error)throw error;setHistory(old=>({...old,[id]:(Array.isArray(data)?data:[]) as PayoutEvent[]}));}catch{setError('Payout history could not be loaded. Please refresh and try again.');}finally{setHistoryBusy('');}}
 async function decide(id:string,decision:'approve'|'reject'){
  if(!supabase||busy)return;const note=notes[id]?.trim()||null;if(decision==='reject'&&!note){setError('A reason is required to reject a payout.');return;}
  setBusy(id);setError('');setNotice('');
  try{const {data,error:rpcError}=await supabase.rpc('review_seller_store_payout_request',{p_request_id:id,p_decision:decision,p_note:note});
   if(rpcError)throw rpcError;if(data?.success===false)throw new Error('Payout review was not saved.');
   setNotice(decision==='approve'?'Payout approved. Complete the transfer manually before marking it paid.':'Payout rejected and reserved funds released.');await refresh();
  }catch(cause){setError('The requested operation could not be completed. Please refresh and try again.');}finally{setBusy(null);}
 }
 async function markPaid(id:string){
  if(!supabase||busy)return;const reference=references[id]?.trim()||'';if(reference.length<4){setError('Enter the manual transfer reference before marking paid.');return;}
  setBusy(id);setError('');setNotice('');
  try{const {data,error:rpcError}=await supabase.rpc('admin_mark_seller_store_payout_paid',{p_request_id:id,p_transfer_reference:reference,p_note:notes[id]?.trim()||null});
   if(rpcError)throw rpcError;if(data?.success===false)throw new Error('Payout status was not updated.');
   setNotice('Manual payout recorded as paid.');await refresh();
  }catch(cause){setError('The requested operation could not be completed. Please refresh and try again.');}finally{setBusy(null);}
 }
 return <section className="glass-panel info-panel" style={{marginTop:24}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><span className="eyebrow">SELLER MARKETPLACE</span><h2>Seller withdrawals</h2><p>Review requests and record transfers completed outside MÉZORIA.</p></div><button className="small-button" type="button" disabled={loading||Boolean(busy)} onClick={()=>void refresh()}>Refresh queue</button></div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status" aria-live="polite">{notice}</p>}
  {loading?<p>Loading payout requests…</p>:rows.length===0?<p>No pending seller withdrawals.</p>:<div style={{display:'grid',gap:14}}>
   {rows.map(row=><article key={row.id} style={{border:'1px solid rgba(75,16,36,.14)',borderRadius:16,padding:16,background:'#fffaf4'}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><span className="eyebrow">{row.status}</span><h3 style={{margin:'6px 0'}}>{row.store_name}</h3><strong>{money(row.amount,row.currency)}</strong><p><small>Requested {new Date(row.created_at).toLocaleString()} · Owner ID {row.requested_by.slice(0,8)}…</small></p></div>
     <div><strong>{row.destination.method.replaceAll('_',' ')}</strong><p>{row.destination.account_title}</p><p>{row.destination.provider_label||''}</p><strong>{row.destination.account_reference}</strong></div></div>
    <label>Admin note<textarea rows={2} maxLength={500} value={notes[row.id]??row.review_note??''} onChange={event=>setNotes(old=>({...old,[row.id]:event.target.value}))} placeholder="Reason or internal transfer note"/></label>
    <button className="small-button" type="button" disabled={historyBusy===row.id} onClick={()=>void loadHistory(row.id)}>{historyBusy===row.id?'Loading history…':'View payout history'}</button>
    {history[row.id]&&<div style={{marginTop:10,padding:12,borderRadius:12,background:'#f5eadf'}}><strong>Decision history</strong>{history[row.id].length?history[row.id].map((event,index)=><p key={index}><strong>{event.from_status?event.from_status+' → ':''}{event.to_status}</strong> · {new Date(event.created_at).toLocaleString()}<br/><small>{event.note||'No note recorded'} · Actor {event.actor_user_id?.slice(0,8)||'system'}</small></p>):<p>No history events yet.</p>}</div>}
    {row.status==='requested'||row.status==='under_review'?<div className="admin-actions"><button className="small-button" disabled={Boolean(busy)} onClick={()=>void decide(row.id,'approve')}>{busy===row.id?'Saving…':'Approve payout'}</button><button className="small-button" disabled={Boolean(busy)} onClick={()=>void decide(row.id,'reject')}>Reject & release funds</button></div>:<><label>Manual bank/wallet transfer reference<input required minLength={4} maxLength={160} value={references[row.id]||''} onChange={event=>setReferences(old=>({...old,[row.id]:event.target.value}))} placeholder="Transfer transaction ID"/></label><button className="small-button" disabled={Boolean(busy)} onClick={()=>void markPaid(row.id)}>{busy===row.id?'Saving…':'Record as paid'}</button></>}
   </article>)}
  </div>}
  <p><small>Only admins can view payout destinations. MÉZORIA does not initiate a bank or wallet transfer from this screen. Confirm the transfer in the provider first.</small></p>
  <AdminSellerPayoutReconciliation/>
 </section>;
}

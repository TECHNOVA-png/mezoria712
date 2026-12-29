import { useCallback,useEffect,useState } from 'react';
import { supabase } from '../../config/supabase';
import { recordAdminActivity } from '../../lib/adminActivity';
type Proof={id:string;store_id:string;store_name:string;order_id:string;order_number:string;buyer_email:string;object_path:string;transaction_reference:string;sender_name:string|null;amount:number;currency:string;status:string;created_at:string};
const money=(n:number,c:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:2}).format(n);
export function AdminSellerPaymentReview(){
 const [proofs,setProofs]=useState<Array<Proof&{signedUrl:string|null}>>([]);
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const refresh=useCallback(async()=>{
  if(!supabase){setError('Seller payment review is unavailable because Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');
  try{
   const {data,error:queueError}=await supabase.rpc('admin_list_seller_store_payment_proofs');
   if(queueError)throw queueError;
   const rows=(Array.isArray(data)?data:[]) as Proof[];
   const withLinks=await Promise.all(rows.map(async proof=>{
    const {data:signed,error:signedError}=await supabase!.storage.from('seller-payment-proofs').createSignedUrl(proof.object_path,300);
    return {...proof,signedUrl:signedError?null:signed?.signedUrl||null};
   }));
   setProofs(withLinks);
  }catch(cause){setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function review(proofId:string,decision:'verify'|'reject'){
  if(!supabase||busy)return;
  const message=notes[proofId]?.trim()||null;
  if(decision==='reject'&&!message){setError('Add a short reason before rejecting a payment proof.');return;}
  setBusy(proofId);setError('');setNotice('');
  try{
   const {data,error:rpcError}=await supabase.rpc('review_seller_store_payment_proof',{p_proof_id:proofId,p_decision:decision,p_note:message});
   if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Payment review was not saved.');
   await recordAdminActivity({action:'payment_reviewed',entityType:'payment',entityId:proofId,summary:decision==='verify'?'Verified seller payment proof':'Rejected seller payment proof',details:{decision,note:message}});setNotice(decision==='verify'?'Payment marked verified. Reserved stock is now committed.':'Payment proof rejected. The order is returned to awaiting payment.');
   await refresh();
  }catch(cause){setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setBusy(null);}
 }
 return <section className="glass-panel info-panel admin-seller-payment-review" style={{marginTop:24}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><span className="eyebrow">SELLER MARKETPLACE</span><h2>Seller payment proof review</h2><p>Review private proof files before verifying payment. No automatic approval.</p></div><button className="small-button" type="button" onClick={()=>void refresh()} disabled={loading||Boolean(busy)}>Refresh queue</button></div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status" aria-live="polite">{notice}</p>}
  {loading?<p>Loading seller payment queue…</p>:proofs.length===0?<p>No seller payment proofs are waiting for review.</p>:<div style={{display:'grid',gap:14}}>
   {proofs.map(proof=><article key={proof.id} style={{border:'1px solid rgba(75,16,36,.14)',borderRadius:16,padding:16,background:'#fffaf4'}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><span className="eyebrow">{proof.order_number}</span><h3 style={{margin:'6px 0'}}>{proof.store_name}</h3><p style={{margin:'4px 0'}}>{proof.buyer_email}</p><strong>{money(Number(proof.amount),proof.currency)}</strong></div><span className="small-button">{proof.status}</span></div>
    <p><small>Transaction reference: {proof.transaction_reference}{proof.sender_name?' · Sender: '+proof.sender_name:''} · {new Date(proof.created_at).toLocaleString()}</small></p>
    {proof.signedUrl?<p><a href={proof.signedUrl} target="_blank" rel="noreferrer">Open private proof (5-minute link) ↗</a></p>:<p><small>Proof file could not be opened. Verify storage permissions before deciding.</small></p>}
    <label>Review note<textarea rows={2} maxLength={500} value={notes[proof.id]||''} onChange={event=>setNotes(old=>({...old,[proof.id]:event.target.value}))} placeholder="Optional for approval; required for rejection"/></label>
    <div className="admin-actions"><button className="small-button" type="button" disabled={Boolean(busy)||!proof.signedUrl} onClick={()=>void review(proof.id,'verify')}>{busy===proof.id?'Saving…':'Verify payment'}</button><button className="small-button" type="button" disabled={Boolean(busy)} onClick={()=>void review(proof.id,'reject')}>Reject proof</button></div>
   </article>)}
  </div>}
  <p><small>Admin-only queue. Signed file links expire after five minutes. Verification is performed by a server-authorized RPC and cannot be triggered by seller accounts.</small></p>
 </section>;
}

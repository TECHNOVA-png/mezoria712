import { useState } from 'react';
import { supabase } from '../../config/supabase';
type Props={storeId:string;balances:Array<{currency:string;available:number}>;onSubmitted:()=>void};
export function SellerPayoutRequest({storeId,balances,onSubmitted}:Props){
 const [amount,setAmount]=useState('');const [currency,setCurrency]=useState(balances[0]?.currency||'PKR');
 const [method,setMethod]=useState('jazzcash');const [title,setTitle]=useState('');const [reference,setReference]=useState('');
 const [provider,setProvider]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const available=balances.find(item=>item.currency===currency)?.available??0;
 async function submit(event:React.FormEvent){
  event.preventDefault();if(!supabase||busy)return;setBusy(true);setMessage('');
  try{const value=Number(amount);if(!Number.isFinite(value)||value<=0||value>available)throw new Error('Amount must be positive and within your available balance.');
   const {data,error}=await supabase.rpc('create_seller_store_payout_request',{p_store_id:storeId,p_amount:value,p_currency:currency,p_destination:{method,account_title:title.trim(),account_reference:reference.trim(),provider_label:provider.trim()}});
   if(error)throw error;if(data?.success===false)throw new Error('Payout request could not be submitted.');
   setMessage('Withdrawal request submitted for admin review. No money has been transferred yet.');setAmount('');onSubmitted();
  }catch(cause){setMessage('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}
 }
 return <details style={{marginTop:12}}><summary style={{cursor:'pointer',fontWeight:600}}>Request a withdrawal</summary><div style={{marginTop:10,padding:12,borderRadius:12,background:'#fff5e6',border:'1px solid #ecd9b8'}}><strong>Before submitting</strong><p style={{margin:'6px 0'}}>Choose the currency with an available balance, enter the exact account-holder details and request no more than the available amount. Requests are reviewed manually; submission is not a transfer or guarantee of approval.</p><small>Never provide a PIN, OTP, password or banking login.</small></div><form className="form-panel" onSubmit={submit} style={{marginTop:12}}>
  <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{balances.map(b=><option key={b.currency} value={b.currency}>{b.currency} · Available {b.available.toFixed(2)}</option>)}</select></label>
  <label>Amount<input required type="number" min="0.01" max={available} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  <label>Withdrawal method<select value={method} onChange={e=>setMethod(e.target.value)}><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank_transfer">Bank transfer</option><option value="payoneer">Payoneer</option></select></label>
  <label>Account holder name<input required minLength={2} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <label>Account / wallet reference<input required minLength={4} maxLength={160} value={reference} onChange={e=>setReference(e.target.value)}/></label>
  <label>Provider / bank name (optional)<input maxLength={80} value={provider} onChange={e=>setProvider(e.target.value)}/></label>
  <button className="pill-button" disabled={busy||available<=0}>{busy?'Submitting…':'Submit withdrawal request'}</button>
  {message&&<p className="notice" role="status" aria-live="polite">{message}</p>}
  <small>Only the store owner can request a payout. The request is manually reviewed and paid outside MÉZORIA.</small>
 </form></details>;
}

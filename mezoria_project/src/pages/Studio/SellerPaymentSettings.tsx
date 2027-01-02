import { useCallback,useEffect,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Settings={wallet_enabled:boolean;wallet_provider:string|null;wallet_account_title:string|null;wallet_account_reference:string|null;bank_enabled:boolean;bank_name:string|null;bank_account_title:string|null;bank_account_reference:string|null;payment_note:string|null};
const blank:Settings={wallet_enabled:false,wallet_provider:'jazzcash',wallet_account_title:'',wallet_account_reference:'',bank_enabled:false,bank_name:'',bank_account_title:'',bank_account_reference:'',payment_note:''};
export function SellerPaymentSettings(){
 const {storeId=''}=useParams();const [settings,setSettings]=useState<Settings>(blank);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const load=useCallback(async()=>{const client=supabase;if(!client){setError('Supabase is unavailable.');setLoading(false);return;}setLoading(true);setError('');
  try{const {data:{user},error:ue}=await client.auth.getUser();if(ue)throw ue;if(!user)throw new Error('Sign in to manage store payments.');
   const {data:m,error:me}=await client.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('user_id',user.id).eq('is_active',true).maybeSingle();if(me)throw me;if(m?.role!=='owner')throw new Error('Only the active store owner can edit payment settings.');
   const {data,error:se}=await client.from('seller_store_payment_settings').select('wallet_enabled,wallet_provider,wallet_account_title,wallet_account_reference,bank_enabled,bank_name,bank_account_title,bank_account_reference,payment_note').eq('store_id',storeId).maybeSingle();if(se)throw se;
   if(data)setSettings({...blank,...data});
  }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setLoading(false);}
 },[storeId]);
 useEffect(()=>{void Promise.resolve().then(()=>load());},[load]);
 const change=(key:keyof Settings,value:string|boolean)=>setSettings(s=>({...s,[key]:value}));
 async function save(e:FormEvent){e.preventDefault();const client=supabase;if(!client||busy)return;setBusy(true);setError('');setNotice('');
  try{const {data,error:rpc}=await client.rpc('save_seller_store_payment_settings',{
   p_store_id:storeId,p_wallet_enabled:settings.wallet_enabled,p_wallet_provider:settings.wallet_provider,
   p_wallet_account_title:settings.wallet_account_title,p_wallet_account_reference:settings.wallet_account_reference,
   p_bank_enabled:settings.bank_enabled,p_bank_name:settings.bank_name,p_bank_account_title:settings.bank_account_title,
   p_bank_account_reference:settings.bank_account_reference,p_payment_note:settings.payment_note
  });if(rpc)throw rpc;if(!data?.success)throw new Error('Settings were not saved.');setNotice('Payment instructions saved. Buyers can see these details on your published store.');await load();
  }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}
 }
 if(loading)return <main className="content-section"><p>Loading payment settings…</p></main>;
 return <main className="content-section" style={{maxWidth:800,margin:'0 auto'}}><span className="eyebrow">MÉZORIA SELLER SPACE</span><h1>Payment instructions.</h1><p>Set the account details customers should use when paying for orders from your published store.</p><section aria-label="Payment setup guidance" style={{margin:'16px 0',padding:15,borderRadius:14,background:'#fff5e6',border:'1px solid #ecd9b8'}}><strong style={{color:'#704819'}}>Before enabling a payment method</strong><ol style={{margin:'8px 0 0',paddingLeft:20}}><li>Use an account you are authorised to receive business payments into.</li><li>Check the account title and reference carefully before saving.</li><li>Buyers will see enabled account details on your public storefront; never enter a PIN, OTP or login password.</li></ol><small>Payment verification and seller payouts remain controlled by MÉZORIA. Saving these details does not automatically verify or release an order.</small></section>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  <form className="glass-panel info-panel form-panel" onSubmit={save} style={{display:'grid',gap:14}}>
   <label><input type="checkbox" checked={settings.wallet_enabled} onChange={e=>change('wallet_enabled',e.target.checked)}/> Enable mobile wallet</label>
   {settings.wallet_enabled&&<><label>Wallet provider<select value={settings.wallet_provider||'jazzcash'} onChange={e=>change('wallet_provider',e.target.value)}><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="other_wallet">Other wallet</option></select></label>
    <label>Account holder name<input required minLength={2} maxLength={120} value={settings.wallet_account_title||''} onChange={e=>change('wallet_account_title',e.target.value)}/></label>
    <label>Wallet number / account reference<input required minLength={5} maxLength={80} value={settings.wallet_account_reference||''} onChange={e=>change('wallet_account_reference',e.target.value)}/></label></>}
   <hr/>
   <label><input type="checkbox" checked={settings.bank_enabled} onChange={e=>change('bank_enabled',e.target.checked)}/> Enable bank transfer</label>
   {settings.bank_enabled&&<><label>Bank name<input required minLength={2} maxLength={120} value={settings.bank_name||''} onChange={e=>change('bank_name',e.target.value)}/></label>
    <label>Account holder name<input required minLength={2} maxLength={120} value={settings.bank_account_title||''} onChange={e=>change('bank_account_title',e.target.value)}/></label>
    <label>IBAN / account reference<input required minLength={5} maxLength={80} value={settings.bank_account_reference||''} onChange={e=>change('bank_account_reference',e.target.value)}/></label></>}
   <label>Payment instructions for buyers<textarea rows={3} maxLength={500} value={settings.payment_note||''} onChange={e=>change('payment_note',e.target.value)} placeholder="Example: Transfer the exact order amount and enter your order number in the transfer note."/></label>
   <p><strong>Privacy notice:</strong> These account details are public on your published storefront so customers can pay you. Never enter a PIN, OTP, password, card security code or online banking login.</p>
   <button className="pill-button" disabled={busy}>{busy?'Saving…':'Save payment instructions'}</button>
  </form>
  <p><Link to="/seller-dashboard">Back to seller dashboard ↗</Link></p>
 </main>;
}

import { useCallback,useEffect,useState } from 'react';
import { supabase } from '../../config/supabase';
type Item={id:string;kind:'order'|'message'|'affiliate';title:string;detail:string;created_at:string;href:string};
export function AdminActivityFeed(){
 const [items,setItems]=useState<Item[]>([]);const [busy,setBusy]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{if(!supabase){setBusy(false);setError('Supabase is not configured.');return;}setBusy(true);setError('');
 const [orders,messages,affiliates]=await Promise.all([
 supabase.from('orders').select('id,customer_name,customer_email,total,currency,status,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(8),
 supabase.from('contact_messages').select('id,name,subject,status,created_at').eq('status','new').order('created_at',{ascending:false}).limit(8),
 supabase.from('affiliates').select('id,display_name,email,status,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(8)
 ]);
 const errors=[orders,messages,affiliates].filter(x=>x.error);if(errors.length)setError('Some activity alerts could not load: '+errors.map(x=>x.error?.message).join(' · '));
 const next:Item[]=[
 ...(orders.data||[]).map(x=>({id:x.id,kind:'order' as const,title:'Payment review required',detail:(x.customer_name||x.customer_email||'Customer')+' · '+new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(Number(x.total||0))+' '+(x.currency||'PKR'),created_at:x.created_at,href:'#admin-orders'})),
 ...(messages.data||[]).map(x=>({id:x.id,kind:'message' as const,title:'New enquiry',detail:(x.name||'Visitor')+' · '+(x.subject||'No subject'),created_at:x.created_at,href:'#admin-inbox'})),
 ...(affiliates.data||[]).map(x=>({id:x.id,kind:'affiliate' as const,title:'Affiliate application pending',detail:(x.display_name||x.email||'Applicant'),created_at:x.created_at,href:'#admin-affiliates'}))
 ].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,12);
 setItems(next);setBusy(false);
 },[]);
 useEffect(()=>{void load()},[load]);
 return <section className="admin-module"><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h2>Notifications & action queue</h2><p>Live alerts generated from pending orders, new enquiries and affiliate applications. These are live database records, not fake sample notifications.</p></div><button type="button" className="small-button" onClick={()=>void load()} disabled={busy}>{busy?'Refreshing…':'Refresh alerts'}</button></div>{error&&<p role="alert">{error}</p>}{busy?<p>Loading activity…</p>:items.length?items.map(item=><a key={item.kind+item.id} href={item.href} className="order-card" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:14,color:'inherit',textDecoration:'none'}}><div><strong>{item.kind==='order'?'▣':item.kind==='message'?'✉':'♧'}　{item.title}</strong><p style={{margin:'5px 0'}}>{item.detail}</p><small>{new Date(item.created_at).toLocaleString()}</small></div><span className="small-button">Review →</span></a>):<div className="glass-card" style={{padding:18,borderRadius:14}}>You're all caught up. No pending actions were found.</div>}</section>;
}

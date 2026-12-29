import {useCallback,useEffect,useState} from 'react';
import {useParams} from 'react-router-dom';
import {supabase} from '../../config/supabase';

type NotificationRow={id:string;event_type:string;title:string;body:string;read_at:string|null;created_at:string;order_id:string|null};
export function SellerStoreNotificationInbox({storeId:providedStoreId}:{storeId?:string}){
 const routeParams=useParams<{storeId:string}>();
 const storeId=providedStoreId||routeParams.storeId;
 const [rows,setRows]=useState<NotificationRow[]>([]);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState<string|null>(null);
 const refresh=useCallback(async()=>{
  if(!supabase)return;
  try{
   let query=supabase.from('seller_store_notifications').select('id,event_type,title,body,read_at,created_at,order_id').order('created_at',{ascending:false}).limit(20);
   if(storeId)query=query.eq('store_id',storeId);
   const {data,error:queryError}=await query;
   if(queryError)throw queryError;
   setRows((data||[]) as NotificationRow[]);setError('');
  }catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}
 },[storeId]);
 useEffect(()=>{let active=true;void Promise.resolve().then(()=>{if(active)return refresh();});return()=>{active=false;};},[refresh]);
 async function markRead(id:string){
  if(!supabase)return;setBusy(id);setError('');
  try{const {error:updateError}=await supabase.from('seller_store_notifications').update({read_at:new Date().toISOString()}).eq('id',id);if(updateError)throw updateError;setRows(current=>current.map(row=>row.id===id?{...row,read_at:new Date().toISOString()}:row));}
  catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(null);}
 }
 const unread=rows.filter(row=>!row.read_at).length;
 return <section aria-label="Order notifications" style={{margin:'18px 0',padding:16,border:'1px solid var(--line,#e5d9ce)',borderRadius:14}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><h2 style={{fontSize:18,margin:0}}>Order notifications</h2><small>{unread} unread · latest 20</small></div>
  {error&&<p role="alert"><small>{error}</small></p>}
  {!rows.length&&!error&&<p><small>No order notifications yet.</small></p>}
  <div style={{display:'grid',gap:10,marginTop:12}}>
   {rows.map(row=><article key={row.id} style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',padding:'10px 0',borderTop:'1px solid var(--line,#e5d9ce)'}}>
    <div><p style={{margin:'0 0 4px',fontWeight:row.read_at?500:700}}>{!row.read_at&&<span aria-label="Unread">● </span>}{row.title}</p><p style={{margin:'0 0 4px'}}><small>{row.body}</small></p><small>{new Date(row.created_at).toLocaleString()}</small></div>
    {!row.read_at&&<button type="button" className="small-button" disabled={busy===row.id} onClick={()=>void markRead(row.id)}>{busy===row.id?'Saving…':'Mark read'}</button>}
   </article>)}
  </div>
 </section>;
}

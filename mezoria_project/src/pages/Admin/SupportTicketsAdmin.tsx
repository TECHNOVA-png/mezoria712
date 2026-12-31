import {useCallback,useEffect,useMemo,useState} from 'react';
import {supabase} from '../../config/supabase';

type Ticket={id:string;user_id:string;subject:string;category:string;status:string;priority:string;order_id:string|null;created_at:string;updated_at:string;last_message_at:string;sla_due_at:string|null;first_admin_response_at:string|null;resolved_at:string|null};
type Message={id:string;ticket_id:string;sender_id:string;sender_role:string;message:string;created_at:string};
const STATUSES=['open','in_progress','waiting_customer','resolved','closed'];
const PRIORITIES=['low','normal','high'];
const CATEGORIES=['general','order','payment','download','course','service','affiliate','other'];
const dateLabel=(value:string)=>new Date(value).toLocaleString();

export function SupportTicketsAdmin(){
 const [tickets,setTickets]=useState<Ticket[]>([]);
 const [messages,setMessages]=useState<Message[]>([]);
 const [selected,setSelected]=useState('');
 const [draft,setDraft]=useState('');
 const [status,setStatus]=useState('open');
 const [priority,setPriority]=useState('normal');
 const [statusFilter,setStatusFilter]=useState('all');
 const [priorityFilter,setPriorityFilter]=useState('all');
 const [categoryFilter,setCategoryFilter]=useState('all');
 const [search,setSearch]=useState('');
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const [loadingMessages,setLoadingMessages]=useState(false);
 const [loadingTickets,setLoadingTickets]=useState(true);
 const [updating,setUpdating]=useState(false);

 const load=useCallback(async()=>{
  if(!supabase){setError('Support service is not configured.');setLoadingTickets(false);return;}
  setLoadingTickets(true);
  try{
   const {data,error}=await supabase.from('support_tickets').select('id,user_id,subject,category,status,priority,order_id,created_at,updated_at,last_message_at,sla_due_at,first_admin_response_at,resolved_at').order('last_message_at',{ascending:false});
   if(error)throw error;
   setTickets((data||[]) as Ticket[]);
  }catch{setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setLoadingTickets(false);}
 },[]);
 const loadMessages=useCallback(async(id:string)=>{
  if(!supabase||!id)return;
  setLoadingMessages(true);
  try{
   const {data,error}=await supabase.from('support_messages').select('id,ticket_id,sender_id,sender_role,message,created_at').eq('ticket_id',id).order('created_at',{ascending:true});
   if(error)throw error;
   setMessages((data||[]) as Message[]);
  }catch{setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setLoadingMessages(false);}
 },[]);

 useEffect(()=>{void load()},[load]);
 useEffect(()=>{
  if(!supabase)return;
  const channel=supabase.channel('admin-support-live')
   .on('postgres_changes',{event:'*',schema:'public',table:'support_tickets'},()=>{void load()})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'support_messages'},payload=>{
    const row=payload.new as Message;
    if(row.ticket_id===selected)void loadMessages(row.ticket_id);
    void load();
   }).subscribe();
  return()=>{void supabase?.removeChannel(channel)};
 },[load,loadMessages,selected]);

 async function openTicket(ticket:Ticket){
  setSelected(ticket.id);setStatus(ticket.status);setPriority(ticket.priority);setError('');setNotice('');
  await loadMessages(ticket.id);
 }
 async function updateTicket(field:'status'|'priority',value:string){
  if(!supabase||!selected||updating)return;
  const allowed=field==='status'?STATUSES:PRIORITIES;
  if(!allowed.includes(value))return;
  const previous=field==='status'?status:priority;
  if(field==='status')setStatus(value);else setPriority(value);
  setUpdating(true);setError('');setNotice('');
  try{
   const {data,error}=await supabase.from('support_tickets').update({[field]:value,updated_at:new Date().toISOString()}).eq('id',selected).select('id').maybeSingle();
   if(error||!data)throw error||new Error('Ticket update was not confirmed.');
   setNotice(field==='status'?'Ticket status updated.':'Ticket priority updated.');
   await load();
  }catch(e){
   if(field==='status')setStatus(previous);else setPriority(previous);
   setError('The requested operation could not be completed. Please refresh and try again.');
  }finally{setUpdating(false);}
 }
 async function reply(){
  if(!supabase||!selected||!draft.trim())return;
  if(draft.trim().length>5000){setError('Reply must be 5,000 characters or fewer.');return;}
  setBusy(true);setError('');setNotice('');
  try{
   const {data:{user}}=await supabase.auth.getUser();
   if(!user)throw new Error('Admin session expired. Please sign in again.');
   const {error}=await supabase.from('support_messages').insert({ticket_id:selected,sender_id:user.id,sender_role:'admin',message:draft.trim()});
   if(error)throw error;
   setDraft('');setNotice('Reply sent to the ticket conversation.');
   await Promise.all([loadMessages(selected),load()]);
  }catch{setError('The requested operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 const filtered=useMemo(()=>{
  const term=search.trim().toLowerCase();
  return tickets.filter(ticket=>(statusFilter==='all'||ticket.status===statusFilter)&&(priorityFilter==='all'||ticket.priority===priorityFilter)&&(categoryFilter==='all'||ticket.category===categoryFilter)&&(!term||[ticket.subject,ticket.id,ticket.user_id,ticket.order_id||''].some(v=>v.toLowerCase().includes(term))));
 },[tickets,statusFilter,priorityFilter,categoryFilter,search]);
 const ticketAgeHours=(t:Ticket)=>Math.max(0,(Date.now()-new Date(t.created_at).getTime())/3600000);
 const overdue=(t:Ticket)=>!['resolved','closed'].includes(t.status)&&!!t.sla_due_at&&new Date(t.sla_due_at).getTime()<Date.now();
 const responseOverdue=(t:Ticket)=>!t.first_admin_response_at&&overdue(t);
 const counts={open:tickets.filter(t=>t.status==='open').length,active:tickets.filter(t=>['open','in_progress','waiting_customer'].includes(t.status)).length,high:tickets.filter(t=>t.priority==='high'&&!['resolved','closed'].includes(t.status)).length,resolved:tickets.filter(t=>['resolved','closed'].includes(t.status)).length,overdue:tickets.filter(overdue).length,responseOverdue:tickets.filter(responseOverdue).length};
 const avgHours=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
 const responseHours=tickets.filter(t=>t.first_admin_response_at).map(t=>(new Date(t.first_admin_response_at!).getTime()-new Date(t.created_at).getTime())/3600000).filter(n=>n>=0);
 const resolutionHours=tickets.filter(t=>t.resolved_at).map(t=>(new Date(t.resolved_at!).getTime()-new Date(t.created_at).getTime())/3600000).filter(n=>n>=0);
 const avgResponse=avgHours(responseHours),avgResolution=avgHours(resolutionHours);
 const selectedTicket=tickets.find(t=>t.id===selected);

 return <section className="admin-module admin-support-tickets" id="support-tickets-admin">
  <div className="admin-section-heading"><div><span className="blog-kicker">CUSTOMER CARE</span><h2>Support centre</h2><p>Manage ticket priority, customer conversations and resolution status from one queue.</p></div><button className="small-button" type="button" onClick={()=>void load()}>Refresh tickets</button></div>
  {error&&<p role="alert" className="notice">{error}</p>}{notice&&<p role="status" className="notice">{notice}</p>}
  <div className="admin-stats-grid">
   <article className="admin-stat-card"><span>Open tickets</span><strong>{counts.open}</strong></article>
   <article className="admin-stat-card"><span>Active queue</span><strong>{counts.active}</strong></article>
   <article className="admin-stat-card"><span>High priority</span><strong>{counts.high}</strong></article>
   <article className="admin-stat-card"><span>Resolved / closed</span><strong>{counts.resolved}</strong></article>
   <article className="admin-stat-card"><span>SLA breached</span><strong>{counts.overdue}</strong></article>
   <article className="admin-stat-card"><span>Awaiting first reply overdue</span><strong>{counts.responseOverdue}</strong></article>
   <article className="admin-stat-card"><span>Avg. first response</span><strong>{responseHours.length?avgResponse.toFixed(1)+'h':'—'}</strong></article>
   <article className="admin-stat-card"><span>Avg. resolution time</span><strong>{resolutionHours.length?avgResolution.toFixed(1)+'h':'—'}</strong></article>
  </div>
  <div className="form-grid">
   <label>Search subject, ticket, customer or order<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search support tickets…"/></label>
   <label>Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{STATUSES.map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
   <label>Priority<select value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="all">All priorities</option>{PRIORITIES.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   <label>Category<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{CATEGORIES.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
  </div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:16,alignItems:'start'}}>
   <div aria-label="Support ticket list">
    {loadingTickets&&<p aria-live="polite">Loading support tickets…</p>}
    {!loadingTickets&&filtered.map(ticket=><button key={ticket.id} type="button" className="order-card" style={{width:'100%',textAlign:'left',cursor:'pointer',border:selected===ticket.id?'1px solid #4B1024':undefined,display:'block'}} onClick={()=>void openTicket(ticket)}>
     <strong>{ticket.subject}</strong>
     <p>{ticket.category} · {ticket.priority} priority</p>
     <small>{ticket.status.replaceAll('_',' ')} · {ticket.user_id.slice(0,8)} · {dateLabel(ticket.last_message_at)}</small>
     <p><small>{Math.floor(ticketAgeHours(ticket))}h since opened · Due {ticket.sla_due_at?dateLabel(ticket.sla_due_at):'not set'} · {overdue(ticket)?'SLA BREACHED':ticket.first_admin_response_at?'First reply sent':'Awaiting first reply'}</small></p>
    </button>)}
    {!loadingTickets&&!filtered.length&&<p>No tickets match the selected filters.</p>}
   </div>
   <div>
    <h3>{selectedTicket?.subject||'Select a ticket'}</h3>
    {selectedTicket&&<>
     <p><small>Ticket {selectedTicket.id} · Customer {selectedTicket.user_id} · Created {dateLabel(selectedTicket.created_at)}</small></p>
     {selectedTicket.order_id&&<p><small>Related order: {selectedTicket.order_id}</small></p>}
     <div className="form-grid">
      <label>Ticket status<select value={status} disabled={updating} onChange={e=>void updateTicket('status',e.target.value)}>{STATUSES.map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
      <label>Priority<select value={priority} disabled={updating} onChange={e=>void updateTicket('priority',e.target.value)}>{PRIORITIES.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
     </div>
     <div style={{maxHeight:420,overflowY:'auto',padding:4}} aria-live="polite">
      {loadingMessages&&<p>Loading conversation…</p>}
      {messages.map(message=><article className="order-card" key={message.id}>
       <small>{message.sender_role==='admin'?'MÉZORIA support':'Customer'} · {dateLabel(message.created_at)}</small>
       <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message.message}</p>
      </article>)}
      {!loadingMessages&&!messages.length&&<p>No messages in this ticket yet.</p>}
     </div>
     <label>Reply to customer<textarea rows={4} maxLength={5000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a clear, helpful response…"/></label>
     <small>{draft.length}/5000 characters</small>
     <button className="pill-button" type="button" disabled={busy||!draft.trim()||!selected} onClick={()=>void reply()}>{busy?'Sending…':'Send reply'}</button>
    </>}
   </div>
  </div>
 </section>;
}

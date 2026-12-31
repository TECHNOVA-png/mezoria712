import {useCallback,useEffect,useState} from 'react';
import {supabase} from '../../config/supabase';
type Row={ticket_id:string;subject:string;category:string;status:string;priority:string;created_at:string;sla_due_at:string;first_admin_response_at:string|null;resolved_at:string|null;sla_breached:boolean;response_overdue:boolean;hours_to_due:number};
export function AdminSupportSlaReport(){
 const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all');
 const load=useCallback(async()=>{if(!supabase){setError('Support service is not configured.');setLoading(false);return;}setLoading(true);setError('');
  try{const {data,error}=await supabase.rpc('admin_get_support_sla_report');if(error)throw error;setRows((Array.isArray(data)?data:[]) as Row[]);}
  catch{setError('The support SLA report could not be loaded. Please refresh and try again.');}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const overdue=rows.filter(r=>r.sla_breached).length,response=rows.filter(r=>r.response_overdue).length;
 const visible=rows.filter(r=>filter==='all'||(filter==='overdue'&&r.sla_breached)||(filter==='response'&&r.response_overdue)||(filter==='due'&&!r.sla_breached&&r.hours_to_due<=4));
 return <section className="admin-module" id="support-sla-report"><div className="admin-section-heading"><div><span className="blog-kicker">SERVICE LEVEL MONITORING</span><h2>Support SLA & overdue cases</h2><p>Prioritise high-risk tickets and monitor first-response deadlines.</p></div><button className="small-button" type="button" disabled={loading} onClick={()=>void load()}>Refresh SLA</button></div>
 {error&&<p className="notice" role="alert">{error}</p>}
 <div className="admin-stats-grid"><article className="admin-stat-card"><span>Active tickets</span><strong>{rows.filter(r=>!['resolved','closed'].includes(r.status)).length}</strong></article><article className="admin-stat-card"><span>SLA breached</span><strong>{overdue}</strong></article><article className="admin-stat-card"><span>First response overdue</span><strong>{response}</strong></article><article className="admin-stat-card"><span>Due within 4 hours</span><strong>{rows.filter(r=>!r.sla_breached&&r.hours_to_due<=4).length}</strong></article></div>
 <label>Queue filter <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All active and recently resolved</option><option value="overdue">SLA breached</option><option value="response">Awaiting first response</option><option value="due">Due within 4 hours</option></select></label>
 {loading?<p>Loading SLA report…</p>:visible.length?visible.map(row=><article className="order-card" key={row.ticket_id}><div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><strong>{row.subject}</strong><span className="status-badge">{row.sla_breached?'SLA breached':row.response_overdue?'First response overdue':row.hours_to_due<=4?'Due soon':row.status}</span></div><p>{row.priority.toUpperCase()} · {row.category} · {row.status.replaceAll('_',' ')}</p><p>Deadline: {new Date(row.sla_due_at).toLocaleString()} · {row.hours_to_due<0?Math.abs(row.hours_to_due).toFixed(1)+'h overdue':row.hours_to_due.toFixed(1)+'h remaining'}</p><small>First admin response: {row.first_admin_response_at?new Date(row.first_admin_response_at).toLocaleString():'Not yet recorded'}</small><p><small>Ticket ID: {row.ticket_id}</small></p></article>):<p>No tickets match this SLA filter.</p>}
 <p><small>Default targets: high priority 4 hours, normal 24 hours, low 48 hours. These are internal monitoring targets, not a promise of guaranteed response time.</small></p></section>;
}

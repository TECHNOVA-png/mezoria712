import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225110000_seller_store_review_workflow.sql',import.meta.url),'utf8');
const checks=[
['review metadata columns added safely',/add column if not exists review_note[\s\S]*reviewed_at[\s\S]*reviewed_by/.test(sql)],
['review note capped',/char_length\(review_note\) <= 500/.test(sql)],
['submit RPC uses authenticated identity',/function public\.submit_seller_store_for_review[\s\S]*v_actor uuid := auth\.uid\(\)/.test(sql)],
['submit RPC locks store row',/from public\.seller_stores s[\s\S]*for update/.test(sql)],
['only canonical active owner can submit',/v_owner <> v_actor[\s\S]*m\.role = 'owner' and m\.is_active = true/.test(sql)],
['only draft stores can submit',/v_status <> 'draft'/.test(sql)],
['submission moves store to review',/status = 'in_review'/.test(sql)],
['submission records status event',/'from_status',v_status,'to_status','in_review'/.test(sql)],
['admin review RPC uses auth identity',/function public\.review_seller_store[\s\S]*v_actor uuid := auth\.uid\(\)/.test(sql)],
['admin authorization uses private helper',/private\.is_admin\(\)/.test(sql)],
['decision allowlist enforced',/p_decision not in \('approve','reject','suspend'\)/.test(sql)],
['approval only from review and publishes',/p_decision = 'approve'[\s\S]*v_old_status <> 'in_review'[\s\S]*v_new_status := 'published'/.test(sql)],
['rejection returns store to draft',/p_decision = 'reject'[\s\S]*v_new_status := 'draft'/.test(sql)],
['suspension only applies to published store',/v_old_status <> 'published'[\s\S]*v_new_status := 'suspended'/.test(sql)],
['review note length validated',/char_length\(v_note\) > 500/.test(sql)],
['review actor and timestamp recorded',/reviewed_at = pg_catalog\.now\(\), reviewed_by = v_actor/.test(sql)],
['all decisions create audit event',/'store_status_changed'[\s\S]*'decision',p_decision/.test(sql)],
['PUBLIC and anon execution revoked',/revoke all on function public\.submit_seller_store_for_review\(uuid\) from public,anon[\s\S]*revoke all on function public\.review_seller_store\(uuid,text,text\) from public,anon/.test(sql)],
['authenticated execute grants explicit',/grant execute on function public\.submit_seller_store_for_review\(uuid\) to authenticated[\s\S]*grant execute on function public\.review_seller_store\(uuid,text,text\) to authenticated/.test(sql)]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller review audit failed: '+name);
console.log('Seller store review workflow audit passed ('+checks.length+' assertions).');

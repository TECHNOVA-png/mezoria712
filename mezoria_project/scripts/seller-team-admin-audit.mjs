import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225090000_seller_team_member_admin.sql',import.meta.url),'utf8');
const checks=[
['role-change and removal RPCs exist',['change_seller_store_member_role','remove_seller_store_member'].every(x=>sql.includes('function public.'+x))],
['both functions are SECURITY DEFINER with empty search_path',(sql.match(/security definer\s+set search_path = ''/gi)||[]).length===2],
['caller identity is derived from auth.uid',(sql.match(/:= auth\.uid\(\)/g)||[]).length===2],
['null store/member and role inputs rejected',/p_store_id is null or p_member_user_id is null/.test(sql)&&/p_new_role is null/.test(sql)],
['owner role cannot be assigned',/p_new_role not in \('manager','catalog_editor','designer','analyst','support_readonly'\)/.test(sql)],
['only canonical store owner may change roles',/v_owner_user_id <> v_actor/.test(sql)&&/Only the active store owner can change member roles/.test(sql)],
['only canonical store owner may remove members',/Only the active store owner can remove members/.test(sql)],
['store row locked to serialize administration',(sql.match(/where s\.id = p_store_id and s\.status not in \('suspended','archived'\)\s+for update/g)||[]).length===2],
['owner cannot be changed or removed',(sql.match(/p_member_user_id = v_actor or p_member_user_id = v_owner_user_id/g)||[]).length===2],
['membership row locked before mutation',(sql.match(/and m\.is_active = true\s+for update/g)||[]).length===2],
['role change records before and after roles',/jsonb_build_object\('from_role',v_old_role,'to_role',p_new_role\)/.test(sql)],
['member removal is a soft deactivation',/set is_active = false/.test(sql)],
['audit events cover role change and removal',sql.includes("'member_role_changed'")&&sql.includes("'member_revoked'")],
['event constraint permits member role changes',/add constraint seller_store_events_event_type_check[\s\S]*'member_role_changed'/.test(sql)],
['PUBLIC and anon execute revoked',(sql.match(/revoke all on function public\./g)||[]).length===2],
['authenticated execute granted',(sql.match(/grant execute on function public\./g)||[]).length===2]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller team administration audit failed: '+name);
console.log('Seller team administration audit passed ('+checks.length+' assertions).');

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225080000_seller_invitation_workflows.sql',import.meta.url),'utf8');
const checks=[
['three RPCs exist',['create_seller_store_invitation','accept_seller_store_invitation','revoke_seller_store_invitation'].every(x=>sql.includes('function public.'+x))],
['caller identity from auth.uid',(sql.match(/:= auth\.uid\(\)/g)||[]).length===3],
['empty search_path for all SECURITY DEFINER RPCs',(sql.match(/security definer set search_path = ''/gi)||[]).length===3],
['SHA-256 hex digest required', (sql.match(/p_token_hash !~ '\^\[0-9a-f\]\{64\}\$'/g)||[]).length>=2],
['no raw token storage or argument',! /raw_token|p_token text/.test(sql)],
['email normalized',/lower\(btrim\(coalesce\(p_email/.test(sql)],
['owner role excluded',/p_role not in \('manager','catalog_editor','designer','analyst','support_readonly'\)/.test(sql)],
['expiry capped at seven days',/interval '7 days'/.test(sql)],
['only active owner or manager may invite',/v_actor_role not in \('owner','manager'\)/.test(sql)],
['manager cannot invite manager',/v_actor_role='manager' and p_role='manager'/.test(sql)],
['acceptance checks invited account email',/v_invitation\.email<>v_user_email/.test(sql)],
['acceptance locks invitation',/where i\.id=p_invitation_id for update/.test(sql)],
['acceptance rejects replay',/v_invitation\.status<>'pending'/.test(sql)],
['acceptance creates membership and consumes invite',/insert into public\.seller_store_memberships[\s\S]*update public\.seller_store_invitations set status='accepted'/.test(sql)],
['revocation permission is scoped',/v_actor_role='manager' and v_invitation\.created_by=v_actor/.test(sql)],
['event log covers all lifecycle actions',['member_invited','invitation_accepted','invitation_revoked'].every(x=>sql.includes("'"+x+"'"))],
['PUBLIC and anon execute revoked',(sql.match(/revoke all on function public\./g)||[]).length===3],
['authenticated execute granted',(sql.match(/grant execute on function public\./g)||[]).length===3]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller invitation audit failed: '+name);
console.log('Seller invitation workflow audit passed ('+checks.length+' assertions).');

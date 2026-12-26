import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225080000_seller_invitation_workflows.sql',import.meta.url),'utf8');
const foundation=readFileSync(new URL('../../supabase/migrations/20261225060000_seller_tenancy_schema_foundation.sql',import.meta.url),'utf8');
const checks=[
['three RPCs exist',['create_seller_store_invitation','accept_seller_store_invitation','revoke_seller_store_invitation'].every(x=>sql.includes('function public.'+x))],
['caller identity from auth.uid',(sql.match(/:= auth\.uid\(\)/g)||[]).length===3],
['empty search_path for all SECURITY DEFINER RPCs',(sql.match(/security definer set search_path = ''/gi)||[]).length===3],
['SHA-256 hex digest required',(sql.match(/p_token_hash !~ '\^\[0-9a-f\]\{64\}\$'/g)||[]).length>=2],
['no raw token storage or argument',!/raw_token|p_token text/.test(sql)],
['email normalized',/lower\(btrim\(coalesce\(p_email/.test(sql)],
['null and owner roles rejected',/p_role is null or p_role not in \('manager','catalog_editor','designer','analyst','support_readonly'\)/.test(sql)],
['expiry capped at seven days',/interval '7 days'/.test(sql)],
['only active owner or manager may invite',/v_actor_role not in \('owner','manager'\)/.test(sql)],
['manager cannot invite manager',/v_actor_role='manager' and p_role='manager'/.test(sql)],
['expired pending invite cleaned before replacement',/set status='expired'[\s\S]*expires_at<=pg_catalog\.now\(\)/.test(sql)],
['acceptance requires verified email',/v_email_confirmed_at is null/.test(sql)],
['acceptance checks invited account email',/v_invitation\.email<>v_user_email/.test(sql)],
['acceptance locks invitation',/where i\.id=p_invitation_id for update/.test(sql)],
['acceptance rejects replay',/v_invitation\.status<>'pending'/.test(sql)],
['acceptance checks store status',/v_store_status in \('suspended','archived'\)/.test(sql)],
['expired acceptance commits expired status',/set status='expired' where id=p_invitation_id;\s*return pg_catalog\.jsonb_build_object\('success',false,'error','invitation_expired'\)/.test(sql)],
['acceptance creates membership and consumes invite',/insert into public\.seller_store_memberships[\s\S]*update public\.seller_store_invitations set status='accepted'/.test(sql)],
['revocation permission is scoped',/v_actor_role='manager' and v_invitation\.created_by=v_actor/.test(sql)],
['event log covers all lifecycle actions',['member_invited','invitation_accepted','invitation_revoked'].every(x=>sql.includes("'"+x+"'"))],
['PUBLIC and anon execute revoked',(sql.match(/revoke all on function public\./g)||[]).length===3],
['authenticated execute granted',(sql.match(/grant execute on function public\./g)||[]).length===3],
['browser cannot select invitation token hashes',/grant select \(id, store_id, email, role, status, expires_at, created_by, accepted_by, accepted_at, created_at\)[\s\S]*on public\.seller_store_invitations to authenticated/.test(foundation)]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller invitation audit failed: '+name);
console.log('Seller invitation workflow audit passed ('+checks.length+' assertions).');

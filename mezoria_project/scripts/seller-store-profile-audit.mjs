import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225100000_seller_store_profile_settings.sql',import.meta.url),'utf8');
const checks=[
['profile RPC exists',sql.includes('function public.update_seller_store_profile')],
['SECURITY DEFINER uses empty search_path',/security definer\s+set search_path = ''/i.test(sql)],
['caller identity comes from auth.uid',/v_actor uuid := auth\.uid\(\)/.test(sql)],
['store id required',/p_store_id is null/.test(sql)],
['name is trimmed and length limited',/char_length\(v_name\) not between 2 and 80/.test(sql)],
['slug canonicalized to lowercase',/lower\(btrim\(coalesce\(p_slug/.test(sql)],
['slug format and length validated',/char_length\(v_slug\) not between 3 and 48[\s\S]*v_slug !~ '\^\[a-z0-9\]/.test(sql)],
['store row locked before update',/where s\.id = p_store_id[\s\S]*for update/.test(sql)],
['only canonical active owner can update',/v_owner_user_id <> v_actor[\s\S]*m\.role = 'owner' and m\.is_active = true/.test(sql)],
['suspended and archived stores blocked',/s\.status not in \('suspended','archived'\)/.test(sql)],
['updated timestamp refreshed',/updated_at = pg_catalog\.now\(\)/.test(sql)],
['slug change writes audit event',/if v_old_slug <> v_slug then[\s\S]*'slug_changed'/.test(sql)],
['old and new slugs included in event',/jsonb_build_object\('from_slug',v_old_slug,'to_slug',v_slug\)/.test(sql)],
['unique slug collision returned safely',/exception when unique_violation then[\s\S]*already in use/.test(sql)],
['PUBLIC and anon execute revoked',/revoke all on function public\.update_seller_store_profile\(uuid,text,text\) from public,anon/.test(sql)],
['authenticated execute granted',/grant execute on function public\.update_seller_store_profile\(uuid,text,text\) to authenticated/.test(sql)]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller profile audit failed: '+name);
console.log('Seller store profile audit passed ('+checks.length+' assertions).');

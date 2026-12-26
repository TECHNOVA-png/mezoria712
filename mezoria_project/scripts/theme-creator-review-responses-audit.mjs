import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const migration=fs.readFileSync(new URL('supabase/migrations/20261225240000_theme_creator_review_responses.sql',root),'utf8');
const portal=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/ThemeMarketplaceManagement.tsx',root),'utf8');
for(const [name,ok] of [
 ['creator response length is bounded',/char_length\(creator_response\)<=1000/.test(migration)],
 ['only owning publisher can respond to approved reviews',/t\.publisher_user_id=v_actor/.test(migration)&&/r\.status='approved'/.test(migration)],
 ['response text is validated and trimmed',/char_length\(btrim\(coalesce\(p_response,''\)\)\) not between 10 and 1000/.test(migration)],
 ['creator response is scoped through security-definer RPC',/security definer set search_path=''/i.test(migration)&&/respond_to_marketplace_theme_review/.test(migration)],
 ['creator portal loads reviews and provides response controls',/respond_to_marketplace_theme_review/.test(portal)&&/Your theme review responses/.test(portal)],
 ['creator response updates are auditable by actor and timestamp',/creator_responded_at/.test(migration)&&/creator_response_by/.test(migration)],
]){assert.ok(ok,name);console.log('PASS',name);}
console.log('Creator review response audit passed.');

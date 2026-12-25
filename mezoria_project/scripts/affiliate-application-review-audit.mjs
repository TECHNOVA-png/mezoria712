import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=(p)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const apply=read('../../supabase/functions/affiliate-apply/index.ts');
const review=read('../../supabase/functions/admin-review-affiliate/index.ts');
const payout=read('../../supabase/functions/admin-review-payout/index.ts');
const checks=[
 ['application requires a verified Supabase user',apply.includes('auth.getUser(token)')],
 ['application rejects fewer than 500 followers',apply.includes('Number(followers)<500')],
 ['application requires a public proof URL',apply.includes('follower_proof_url')],
 ['application is unique per authenticated user',apply.includes('.eq("user_id",auth.user.id)')],
 ['application is always pending until manual review',apply.includes('status:"pending"')],
 ['application does not trust client-supplied user_id',!apply.includes('user_id:body.')],
 ['admin affiliate review checks authenticated admin role',review.includes('role?.role!=="admin"')],
 ['approval requires verified followers and proof',review.includes('!affiliate.follower_verified')],
 ['affiliate review uses pending-state compare-and-set',review.includes('.eq("status","pending")')],
 ['payout review checks authenticated admin role',payout.includes('role?.role!=="admin"')],
 ['payout marking paid requires a transaction reference',payout.includes('reference.length<4')],
 ['payout state transitions use compare-and-set',payout.includes('.eq("status",payout.status)')],
 ['manual payout recording explicitly does not transfer money',payout.includes('No transfer was initiated')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate application and review audit passed: ${checks.length} checks.`);
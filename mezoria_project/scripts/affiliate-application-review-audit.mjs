import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=(p)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const apply=read('../../supabase/functions/affiliate-apply/index.ts');
const review=read('../../supabase/functions/admin-review-affiliate/index.ts');
const payout=read('../../supabase/functions/admin-review-payout/index.ts');
const idMigration=read('../../supabase/migrations/20261225587000_affiliate_public_id_generator.sql');
const usernameMigration=read('../../supabase/migrations/20261226140000_affiliate_official_username_prefix.sql');
const rulesMigration=read('../../supabase/migrations/20261226150000_affiliate_promotional_rules_acceptance.sql');
const platformMigration=read('../../supabase/migrations/20261226160000_affiliate_primary_social_platform.sql');
const adminPage=read('../../mezoria_project/src/pages/Admin/AffiliateAdmin.tsx');
const partnerPage=read('../../mezoria_project/src/pages/Affiliate/Affiliate.tsx');
const checks=[
 ['application requires a verified Supabase user',apply.includes('auth.getUser(token)')],
 ['affiliate landing page opens the actual application form directly and keeps it available during status errors',partnerPage.includes('applicationFormRef=useRef<HTMLFormElement|null>(null)') && partnerPage.includes('function openApplicationForm()') && partnerPage.includes('applicationFormRef.current') && partnerPage.includes('target.scrollIntoView({behavior:\'smooth\',block:\'start\'})') && partnerPage.includes('onClick={openApplicationForm}') && partnerPage.includes('ref={applicationFormRef}') && partnerPage.includes('id="affiliate-application-form"') && partnerPage.includes('{user&&!application&&<form') && partnerPage.includes('to="/login">Sign in to apply') && partnerPage.includes('href="#affiliate-status">View application') && partnerPage.includes('id="affiliate-status"')],
 ['affiliate landing page clearly displays 6% product/hoodie and 10% service commissions',partnerPage.includes('DIGITAL PRODUCTS & COURSES</span><strong>6% commission') && partnerPage.includes('QUALIFIED SERVICES</span><strong>10% commission') && partnerPage.includes('HOODIES</span><strong>6% commission')],
 ['application rejects fewer than 500 followers',apply.includes('Number(followers)<500')],
 ['application requires a public proof URL',apply.includes('follower_proof_url')],
 ['application records a primary social platform and matching profile URL',apply.includes('primary_platform:primaryPlatform') && apply.includes('primaryUrlKey[primaryPlatform]')],
 ['application is unique per authenticated user',apply.includes('.eq("user_id",auth.user.id)')],
 ['application is always pending until manual review',apply.includes('status:"pending"')],
 ['application defers payout destination collection until later partner setup',apply.includes('payout_method:null,payout_details:null') && !apply.includes('payout_method:body.') && !apply.includes('payout_details:body.')],
 ['application requires acceptance of the promotional rules',apply.includes('body.promotional_rules_accepted!==true') && apply.includes('promotional_rules_accepted_at:new Date().toISOString()')],
 ['application does not trust client-supplied user_id',!apply.includes('user_id:body.')],
 ['admin affiliate review checks authenticated admin role',review.includes('role?.role!=="admin"')],
 ['approval requires verified followers and proof',review.includes('!affiliate.follower_verified')],
 ['affiliate approval preserves a manually configured commission rate and defaults to 6% only when none is set',review.includes('follower_verified,user_id,commission_rate') && review.includes('commission_rate:affiliate.commission_rate==null?6:Number(affiliate.commission_rate)')],
 ['affiliate review uses pending-state compare-and-set',review.includes('.eq("status","pending")')],
 ['affiliate approval allocates a sequential public partner ID',review.includes('rpc("next_mezoria_affiliate_id")') && review.includes('public_id:publicId')],
 ['affiliate approval preserves the separately generated referral code',!review.includes('referral_code:publicId')],
 ['partners under 1,000 receive a sequential MÉZORIA promotional username',review.includes('Number(affiliate.follower_count)<1000') && review.includes('public_id:publicId')],
 ['partners with 1,000+ followers use their verified social account without a custom username',review.includes('Number(affiliate.follower_count)<1000') && review.includes('public_id:publicId') && review.includes('1,000+ use their verified social account')],
 ['partner ID generator uses a database sequence',idMigration.includes('create sequence if not exists public.mezoria_affiliate_id_seq')],
 ['partner ID generator is service-role-only',idMigration.includes('grant execute on function public.next_mezoria_affiliate_id() to service_role')],
 ['custom promotional usernames use the requested mezoria_official prefix',usernameMigration.includes("select 'mezoria_official'") && usernameMigration.includes('^mezoria_(?:affiliate|official)')],
 ['promotional rule acceptance is persisted in the affiliate record',rulesMigration.includes('promotional_rules_accepted_at timestamptz')],
 ['primary social platform is constrained to supported social networks',platformMigration.includes('affiliates_primary_platform_check') && platformMigration.includes("'Instagram','TikTok','YouTube','Pinterest','Facebook'")],
 ['payout review checks authenticated admin role',payout.includes('role?.role!=="admin"')],
 ['payout marking paid requires a transaction reference',payout.includes('reference.length<4')],
 ['payout state transitions use compare-and-set',payout.includes('.eq("status",payout.status)')],
 ['manual payout recording explicitly does not transfer money',payout.includes('No transfer was initiated')],
 ['service-only affiliate campaigns default to 10% and other campaigns default to 6%',adminPage.includes('eligible.length===1&&eligible[0]==="service"?10:6') && adminPage.includes('separate service-only campaign')],
 ['affiliate admin can search loaded partner records',adminPage.includes('Search affiliate partners') && adminPage.includes('partnerSearch.trim().toLowerCase()')],
 ['affiliate admin can filter by application status',adminPage.includes('Filter affiliate status') && adminPage.includes('partnerStatusFilter')],
 ['affiliate admin displays filtered versus loaded counts',adminPage.includes('{filteredPartners.length} of {rows.length} loaded')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Affiliate application and review audit passed: ${checks.length} checks.`);
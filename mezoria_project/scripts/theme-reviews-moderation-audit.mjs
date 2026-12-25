import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const migration=fs.readFileSync(new URL('supabase/migrations/20261225230000_theme_reviews_moderation.sql',root),'utf8');
const market=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/StudioPreview.tsx',root),'utf8');
const admin=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/ThemeMarketplaceManagement.tsx',root),'utf8');
const seller=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStorefrontEditor.tsx',root),'utf8');
const creator=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/ThemeMarketplaceManagement.tsx',root),'utf8');
for(const [name,ok] of [
 ['review rows are tenant- and theme-scoped with one review per store/user/theme',/unique\(theme_id,store_id,reviewer_user_id\)/.test(migration)&&/store_id uuid not null references public\.seller_stores/.test(migration)],
 ['review rating and text are bounded, including null rating rejection',/rating between 1 and 5/.test(migration)&&/p_rating is null or p_rating not between 1 and 5/.test(migration)&&/char_length\(review_body\) between 20 and 2000/.test(migration)],
 ['public review visibility is moderated and published-theme-only',/status='approved' and exists\(select 1 from public\.marketplace_themes/.test(migration)],
 ['reviewers and admins have scoped read access',/Reviewers read their own reviews/.test(migration)&&/Admins read all theme reviews/.test(migration)],
 ['review submission requires active owner/manager membership',/m\.role in\('owner','manager'\)/.test(migration)&&/m\.is_active/.test(migration)],
 ['review submission requires the theme to be currently installed and published',/seller_store_theme_installs/.test(migration)&&/i\.theme_id=p_theme_id/.test(migration)&&/v\.status='published'/.test(migration)],
 ['review submission does not claim paid purchase verification',/not a paid-purchase verification/.test(migration)],
 ['moderation is administrator-only and has explicit decisions',/private\.is_admin\(\)/.test(migration)&&/p_decision not in\('approve','reject','hide'\)/.test(migration)],
 ['marketplace offers search, category filters, sorting and pagination',/liveThemeSearch/.test(market)&&/liveThemeCategory/.test(market)&&/visibleLiveThemes\.length/.test(market)&&/liveThemeSort/.test(market)&&/pagedLiveThemes/.test(market)&&/liveThemePageSize=12/.test(market)],
 ['live theme catalogue remains published-only',/eq\('status','published'\)/.test(market)],
 ['approved review ratings and creator responses are shown on marketplace cards',/publicThemeReviews/.test(market)&&/average\.toFixed\(1\)/.test(market)&&/creator_response/.test(market)],
 ['administrator review queue supports status filters and refresh',/Seller theme reviews/.test(admin)&&/moderate_marketplace_theme_review/.test(admin)&&/Refresh reviews/.test(admin)],
 ['seller review form is limited to active theme and owner/manager roles',/submit_marketplace_theme_review/.test(seller)&&/\['owner','manager'\]\.includes\(role\)/.test(seller)&&/activeTheme\.theme_id/.test(seller)],
 ['seller review form validates text and reports pending moderation',/reviewTitle\.trim\(\)\.length<3/.test(seller)&&/reviewBody\.trim\(\)\.length<20/.test(seller)&&/submitted for moderation/.test(seller)],
 ['creator portal loads approved reviews and submits scoped responses',/Your theme review responses/.test(creator)&&/respond_to_marketplace_theme_review/.test(creator)&&/creatorReviews/.test(creator)],
]) {assert.ok(ok,name);console.log('PASS',name);}
console.log('Theme reviews and moderation audit passed.');

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225584000_seller_custom_domains.sql',import.meta.url),'utf8');
const edge=readFileSync(new URL('../../supabase/functions/verify-seller-store-domain/index.ts',import.meta.url),'utf8');
const resolver=readFileSync(new URL('../../supabase/functions/resolve-seller-store-domain/index.ts',import.meta.url),'utf8');
const host=readFileSync(new URL('../src/pages/Studio/CustomDomainHost.tsx',import.meta.url),'utf8');
const page=readFileSync(new URL('../src/pages/Studio/SellerDomainSettings.tsx',import.meta.url),'utf8');
const storefront=readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../../.github/workflows/mezoria-feature-build.yml',import.meta.url),'utf8');
const checks=[
 ['active domain claims are globally unique while removed claims can be reclaimed',migration.includes('create unique index if not exists seller_store_domains_domain_reserved_uidx')&&migration.includes("where status <> 'removed'")],
 ['domain claims are tenant scoped',/store_id uuid not null references public\.seller_stores/.test(migration)],
 ['only approved published stores can request domains',/v_status<>'published'/.test(migration)],
 ['request permission is limited to active owner or manager',/m\.role in \('owner','manager'\)/.test(migration)],
 ['custom domain claims have a bounded per-store limit',/v_count>=5/.test(migration)],
 ['platform domains and numeric IP literals cannot be claimed',migration.includes("v_domain like '%.mezoria.com'")&&migration.includes("v_domain ~ '^[0-9.]+$'")],
 ['DNS challenges are random and stored server-side',/verification_token text not null/.test(migration)&&/gen_random_uuid\(\)/.test(migration)],
 ['verification token is not selectable by browser roles',/grant select \(id,store_id,domain,status,is_primary,created_by,verified_at,activated_at,created_at,updated_at\)/.test(migration)&&!/grant select on public\.seller_store_domains to authenticated/.test(migration)],
 ['domain event constraint preserves existing storefront and product history events',migration.includes("'storefront_version_restored'")&&migration.includes("'storefront_draft_saved'")&&migration.includes("'storefront_published'")&&migration.includes("'product_draft_saved'")&&migration.includes("'product_published'")],
 ['custom domain rows are protected by RLS',/enable row level security/.test(migration)&&/private\.is_active_seller_store_member\(store_id\)/.test(migration)],
 ['domain request RPC requires authentication',/request_seller_store_domain[\s\S]*?auth\.uid\(\)/.test(migration)],
 ['domain challenge recovery is authenticated and membership-scoped',migration.includes('get_seller_store_domain_challenge')&&migration.includes("m.role in ('owner','manager')")&&migration.includes('grant execute on function public.get_seller_store_domain_challenge(uuid) to authenticated')],
 ['domain removal is owner-only',/remove_seller_store_domain[\s\S]*?m\.role='owner'/.test(migration)],
 ['only service role can activate verified domains',migration.includes("if coalesce(auth.role(),'')<>'service_role'")&&migration.includes('grant execute on function public.activate_seller_store_domain(uuid,boolean) to service_role')],
 ['verification endpoint authenticates the caller',/auth\.getUser\(token\)/.test(edge)],
 ['verification endpoint checks active store membership',/seller_store_memberships/.test(edge)&&/owner","manager/.test(edge)],
 ['verification checks DNS TXT using an external resolver',/cloudflare-dns\.com/.test(edge)&&/type:"TXT"/.test(edge)],
 ['verification only promotes pending claims through an atomic service RPC',edge.includes('domain.status!=="pending_verification"')&&edge.includes('mark_seller_store_domain_verified')&&migration.includes('grant execute on function public.mark_seller_store_domain_verified(uuid) to service_role')],
 ['verification never marks a domain live automatically',/host routing and SSL/.test(edge)&&!/status:"active"/.test(edge)],
 ['public host resolver maps active domains only',resolver.includes('.eq("status","active")')&&resolver.includes(".eq(\"status\",\"published\")")],
 ['public host resolver returns only a store slug',resolver.includes('matched:true,slug:store.slug')&&!resolver.includes('verification_token')],
 ['custom host wrapper resolves domain on page load',host.includes("resolve-seller-store-domain")&&host.includes("window.location.hostname")],
 ['platform deployment hosts keep the main MÉZORIA app',host.includes(".vercel.app")&&host.includes(".netlify.app")&&host.includes("mezoria.com")],
 ['custom host wrapper maps root, collection and page routes',host.includes("domainPage={page}")&&host.includes("domainCollectionSlug={collection}")],
 ['custom-domain checkout uses the seller checkout workflow',host.includes("parts[0]==='checkout'")&&host.includes('<SellerStoreBuyerCheckout storeSlug={slug}/>')&&storefront.includes("const checkoutPath=domainSlug?'/checkout':'/store/'+store.slug")],
 ['custom storefront navigation stays on the seller domain',storefront.includes("const storeBasePath=domainSlug?'':'/s/'+store.slug")&&storefront.includes("storeBasePath+'/collections/'")],
 ['seller domain page exposes DNS challenge details',/record_name/.test(page)&&/record_value/.test(page)],
 ['seller domain page can recheck and remove claims',/verify-seller-store-domain/.test(page)&&/remove_seller_store_domain/.test(page)],
 ['seller domain route is registered',/seller-dashboard\/:storeId\/domains/.test(app)],
 ['both custom-domain Edge Functions are type-checked in CI',workflow.includes('deno check supabase/functions/verify-seller-store-domain/index.ts')&&workflow.includes('deno check supabase/functions/resolve-seller-store-domain/index.ts')],
 ['seller dashboard links to domain settings',/Custom domain & DNS/.test(dashboard)],
];
for(const [name,passed] of checks)assert.equal(passed,true,'Seller custom-domain audit failed: '+name);
console.log('Seller custom-domain workflow audit passed ('+checks.length+' assertions).');

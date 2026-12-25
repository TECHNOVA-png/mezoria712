import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('../supabase/migrations/20261225584000_seller_custom_domains.sql');
const edge=read('../supabase/functions/admin-activate-seller-store-domain/index.ts');
const ui=read('src/pages/Admin/AdminSellerDomainReview.tsx');
const app=read('src/App.tsx');
const checks=[
 ['Domain activation RPC is service-role-only',/activate_seller_store_domain[\\s\\S]*?coalesce\\(auth\\.role\\(\\),'?'service_role'?'?\\)/i.test(migration)],
 ['Activation only accepts DNS-verified domains',/where id=p_domain_id and status='verified' for update/i.test(migration)],
 ['Edge endpoint authenticates the caller',/auth\\.getUser\\(token\\)/.test(edge)],
 ['Edge endpoint checks admin role',/role\\?\\.role!=="admin"/.test(edge)],
 ['Edge endpoint validates UUID domain ID',/domain_id[\\s\\S]*?\[0-9a-f\]\{8\}/i.test(edge)],
 ['Edge endpoint invokes activation RPC',/rpc\\("activate_seller_store_domain"/.test(edge)],
 ['UI lists only non-removed domains',/neq\\('status','removed'\\)/.test(ui)],
 ['UI offers verified-domain activation',/row\\.status==='verified'/.test(ui)&&/admin-activate-seller-store-domain/.test(ui)],
 ['UI warns routing and SSL must be provisioned',/routing and SSL/.test(ui)],
 ['Admin page mounts domain review workspace',/AdminSellerDomainReview/.test(app)&&/AdminSellerDomainReview\\/>/.test(app)],
];
let failed=0;for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+name);if(!ok)failed++;}
if(failed)process.exitCode=1;else console.log('Admin seller domain review audit passed ('+checks.length+' checks).');

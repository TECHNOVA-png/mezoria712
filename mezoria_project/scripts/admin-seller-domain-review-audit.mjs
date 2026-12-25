import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('../supabase/migrations/20261225584000_seller_custom_domains.sql');
const edge=read('../supabase/functions/admin-activate-seller-store-domain/index.ts');
const ui=read('src/pages/Admin/AdminSellerDomainReview.tsx');
const app=read('src/App.tsx');
const checks=[
 ['Activation RPC checks service_role',migration.includes("coalesce(auth.role(),'')<>'service_role'")],
 ['Activation RPC only selects verified domains',migration.includes("where id=p_domain_id and status='verified' for update")],
 ['Edge endpoint authenticates the caller',edge.includes('auth.getUser(token)')],
 ['Edge endpoint checks admin role',edge.includes('role?.role!=="admin"')],
 ['Edge endpoint validates domain UUID',edge.includes('domain_id')&&edge.includes('[0-9a-f]{8}')],
 ['Edge endpoint invokes activation RPC',edge.includes('rpc("activate_seller_store_domain"')],
 ['UI excludes removed domains',ui.includes("neq('status','removed')")],
 ['UI offers verified-domain activation',ui.includes("row.status==='verified'")&&ui.includes('admin-activate-seller-store-domain')],
 ['UI warns routing and SSL must be provisioned',ui.includes('routing and SSL')],
 ['Admin page mounts domain review workspace',app.includes('AdminSellerDomainReview')&&app.includes('<AdminSellerDomainReview/>')],
];
let failed=0;for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+name);if(!ok)failed++;}
if(failed)process.exitCode=1;else console.log('Admin seller domain review audit passed ('+checks.length+' checks).');

import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const lifecycle=read('../supabase/migrations/20261223180000_certificate_lifecycle_audit.sql');
const versioning=read('../supabase/migrations/20261223190000_versioned_course_certificate_reissue.sql');
const archive=read('../supabase/migrations/20261223200000_private_certificate_pdf_archive.sql');
const admin=read('src/pages/Admin/AdminCertificates.tsx');
const verify=read('src/pages/Certificate/CertificateVerification.tsx');
const reapply=read('../supabase/functions/reapply-course-certificate/index.ts');
const quiz=read('../supabase/functions/submit-course-quiz/index.ts');
const checks=[
 ['certificate event ledger is append-only',/before update or delete on public\.course_certificate_events/i.test(lifecycle)],
 ['event ledger reads are admin-only',/course_certificate_events_admin_read[\s\S]*private\.is_admin\(\)/i.test(lifecycle)],
 ['certificate identity is immutable',/prevent_course_certificate_identity_mutation[\s\S]*certificate identity is immutable/i.test(versioning)],
 ['one active certificate per enrollment',/course_certificates_one_active_per_enrollment[\s\S]*where status = 'issued'/i.test(versioning)],
 ['certificate reissue creates a new version',/certificate_version = v_previous\.certificate_version \+ 1/i.test(versioning)],
 ['issuance requires completed lessons',/all lessons must be completed first/i.test(versioning)],
 ['issuance requires passed published required quizzes',/all required quizzes must be passed first/i.test(versioning)],
 ['certificate PDF bucket is private and PDF-only',/values \('course-certificates', 'course-certificates', false, 5242880, array\['application\/pdf'\]\)/i.test(archive)],
 ['archive objects have learner and certificate scoped paths',/storage_path = user_id::text \|\| '\/' \|\| certificate_id::text \|\| '\.pdf'/i.test(archive)],
 ['admin centre reads certificate event history',/from\('course_certificate_events'\)/.test(admin)],
 ['admin centre uses guarded issue and revoke RPCs',/rpc\('admin_review_course_certificate'/i.test(admin)&&/rpc\('admin_revoke_course_certificate'/i.test(admin)],
 ['public verification validates the certificate code format',/\^MZ-CERT-\[A-F0-9\]\{12\}\$/.test(verify)]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS':'FAIL')+' '+label);if(!ok)failed++;}
if(failed)process.exitCode=1;

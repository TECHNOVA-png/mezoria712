import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");
const app = read("src/App.tsx");
const academyCheckout = read("src/pages/Academy/CourseCheckout.tsx");
const courseOrder = read("../supabase/functions/create-course-order/index.ts");
const storeOrder = read("../supabase/functions/create-order/index.ts");
const adminOrderReview = read("../supabase/functions/admin-review-order/index.ts");
const serviceEnquiries = read("src/pages/Dashboard/MyServiceEnquiries.tsx");
const certificateReapply = read("../supabase/functions/reapply-course-certificate/index.ts");
const certificateVerification = read("../supabase/functions/verify-course-certificate/index.ts");
const quizSubmit = read("../supabase/functions/submit-course-quiz/index.ts");
const quizManager = read("src/pages/Admin/CourseQuizManager.tsx");
const atomicQuizQuestion = read("../supabase/migrations/20261223170000_atomic_admin_quiz_question.sql");
const adminCertificates = read("src/pages/Admin/AdminCertificates.tsx");
const certificateAuditMigration = read("../supabase/migrations/20261223180000_certificate_lifecycle_audit.sql");
const versionedCertificateMigration = read("../supabase/migrations/20261223190000_versioned_course_certificate_reissue.sql");
const learning = read("src/pages/Dashboard/MyLearning.tsx");
const lessonResourceFunction = read("../supabase/functions/lesson-resource-url/index.ts");
const lessonProgressRpc = read("../supabase/migrations/20261223133000_secure_lesson_progress_rpc.sql");
const lessonProgressLockdown = read("../supabase/migrations/20261223160000_lock_down_lesson_progress_writes.sql");
const learnerProgressSummary = read("../supabase/migrations/20261223130000_learner_course_progress_summary.sql");
const paymentProofRpc = read("../supabase/migrations/20261223110000_atomic_payment_proof_submission.sql");
const paymentProofFunction = read("../supabase/functions/submit-payment-proof/index.ts");
const membershipLifecycle = read("../supabase/migrations/20261223113000_membership_lifecycle.sql");
const migrationReconciliation = read("../docs/supabase-forward-only-reconciliation-2026-12-23.md");
const aiTutorQuota = read("../supabase/migrations/20261223120000_ai_tutor_persistent_quota.sql");
const aiTutorFunction = read("../supabase/functions/mezoria-assistant/index.ts");
const certificate = read("src/pages/Certificate/CertificateVerification.tsx");
const certificatePdf = read("src/lib/certificatePdf.ts");
const certificateArchiveMigration = read("../supabase/migrations/20261223200000_private_certificate_pdf_archive.sql");
const certificateArchiveFunction = read("../supabase/functions/archive-course-certificate/index.ts");
const certificateStyles = read("src/index.css");
const affiliate = read("src/pages/Affiliate/Affiliate.tsx");
const inventory = read("src/pages/Admin/InventoryManager.tsx");
const support = read("src/pages/Dashboard/CustomerSupport.tsx");
const refundAdmin = read("src/pages/Admin/RefundRequestsAdmin.tsx");
const codAdmin = read("src/pages/Admin/CodReconciliation.tsx");
const recovery = read("src/pages/Admin/AffiliateRecoveryBalance.tsx");
const affiliateAdmin = read("src/pages/Admin/AffiliateAdmin.tsx");
const paymentAudit = read("src/pages/Admin/PaymentAuditLog.tsx");

const checks = [
  ["Customer payment proof validates file MIME types", app.includes("image/png") && app.includes("application/pdf")],
  ["Customer payment proof enforces a 10 MB limit", app.includes("10*1024*1024")],
  ["Academy payment proof validates file MIME types", academyCheckout.includes("image/webp") && academyCheckout.includes("application/pdf")],
  ["Academy payment proof enforces a 10 MB limit", academyCheckout.includes("10 * 1024 * 1024")],
  ["Certificate page uses the server verification function", certificate.includes("verify-course-certificate")],
  ["Lesson progress writes use the authenticated RPC", learning.includes("rpc('save_lesson_progress'") && !learning.includes(".from('lesson_progress').upsert") && !learning.includes(".from('lesson_progress').update")],
  ["Learner course summary view uses security invoker to preserve underlying RLS", learnerProgressSummary.includes("with (security_invoker = true)") && learnerProgressSummary.includes("where e.user_id = (select auth.uid()) or (select private.is_admin())")],
  ["Learner course summary view exposes only authenticated SELECT", learnerProgressSummary.includes("grant select on public.learner_course_progress to authenticated") && !learnerProgressSummary.includes("to anon")],
  ["Learner course summary calculates lesson, quiz and certificate eligibility", learnerProgressSummary.includes("completed_lessons") && learnerProgressSummary.includes("passed_required_quizzes") && learnerProgressSummary.includes("completion_eligible") && learnerProgressSummary.includes("certificate_code")],
  ["Lesson resource endpoint authenticates the bearer token with Supabase Auth", lessonResourceFunction.includes("auth.getUser(token)") && lessonResourceFunction.includes("if (authError || !user)")],
  ["Lesson resource endpoint permits only video, audio and resource asset selectors", lessonResourceFunction.includes('["video", "audio", "resource"].includes(kind)') && lessonResourceFunction.includes("lesson.video_url") && lessonResourceFunction.includes("lesson.audio_url") && lessonResourceFunction.includes("lesson.resource_path")],
  ["Private lesson assets require active enrollment unless explicitly marked preview", lessonResourceFunction.includes("if (!lesson.is_preview)") && lessonResourceFunction.includes('.eq("status", "active")') && lessonResourceFunction.includes("if (!enrollment)")],
  ["Lesson resource endpoint rejects external URLs, traversal, control characters, empty path segments and bucket-prefixed keys", lessonResourceFunction.includes("/^https?:\\/\\//i.test(objectPath)") && lessonResourceFunction.includes('objectPath.includes("..")') && lessonResourceFunction.includes("test(objectPath)") && lessonResourceFunction.includes('objectPath.split("/").some((segment) => !segment || segment === "." || segment === "..")') && lessonResourceFunction.includes('objectPath.startsWith("course-files/")')],
  ["Lesson resource endpoint signs only private course-files objects for ten minutes", lessonResourceFunction.includes('.from("course-files")') && lessonResourceFunction.includes("createSignedUrl(objectPath, 600)")],
  ["Lesson progress RPC derives user identity from auth.uid and requires active enrolment", lessonProgressRpc.includes("auth.uid()") && lessonProgressRpc.includes("e.status = 'active'")],
  ["Lesson progress completion cannot be reversed by later playback updates", lessonProgressRpc.includes("is_completed = public.lesson_progress.is_completed or excluded.is_completed")],
  ["Lesson progress accepts backward seeking while keeping completion monotonic", lessonProgressRpc.includes("last_position_seconds = excluded.last_position_seconds") && lessonProgressRpc.includes("is_completed = public.lesson_progress.is_completed or excluded.is_completed")],
  ["Lesson progress clamps playback offsets to 24 hours without duration integer overflow", lessonProgressRpc.includes("least(v_duration_minutes, 1440) * 60") && lessonProgressRpc.includes("least(p_last_position_seconds, 86400)")],
  ["Lesson progress RPC restricts execution to authenticated users", lessonProgressRpc.includes("revoke all on function public.save_lesson_progress") && lessonProgressRpc.includes("to authenticated")],
  ["Direct learner insert and update privileges are revoked for lesson progress", lessonProgressLockdown.includes("revoke insert, update on table public.lesson_progress from anon, authenticated")],
  ["Payment proof RPC derives identity from auth.uid and locks the customer's own order", paymentProofRpc.includes("auth.uid()") && paymentProofRpc.includes("where id = p_order_id and user_id = v_user_id") && paymentProofRpc.includes("for update")],
  ["Payment proof RPC validates customer-owned storage path and transaction reference", paymentProofRpc.includes("p_proof_path not like v_user_id::text || '/' || p_order_id::text || '/%'") && paymentProofRpc.includes("length(btrim(p_reference)) < 4")],
  ["Payment proof RPC requires one payment row and an eligible order state", paymentProofRpc.includes("if v_payment_count <> 1") && paymentProofRpc.includes("v_order.status not in ('pending','failed')")],
  ["Payment proof updates order, payment and audit log in one transaction", paymentProofRpc.includes("update public.orders") && paymentProofRpc.includes("update public.payments") && paymentProofRpc.includes("insert into public.payment_audit_log")],
  ["Payment proof audit source matches the allowed live event-source constraint", paymentProofRpc.includes("v_payment.id,'order','payment_proof_submitted'") && !paymentProofRpc.includes("v_payment.id,'customer','payment_proof_submitted'")],
  ["Payment proof RPC is executable only by authenticated users", paymentProofRpc.includes("revoke all on function public.submit_payment_proof_atomic") && paymentProofRpc.includes("to authenticated")],
  ["Payment proof Edge Function verifies user and private storage object before RPC", paymentProofFunction.includes("auth.getUser(token)") && paymentProofFunction.includes('.from("payment-proofs").list(folder') && paymentProofFunction.includes('rpc("submit_payment_proof_atomic"')],
  ["Payment proof Edge Function rejects unsafe object names and searches for the exact stored file", paymentProofFunction.includes('fileName.includes("\\\\")') && paymentProofFunction.includes("search: fileName") && paymentProofFunction.includes("file.name === fileName")],
  ["Payment proof Edge Function validates stored MIME type and enforces the 10 MB server-side limit", paymentProofFunction.includes("storedFile?.metadata?.mimetype") && paymentProofFunction.includes('!allowedTypes.has(storedMime || "")') && paymentProofFunction.includes("Number.isFinite(storedSize)") && paymentProofFunction.includes("storedSize > 10 * 1024 * 1024")],
  ["Payment proof Edge Function verifies downloaded bytes match the declared PNG/JPEG/WEBP/PDF signature", paymentProofFunction.includes('from("payment-proofs").download(proofPath)') && paymentProofFunction.includes("matchesProofSignature(proofBlob, storedMime || \"\")") && paymentProofFunction.includes('String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"') && paymentProofFunction.includes('new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"')],
  ["Membership expiry is idempotent and only expires active memberships past their end date", membershipLifecycle.includes("where status = 'active'") && membershipLifecycle.includes("ends_at <= p_as_of")],
  ["Membership expiry is service-role only", membershipLifecycle.includes("from public, anon, authenticated") && membershipLifecycle.includes("to service_role")],
  ["Membership renewal view exposes only upcoming active memberships to service role", membershipLifecycle.includes("where m.status = 'active'") && membershipLifecycle.includes("m.ends_at <= now() + interval '7 days'") && membershipLifecycle.includes("grant select on public.memberships_due_for_renewal to service_role")],
  ["Membership expiry rejects a null reference time and records each expiry in the audit log", membershipLifecycle.includes("if p_as_of is null") && membershipLifecycle.includes("insert into public.audit_logs") && membershipLifecycle.includes("'membership_expired'")],
  ["Membership expiry function pins its search path and excludes browser roles", membershipLifecycle.includes("security definer") && membershipLifecycle.includes("set search_path = public, pg_temp") && membershipLifecycle.includes("from public, anon, authenticated")],
  ["Migration reconciliation runbook blocks blind push and false applied-version marking", migrationReconciliation.includes("Do not run an unreviewed bulk") && migrationReconciliation.includes("Do not mark versions") && migrationReconciliation.includes("forward-only migration")],
  ["Migration reconciliation runbook enforces atomic payment RPC before Edge Function deployment", migrationReconciliation.includes("Deploying it before the RPC exists will break proof submissions") && migrationReconciliation.includes("install and verify the atomic RPC first")],
  ["AI Tutor quota stores only a SHA-256 subject hash and non-negative count", aiTutorQuota.includes("subject_hash ~ '^[0-9a-f]{64}$'") && aiTutorQuota.includes("request_count >= 0")],
  ["AI Tutor quota consumption is atomic and enforces the daily limit", aiTutorQuota.includes("on conflict (quota_row_date, subject_hash) do update") && aiTutorQuota.includes("where quota_row.request_count < p_daily_limit")],
  ["AI Tutor quota rejects a null reference timestamp before deriving the UTC quota date", aiTutorQuota.includes("if p_as_of is null") && aiTutorQuota.includes("v_date := (p_as_of at time zone 'UTC')::date")],
  ["AI Tutor quota is hidden from browser roles and service-role only", aiTutorQuota.includes("enable row level security") && aiTutorQuota.includes("revoke all on table public.ai_tutor_usage from public, anon, authenticated") && aiTutorQuota.includes("to service_role")],
  ["AI Tutor calls the persistent quota RPC using a server-side HMAC subject hash", aiTutorFunction.includes("crypto.subtle.sign") && aiTutorFunction.includes("consume_ai_tutor_quota") && aiTutorFunction.includes("new URL(supabaseUrl).origin") && aiTutorFunction.includes("p_daily_limit: 40")],
  ["AI Tutor quota identity uses a dedicated 32-character server secret, not the service-role key", aiTutorFunction.includes("AI_TUTOR_QUOTA_HMAC_SECRET") && aiTutorFunction.includes("quotaHmacSecret.length < 32") && aiTutorFunction.includes("encoder.encode(quotaHmacSecret)") && !aiTutorFunction.includes("encoder.encode(serviceRoleKey)")],
  ["AI Tutor quota retention removes only records older than 90 UTC days", aiTutorQuota.includes("function public.purge_ai_tutor_usage()") && aiTutorQuota.includes("quota_row_date < ((now() at time zone 'UTC')::date - 90)")],
  ["AI Tutor quota retention function is restricted to service role", aiTutorQuota.includes("revoke all on function public.purge_ai_tutor_usage() from public, anon, authenticated") && aiTutorQuota.includes("grant execute on function public.purge_ai_tutor_usage() to service_role")],
  ["Public certificate verification only accepts GET and validates certificate code format", certificateVerification.includes("req.method") && certificateVerification.includes("MZ-CERT-[A-F0-9]{12}")],
  ["Public certificate verification returns revocation date without exposing database errors", certificateVerification.includes("revoked_at") && certificateVerification.includes("data.revoked_at") && certificateVerification.includes("temporarily unavailable") && certificateVerification.includes("console.error")],
  ["Public certificate verification uses no-store and defensive response headers", certificateVerification.includes("Cache-Control") && certificateVerification.includes("no-store, max-age=0") && certificateVerification.includes("X-Content-Type-Options") && certificateVerification.includes("Referrer-Policy")],
  ["Certificate page distinguishes revoked from unknown records and suppresses invalid printouts", certificate.includes("Certificate revoked") && certificate.includes("Certificate not found") && certificate.includes("if (!record?.valid)") && certificate.includes("Download PDF") && certificate.includes("Print certificate")],
  ["Valid certificate records can be downloaded as a standalone generated PDF", certificate.includes("createCertificatePdf") && certificate.includes("Download PDF") && certificatePdf.includes("application/pdf") && certificatePdf.includes("MÉZORIA") && certificate.includes("if (!record?.valid)")],
  ["Certificate PDF archive uses a private bucket and learner-scoped archive table", certificateArchiveMigration.includes("public = false") && certificateArchiveMigration.includes("course_certificate_archives") && certificateArchiveMigration.includes("enable row level security") && certificateArchiveMigration.includes("(select auth.uid()) = user_id") && certificateArchiveMigration.includes("grant all on public.course_certificate_archives to service_role")],
  ["Certificate archive keeps browser storage access closed and limits PDFs to 5 MB", certificateArchiveMigration.includes("Intentionally no browser policies on storage.objects") && certificateArchiveMigration.includes("5242880") && certificateArchiveMigration.includes("application/pdf")],
  ["Certificate archive endpoint authenticates the learner and verifies certificate ownership and active status", certificateArchiveFunction.includes("auth.getUser(token)") && certificateArchiveFunction.includes('.eq("user_id", user.id)') && certificateArchiveFunction.includes('certificate.status !== "issued"')],
  ["Certificate archive validates PDF signature and size before service-role upload", certificateArchiveFunction.includes('file.type !== "application/pdf"') && certificateArchiveFunction.includes("file.size > MAX_PDF_BYTES") && certificateArchiveFunction.includes('signature !== "%PDF-"') && certificateArchiveFunction.includes('upsert: true')],
  ["Certificate archive rejects oversized request bodies before parsing multipart or JSON payloads", certificateArchiveFunction.includes("MAX_MULTIPART_BYTES") && certificateArchiveFunction.includes("MAX_JSON_BYTES") && certificateArchiveFunction.includes("readBoundedBody(req, MAX_MULTIPART_BYTES)") && certificateArchiveFunction.includes("readBoundedBody(req, MAX_JSON_BYTES)") && certificateArchiveFunction.includes("return reply({ error: \"The archive request is too large.\" }, 413)")],
  ["Certificate archive accepts only explicit multipart PDF uploads or JSON download requests", certificateArchiveFunction.includes("/^multipart\\/form-data(?:;|$)/i") && certificateArchiveFunction.includes("/^application\\/json(?:;|$)/i") && certificateArchiveFunction.includes("/^Bearer\\s+/i") && certificateArchiveFunction.includes("Unsupported form field") && certificateArchiveFunction.includes("form.getAll(\"file\").length !== 1") && certificateArchiveFunction.includes("download request cannot include a file")],
  ["Certificate archive validates the saved object path and recorded size before signing", certificateArchiveFunction.includes("archive.storage_path !== storagePath") && certificateArchiveFunction.includes("Number.isSafeInteger(Number(archive.file_size_bytes))") && certificateArchiveFunction.includes("Number(archive.file_size_bytes) > MAX_PDF_BYTES")],
  ["Certificate archive returns no-store signed URLs with a one-minute expiry", certificateArchiveFunction.includes("SIGNED_URL_TTL_SECONDS = 60") && certificateArchiveFunction.includes("createSignedUrl(archive.storage_path, SIGNED_URL_TTL_SECONDS") && certificateArchiveFunction.includes("expires_in: SIGNED_URL_TTL_SECONDS") && certificate.includes("archive-course-certificate") && certificate.includes("Download saved PDF")],
  ["Certificate archive UI resets saved-file state when the verified certificate or session changes", certificate.includes("setArchiveExists(false)") && certificate.includes("setIsSignedIn(false)") && certificate.includes("authError || !authData.user") && certificate.includes("Boolean(data?.success && data?.signed_url)")],
  ["Certificate archive rollout documentation blocks deployment before schema and ownership tests", read("../docs/ACADEMY-CERTIFICATE-PDF-ARCHIVE.md").includes("Do not deploy the Edge Function before the archive migration") && read("../docs/ACADEMY-CERTIFICATE-PDF-ARCHIVE.md").includes("two separate learner accounts") && read("../docs/ACADEMY-CERTIFICATE-PDF-ARCHIVE.md").includes("No live migration or Edge Function deployment")],
  ["Certificate reissue rollout documents the live overwrite/reactivation hazard", read("../docs/supabase-migration-preflight-2026-12-23.md").includes("ON CONFLICT (enrollment_id) DO UPDATE") && read("../docs/supabase-migration-preflight-2026-12-23.md").includes("Do not use the current approval RPC as a reissue mechanism")],
  ["Learner certificate history reads only the signed-in learner records and links only issued certificates", learning.includes("Certificate history") && learning.includes(".eq('user_id',userId)") && learning.includes("item.status==='issued'") && learning.includes("View verified certificate") && learning.includes("item.status==='revoked'")],
  ["Certificate page avoids sending referrer data to QR and verification requests", certificate.includes("referrerPolicy: 'no-referrer'") && certificate.includes('referrerPolicy="no-referrer"')],
  ["Certificate print stylesheet hides site chrome and uses landscape A4", certificateStyles.includes("@media print") && certificateStyles.includes("size:A4 landscape") && certificateStyles.includes(".site-header") && certificateStyles.includes(".site-footer")],
  ["Public certificate verification disables caching and reports revoked certificates as invalid", certificateVerification.includes("Cache-Control") && certificateVerification.includes("no-store, max-age=0") && certificateVerification.includes("const valid = data.status === \"issued\"") && certificateVerification.includes("revoked_at")],
  ["Affiliate dashboard uses the authenticated payout endpoint", affiliate.includes("affiliate-request-payout")],
  ["Affiliate dashboard reports authentication lookup failures", affiliate.includes("if (authError)") && affiliate.includes("Your sign-in status could not be verified.")],
  ["Affiliate application lookup failures are not treated as new applications", affiliate.includes("Your partner application could not be checked.") && affiliate.includes("user&&!application&&!statsError")],
  ["Affiliate dashboard shows application lookup loading state", affiliate.includes("Checking your partner application…")],
  ["Affiliate application enforces a whole-number minimum audience", affiliate.includes("Number.isSafeInteger(followerCount)") && affiliate.includes("followerCount<500")],
  ["Affiliate application requires public audience proof", affiliate.includes("Add a public profile or audience-proof URL.")],
  ["Affiliate application restricts profile links to HTTP and HTTPS", affiliate.includes("!['http:','https:'].includes(parsed.protocol)")],
  ["Affiliate application validates the service response before updating UI", affiliate.includes("!data?.application||typeof data.application!=='object'")],
  ["Affiliate admin distinguishes loading from an empty application list", read("src/pages/Admin/AffiliateAdmin.tsx").includes("Loading affiliate applications…") && read("src/pages/Admin/AffiliateAdmin.tsx").includes("!partnersLoading&&!partnersError&&rows.length")],
  ["Affiliate admin hides empty state when application query fails", read("src/pages/Admin/AffiliateAdmin.tsx").includes("!partnersLoading&&!partnersError&&<p>No affiliate applications yet.</p>") && read("src/pages/Admin/AffiliateAdmin.tsx").includes('role="alert"')],
  ["Affiliate admin offers retry after application query failure", read("src/pages/Admin/AffiliateAdmin.tsx").includes("Affiliate applications could not be loaded.") && read("src/pages/Admin/AffiliateAdmin.tsx").includes("onClick={()=>void load()")],
  ["Academy checkout forwards referral code to its order endpoint", academyCheckout.includes("referral_code: referralCode") && academyCheckout.includes("mezoria_referral_code")],
  ["Course order validates referral codes server-side", courseOrder.includes("referralCode") && courseOrder.includes("/^[a-zA-Z0-9_-]{3,64}$/")],
  ["Course order stores approved affiliate attribution for conversion review", courseOrder.includes("affiliate_id:affiliate.id") && courseOrder.includes("affiliate_referral_code:affiliate.referral_code") && courseOrder.includes("affiliate_commission_rate:Number(affiliate.commission_rate??10)")],
  ["Course orders exclude self-referrals", courseOrder.includes("found.user_id!==user.id")],
  ["Store orders persist approved affiliate attribution", storeOrder.includes("affiliate_id:affiliate.id") && storeOrder.includes("affiliate_referral_code:affiliate.referral_code") && storeOrder.includes("affiliate_commission_rate:Number(affiliate.commission_rate??10)")],
  ["Order review blocks self-referrals before recording commissions", adminOrderReview.includes("affiliate.user_id === order.user_id")],
  ["Order review records eligible affiliate conversions", adminOrderReview.includes("affiliate_conversions") && adminOrderReview.includes("eligibleSubtotal")],
  ["Order review creates commissions idempotently per conversion", adminOrderReview.includes("affiliate_commissions") && adminOrderReview.includes("conversion_id") && adminOrderReview.includes("23505")],
  ["Customer service enquiries subscribe to own project updates", serviceEnquiries.includes("postgres_changes") && serviceEnquiries.includes("user_id=eq.")],
  ["Certificate reapplication authenticates the learner session", certificateReapply.includes("auth.getUser(token)") && certificateReapply.includes("eq(\"user_id\", user.id)")],
  ["Quiz submission derives learner identity from the verified access token", quizSubmit.includes("auth.getUser(token)") && quizSubmit.includes("p_user_id: user.id")],
  ["Quiz submission validates payload shape and delegates grading to the protected RPC", quizSubmit.includes("Array.isArray(answers)") && quizSubmit.includes("admin.rpc(\"submit_course_quiz_for_user\"")],
  ["Admin quiz publishing verifies the selected quiz question count from the database instead of stale selected-question state", quizManager.includes("count:'exact',head:true") && quizManager.includes(".eq('quiz_id',q.id)") && quizManager.includes("Add at least one question to this quiz before publishing.")],
  ["Admin quiz creation validates whole-number pass marks and time limits", quizManager.includes("Number.isInteger(passingScore)") && quizManager.includes("passingScore>100") && quizManager.includes("Number.isInteger(timeLimit)") && quizManager.includes("timeLimit>240")],
  ["Admin quiz question creation validates bounded whole-number points", quizManager.includes("Number.isSafeInteger(pointValue)") && quizManager.includes("pointValue<1||pointValue>100")],
  ["Admin quiz question and answer key are created through one atomic RPC", quizManager.includes("rpc('admin_create_course_quiz_question'") && !quizManager.includes(".from('course_quiz_answer_keys').insert") && atomicQuizQuestion.includes("insert into public.course_quiz_questions") && atomicQuizQuestion.includes("insert into public.course_quiz_answer_keys")],
  ["Atomic quiz question RPC enforces admin access and authenticated-only execution", atomicQuizQuestion.includes("private.is_admin()") && atomicQuizQuestion.includes("revoke all on function public.admin_create_course_quiz_question") && atomicQuizQuestion.includes("to authenticated")],
  ["Atomic quiz question RPC validates options and correct-answer index before inserting", atomicQuizQuestion.includes("p_options is null or jsonb_typeof(p_options) is distinct from 'array'") && atomicQuizQuestion.includes("jsonb_array_length(p_options) < 2") && atomicQuizQuestion.includes("jsonb_array_length(p_options) > 8") && atomicQuizQuestion.includes("p_correct_option >= jsonb_array_length(p_options)") && atomicQuizQuestion.includes("jsonb_typeof(option_item.value) is distinct from 'string'")],
  ["Admin certificate approval and revocation use guarded database RPCs", adminCertificates.includes("admin_review_course_certificate") && adminCertificates.includes("admin_revoke_course_certificate") && adminCertificates.includes("r.status === 'pending'")],
  ["Admin certificate lists distinguish query failures from legitimate empty states", adminCertificates.includes("requestError ? <p>Request list is unavailable") && adminCertificates.includes("certificateError ? <p>Issued certificate list is unavailable") && adminCertificates.includes("Certificate requests could not be loaded") && adminCertificates.includes("Issued certificates could not be loaded")],
  ["Admin certificate summary metrics do not show stale counts after query failures", adminCertificates.includes("{requestError ? '—' : pendingCount}") && adminCertificates.includes("{certificateError ? '—' : issuedCount}")],
  ["Admin certificate request rows expose reviewer identity and review timestamp", adminCertificates.includes("reviewed_at,reviewed_by") && adminCertificates.includes("Reviewed {new Date(r.reviewed_at).toLocaleString()}")],
  ["Versioned certificate migration preserves old credentials and replaces one-per-enrollment uniqueness with version and active-only guards", versionedCertificateMigration.includes("certificate_version integer not null default 1") && versionedCertificateMigration.includes("drop constraint if exists course_certificates_enrollment_unique") && versionedCertificateMigration.includes("course_certificates_enrollment_version_unique") && versionedCertificateMigration.includes("where status = 'issued'")],
  ["Certificate identity fields cannot be mutated after issuance", versionedCertificateMigration.includes("prevent_course_certificate_identity_mutation") && versionedCertificateMigration.includes("Certificate identity is immutable") && versionedCertificateMigration.includes("course_certificates_identity_immutable")],
  ["Certificate reissue approval serializes on enrollment and preserves predecessor lineage", versionedCertificateMigration.includes("for update") && versionedCertificateMigration.includes("reissued_from_certificate_id") && versionedCertificateMigration.includes("certificate_version") && versionedCertificateMigration.includes("An active certificate already exists") && !versionedCertificateMigration.includes("on conflict(enrollment_id) do update")],
  ["Versioned certificate issue RPC retains eligibility checks and admin-only execution", versionedCertificateMigration.includes("private.is_admin()") && versionedCertificateMigration.includes("All lessons must be completed first") && versionedCertificateMigration.includes("All required quizzes must be passed first") && versionedCertificateMigration.includes("grant execute on function public.admin_review_course_certificate(uuid,text) to authenticated")],
  ["Reissued certificate insert is distinguished in immutable lifecycle event metadata", versionedCertificateMigration.includes("then 'certificate_issued' else 'certificate_reissued'") && versionedCertificateMigration.includes("'certificate_version', new.certificate_version") && versionedCertificateMigration.includes("'reissued_from_certificate_id', new.reissued_from_certificate_id")],
  ["Admin and learner certificate history display version lineage", adminCertificates.includes("certificate_version") && adminCertificates.includes("reissued_from_certificate_id") && learning.includes("certificate_version") && learning.includes("Reissued as a replacement")],
  ["Certificate lifecycle audit table is append-only for browser roles and admin-readable", certificateAuditMigration.includes("create table if not exists public.course_certificate_events") && certificateAuditMigration.includes("revoke all on public.course_certificate_events from public, anon, authenticated") && certificateAuditMigration.includes("grant select on public.course_certificate_events to authenticated") && certificateAuditMigration.includes("private.is_admin()") && certificateAuditMigration.includes("before update or delete on public.course_certificate_events") && certificateAuditMigration.includes("Certificate lifecycle events are immutable")],
  ["Certificate lifecycle events are captured by database triggers", certificateAuditMigration.includes("after insert or update on public.course_certificate_requests") && certificateAuditMigration.includes("after insert or update on public.course_certificates") && certificateAuditMigration.includes("security definer")],
  ["Certificate revocation stores actor and timestamp and reissue clears them", certificateAuditMigration.includes("new.revoked_at := now()") && certificateAuditMigration.includes("new.revoked_by := auth.uid()") && certificateAuditMigration.includes("new.revoked_at := null") && certificateAuditMigration.includes("new.revoked_by := null")],
  ["Admin certificate centre displays recent lifecycle events and revocation metadata", adminCertificates.includes("from('course_certificate_events')") && adminCertificates.includes("Recent certificate activity") && adminCertificates.includes("c.revoked_at") && adminCertificates.includes("c.revoked_by")],
  ["Certificate reapplication requires active enrolment and full lesson completion", certificateReapply.includes(".eq(\"status\", \"active\")") && certificateReapply.includes("lessons.some((lesson) => !completed.has(lesson.id))")],
  ["Certificate reapplication verifies all required quizzes", certificateReapply.includes(".eq(\"is_required\", true)") && certificateReapply.includes("quizzes.some((quiz) => !passed.has(quiz.id))")],
  ["Certificate reapplication only reopens rejected requests", certificateReapply.includes(".eq(\"status\", \"rejected\")") && certificateReapply.includes("status: \"pending\"")],
  ["Learner dashboard offers reapplication after rejection", learning.includes("reapply-course-certificate") && learning.includes("Reapply for certificate")],
  ["Store checkout forwards referral code to its order endpoint", app.includes("referral_code:referralCode") && app.includes("mezoria_referral_code")],
  ["Affiliate referral capture validates code format", app.includes("/^[a-zA-Z0-9_-]{3,64}$/")],
  ["Affiliate referral capture preserves first-touch attribution", app.includes("if(!localStorage.getItem('mezoria_referral_code'))")],
  ["Affiliate click tracking is deduplicated within the browser session", app.includes("sessionStorage.getItem(clickKey)") && app.includes("sessionStorage.setItem(clickKey,'1')")],
  ["Server click tracker enforces the same referral code length", read("../supabase/functions/affiliate-track-click/index.ts").includes("referralCode.length < 3") && read("../supabase/functions/affiliate-track-click/index.ts").includes("referralCode.length > 64")],
  ["Click tracker only records clicks and never issues commissions", read("../supabase/functions/affiliate-track-click/index.ts").includes(".eq(\"status\", \"approved\")") && !read("../supabase/functions/affiliate-track-click/index.ts").includes("affiliate_commissions")],
  ["Affiliate click tracker rejects oversized request bodies", read("../supabase/functions/affiliate-track-click/index.ts").includes("contentLength > 4096") && read("../supabase/functions/affiliate-track-click/index.ts").includes("413")],
  ["Affiliate click tracker requires JSON object payloads", read("../supabase/functions/affiliate-track-click/index.ts").includes('includes("application/json")') && read("../supabase/functions/affiliate-track-click/index.ts").includes("Array.isArray(body)")],
  ["Affiliate click tracker rejects unsafe landing paths", read("../supabase/functions/affiliate-track-click/index.ts").includes('!requestedPath.startsWith("//")') && read("../supabase/functions/affiliate-track-click/index.ts").includes("requestedPath")],
  ["Affiliate click tracking clears session dedupe after function errors", read("src/App.tsx").includes("if(error){releaseClickKey();") && read("src/App.tsx").includes(".catch(error=>{releaseClickKey();")],
  ["Affiliate click tracking does not mark clicks complete without Supabase", read("src/App.tsx").includes("if(!supabase)return;const releaseClickKey=")],
  ["Affiliate click dedupe separates UTM sources", read("src/App.tsx").includes("(params.get('utm_source')||'')")],
  ["Affiliate click dedupe separates UTM mediums", read("src/App.tsx").includes("(params.get('utm_medium')||'')")],
  ["Affiliate click dedupe retains campaign separation", read("src/App.tsx").includes("(params.get('utm_campaign')||'')")],
  ["Inventory manager uses stock quantity tracking", inventory.includes("stock_quantity")],
  ["Customer support uses atomic ticket creation", support.includes("create_support_ticket_with_message")],
  ["Admin refund queue uses audited refund RPC", refundAdmin.includes("admin_update_refund_request")],
  ["COD reconciliation requires cash reference", codAdmin.includes("transaction_reference")],
  ["COD action is hidden until delivery", codAdmin.includes("fulfilment_status==='delivered'")],
  ["Paid affiliate recovery ledger is visible to admins", affiliateAdmin.includes("<RecoveryBalance") && recovery.includes("affiliate_recovery_ledger")],
  ["Affiliate repayment requires an external reference", recovery.includes("p_reference") && recovery.includes("Confirm this repayment has actually been received")],
  ["Payment audit history is read-only", paymentAudit.includes("payment_audit_log") && !paymentAudit.includes(".update(") && !paymentAudit.includes(".delete(")],
  ["Affiliate dashboard displays net available payout balance", affiliate.includes("Available to request") && affiliate.includes("affiliate_payouts")],
  ["Financial audit panel includes affiliate payout events", paymentAudit.includes("affiliate_payout_id") && paymentAudit.includes("affiliate_payout")],
  ["Admin dashboard exposes payment audit history", app.includes("<PaymentAuditLog/>")],
  ["Dashboard exposes refund history", app.includes("refund-history")],
  ["Admin dashboard connects COD and refund panels", app.includes("<CodReconciliation/>") && app.includes("<RefundRequestsAdmin/>")],
];

for (const [name, passed] of checks) {
  console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
  assert.ok(passed, name);
}
console.log(`Security smoke checks passed: ${checks.length}/${checks.length}`);
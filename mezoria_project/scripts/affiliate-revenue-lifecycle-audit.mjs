import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('src/App.tsx');
const affiliatePage = read('src/pages/Affiliate/Affiliate.tsx');
const adminPage = read('src/pages/Admin/AffiliateAdmin.tsx');
const click = read('../supabase/functions/affiliate-track-click/index.ts');
const clickTracker = click;
const apply = read('../supabase/functions/affiliate-apply/index.ts');
const review = read('../supabase/functions/admin-review-affiliate/index.ts');
const createOrder = read('../supabase/functions/create-order/index.ts');
const courseOrder = read('../supabase/functions/create-course-order/index.ts');
const orderReview = read('../supabase/functions/admin-review-order/index.ts');
const commissionReview = read('../supabase/functions/admin-review-commission/index.ts');
const servicePayment = read('../supabase/functions/admin-record-affiliate-service-payment/index.ts');
const serviceRefund = read('../supabase/functions/admin-record-affiliate-service-refund/index.ts');
const serviceRefundMigration = read('../supabase/migrations/20261226330000_affiliate_service_refund_reconciliation.sql');
const serviceForm = read('src/pages/Services/Services.tsx');
const contactInbox = read('src/pages/Admin/ContactInbox.tsx');
const serviceAttribution = read('../supabase/migrations/20261226190000_affiliate_paid_service_conversions.sql');
const payoutDetails = read('../supabase/functions/affiliate-update-payout-details/index.ts');
const payout = read('../supabase/functions/affiliate-request-payout/index.ts');
const payoutRpc = read('../supabase/migrations/20261225550000_affiliate_atomic_payout_request.sql');
const payoutHold = read('../supabase/migrations/20261226130000_affiliate_fourteen_day_payout_hold.sql');
const campaigns = read('../supabase/migrations/20261226200000_affiliate_campaign_rules.sql');
const serviceCampaignSnapshot = read('../supabase/migrations/20261226210000_affiliate_service_campaign_snapshot.sql');
const serviceClickSession = read('../supabase/migrations/20261226260000_affiliate_service_click_session_verification.sql');
const commissionLedger = read('../supabase/migrations/20261226250000_affiliate_commission_ledger_and_order_reversals.sql');
const exactOrderReversal = read('../supabase/migrations/20261226310000_affiliate_order_reversal_exact_reservations.sql');
const codReconciliation = read('src/pages/Admin/CodReconciliation.tsx');
const payoutReversalGuard = read('../supabase/migrations/20261226270000_affiliate_payout_excludes_reversal_flags.sql');
const payoutReservations = read('../supabase/migrations/20261226280000_affiliate_payout_commission_reservations.sql');
const payoutLedger = read('../supabase/migrations/20261226290000_affiliate_payout_ledger_events.sql');
const payoutActorAudit = read('../supabase/migrations/20261226300000_affiliate_payout_review_actor_audit.sql');
const commissionReservationGuard = read('../supabase/migrations/20261226340000_affiliate_commission_reversal_reservation_guard.sql');
const commissionReversalRpc = read('../supabase/migrations/20261226350000_affiliate_commission_reversal_serialized_rpc.sql');
const payoutRejectRpc = read('../supabase/migrations/20261226320000_affiliate_payout_rejection_atomic.sql');
const payoutReview = read('../supabase/functions/admin-review-payout/index.ts');
const commissionAdminReview = read('../supabase/functions/admin-review-commission/index.ts');
const clickGuard = read('../supabase/migrations/20261226230000_affiliate_click_abuse_guard.sql');
const attributionSessions = read('../supabase/migrations/20261226240000_affiliate_click_attribution_sessions.sql');
const checks = [
 ['Referral landing captures a valid ref query parameter', /params.get\('ref'\)/.test(app) && /\^\[a-zA-Z0-9_-\]\{3,64\}\$/.test(app)],
 ['Referral code is persisted when browser storage is available', /localStorage.setItem\('mezoria_referral_code',code\)/.test(app)],
 ['Click tracking is deduplicated per session and landing context', /sessionStorage.getItem\(clickKey\)/.test(app) && /sessionStorage.setItem\(clickKey,'1'\)/.test(app)],
 ['Landing captures campaign code separately from UTM campaign analytics', app.includes("params.get('campaign')") && app.includes('mezoria_affiliate_campaign_code') && app.includes('campaign_code:campaignCode')],
 ['Admin-managed campaign rules enforce valid rates, dates and product categories', campaigns.includes('commission_rate > 0 and commission_rate <= 100') && campaigns.includes("array['digital','course','physical','service']") && campaigns.includes("status in ('active','paused','archived')")],
 ['Campaign rules and attribution are snapshotted on Shop, Academy and paid Service conversions', createOrder.includes('affiliate_campaign_id') && createOrder.includes('affiliate_campaign_eligible_types') && courseOrder.includes('affiliate_campaign_id') && orderReview.includes('campaign_id: order.metadata?.affiliate_campaign_id') && servicePayment.includes('campaign_id: enquiry.affiliate_campaign_id') && servicePayment.includes('This campaign does not include paid Services referrals.')],
 ['Paid service conversion verifies the original 30-day click session before creating commission', serviceForm.includes('affiliate_visitor_id:') && servicePayment.includes('affiliate_attributed_at') && servicePayment.includes('affiliate_referral_sessions') && serviceClickSession.includes('new.affiliate_attributed_at := now()')],
 ['Admin can create, pause, activate and archive campaigns', adminPage.includes('createCampaign') && adminPage.includes("setCampaignStatus(c.id,'paused')") && adminPage.includes("setCampaignStatus(c.id,'archived')")],
 ['Admin campaign creation validates scheduled start/end times and stores ISO timestamps', adminPage.includes('Campaign start date/time') && adminPage.includes('Campaign end date/time') && adminPage.includes('endsAt.getTime()<=startsAt.getTime()') && adminPage.includes('starts_at:startsAt.toISOString()')],
 ['Partner dashboard can select and share a campaign-specific referral link', affiliatePage.includes('activeCampaigns.map') && affiliatePage.includes("'&campaign='+encodeURIComponent(selectedCampaign)")],
 ['A new standard referral link clears a previously selected campaign code', app.includes("else localStorage.removeItem('mezoria_affiliate_campaign_code')")],
 ['Campaign commission snapshots are not retroactively recalculated', orderReview.includes('affiliate_campaign_eligible_types') && orderReview.includes('commission_rate: rate') && servicePayment.includes('commission_rate: rate') && servicePayment.includes('enquiry.affiliate_campaign_rate') && serviceCampaignSnapshot.includes('new.affiliate_campaign_rate := v_campaign.commission_rate') && orderReview.includes('existingCommission.commission_rate') && servicePayment.includes('existingCommission.commission_rate')],
 ['Click tracker accepts POST only and bounds actual request bytes', click.includes('req.method !== "POST"') && click.includes('new TextEncoder().encode(rawBody).byteLength > 4096')],
 ['Click tracker attributes only approved referral codes', click.includes('.eq("status", "approved")') && click.includes('if (!partner) return json({ tracked: false })')],
 ['Click tracker does not trust caller-supplied affiliate IDs', click.includes('.eq("referral_code", referralCode)') && !click.includes('body.affiliate_id')],
 ['Click abuse guard hashes anonymous visitor tokens and rate-limits duplicate visitors', click.includes('crypto.subtle.digest("SHA-256"') && click.includes('allow_affiliate_click') && clickGuard.includes("interval '30 minutes'") && clickGuard.includes('click_count < 10')],
 ['Referral attribution expires after 30 days for Shop and Academy checkout', app.includes('30*24*60*60*1000') && app.includes('campaign_code:campaignCode') && read('src/pages/Academy/CourseCheckout.tsx').includes('30 * 24 * 60 * 60 * 1000')],
 ['Verified referral session preserves first-touch campaign/rate snapshots while refreshing only expiry metadata', clickTracker.includes('ignoreDuplicates: true') && clickTracker.includes('first_clicked_at: new Date().toISOString()') && clickTracker.includes('last_clicked_at: new Date().toISOString()') && clickTracker.includes('.update({') && clickTracker.includes('campaign_rate: Number(campaignSnapshot.commission_rate)')],
 ['Shop and Academy server verify a real, unexpired click session before crediting referral', createOrder.includes('affiliate_referral_sessions') && createOrder.includes('visitorHash') && courseOrder.includes('affiliate_referral_sessions') && courseOrder.includes('visitorHash') && attributionSessions.includes("interval '30 days'" )],
 ['Application requires an authenticated user and 500+ audience', apply.includes('auth.getUser(token)') && apply.includes('Number(followers)<500')],
 ['Application is pending and user ID comes only from verified auth', apply.includes('status:"pending"') && apply.includes('user_id:auth.user.id')],
 ['Affiliate admin verifies audience before approval', review.includes('!affiliate.follower_verified') && review.includes('follower_verified')],
 ['Affiliate programme explains social-account tier and custom username tier', affiliatePage.includes('500–999 verified followers receive a custom MÉZORIA promotional username') && affiliatePage.includes('1,000+ verified followers may promote through their own social media account')],
 ['Approved partners below 1,000 followers receive a sequential custom username; 1,000+ partners use their own social account', /Number\(affiliate\.follower_count\)\s*<\s*1000/.test(review) && review.includes('next_mezoria_affiliate_id') && /publicId\s*:\s*string\s*\|\s*null\s*=\s*null/.test(review) && review.includes('public_id:publicId')],
 ['Affiliate applications do not collect payout destinations before eligibility', apply.includes('payout_method:null') && apply.includes('payout_details:null') && !/body\.payout_(method|details)/.test(apply)],
 ['Affiliate application form explains both promotional identity tiers and the mandatory brand tag', affiliatePage.includes('1,000+ verified followers may promote through their own social media account') && affiliatePage.includes('tag/mention MÉZORIA in every promotional video')],
 ['Partner terms disclose advertising, authenticity, fraud, content, privacy and payout conduct rules', ['Clearly disclose that links or codes are affiliate promotions','Do not buy fake followers','No self-referrals','paid ads or brand-keyword campaigns without written approval','Never request or share a customer\'s password'].every(term=>affiliatePage.includes(term))],
 ['Partner available balance excludes commissions still on the 14-day hold', affiliatePage.includes("['approved','payable'].includes(x.status)&&isPayoutEligible(x)")],
 ['Affiliate admin uses pending-state compare-and-set', review.includes('.eq("status","pending")')],
 ['Affiliate page activates referral link only after approval', affiliatePage.includes("application.status==='approved'") && affiliatePage.includes('Your referral link will be available after admin approval.')],
 ['General checkout passes saved referral code to order service', app.includes('referral_code:referralCode')],
 ['Course checkout passes saved referral code to course order service', read('src/pages/Academy/CourseCheckout.tsx').includes('referral_code: referralCode')],
 ['General checkout resolves referral against approved affiliate server-side', createOrder.includes('.eq("referral_code",referralCode)') && createOrder.includes('.eq("status","approved")')],
 ['Course checkout resolves referral against approved affiliate server-side', courseOrder.includes('.eq("referral_code", referralCode)') && courseOrder.includes('.eq("status", "approved")')],
 ['Self-referral is excluded from conversion attribution', orderReview.includes('affiliate.user_id === order.user_id')],
 ['Affiliate eligible subtotal includes verified digital, course and physical hoodie order lines', orderReview.includes('item.products?.[0]?.product_type === "physical"') && orderReview.includes('item.course_id') && orderReview.includes('Number(item.line_total || 0)')],
 ['Affiliate conversion is unique per order and duplicate-safe', orderReview.includes('.eq("order_id", orderId).maybeSingle()') && orderReview.includes('conversionInsertError.code !== "23505"')],
 ['Commission is based on saved rate and eligible subtotal', orderReview.includes('order.metadata?.affiliate_commission_rate ?? affiliate.commission_rate ?? 10') && orderReview.includes('Math.round(eligibleSubtotal * rate) / 100')],
 ['Commission insertion is duplicate-safe per conversion', orderReview.includes('.eq("conversion_id", conversion.id).maybeSingle()') && orderReview.includes('commissionInsertError.code !== "23505"')],
 ['Partner dashboard displays clicks, conversions, commission and payouts', ['affiliate_clicks','affiliate_conversions','affiliate_commissions','affiliate_payouts'].every(t => affiliatePage.includes("from('"+t+"')"))],
 ['Partner can export a CSV statement covering commissions, conversions, payouts and clicks with date/currency filters', affiliatePage.includes('downloadStatement') && ['commissions','conversions','payouts','clicks'].every(k => affiliatePage.includes("stats.find(x=>x.kind==='"+k+"')")) && affiliatePage.includes('mezoria-affiliate-statement.csv') && ['statementFrom','statementTo','statementCurrency','filterRows'].every(k=>affiliatePage.includes(k))],
 ['Affiliate CSV export neutralizes spreadsheet formula prefixes', affiliatePage.includes('protectedValue=/^\\s*[=+@-]/.test(raw)')],
 ['Payout request is submitted through server-side function', affiliatePage.includes("functions.invoke('affiliate-request-payout'")],
 ['Payout request creates a review-only request without initiating a transfer', payout.includes('request_affiliate_payout') && payoutRpc.includes("'requested'") && payoutRpc.includes('insert into public.affiliate_payouts') && !/transfer|banking provider|payment API/i.test(payout)],
 ['Database records a 14-day commission availability timestamp', payoutHold.includes("now() + interval '14 days'") && payoutHold.includes('available_at set not null')],
 ['Atomic payout RPC excludes commissions whose 14-day hold has not elapsed', payoutHold.includes('and c.available_at <= now()')],
 ['Partner dashboard labels held commissions and excludes them from payout balance', affiliatePage.includes('On 14-day hold') && affiliatePage.includes("['approved','payable'].includes(x.status)&&isPayoutEligible(x)")],
 ['Admin payout review requires transaction reference before marking paid', read('../supabase/functions/admin-review-payout/index.ts').includes('action==="mark_paid"&&(reference.length<4||reference.length>120)')],
 ['Admin UI provides application verification and approval/rejection', adminPage.includes("decide(p.id,'verify_followers')") && adminPage.includes("decide(p.id,'approved')") && adminPage.includes("decide(p.id,'rejected')")],
 ['Admin commission balances separate pending, held and payout-available amounts', adminPage.includes('available_at') && adminPage.includes('14-day hold') && adminPage.includes('Available')],
 ['Admin available commission balance subtracts exact active payout reservations, including paid payouts', adminPage.includes("from('affiliate_payout_commissions')") && adminPage.includes('activePayoutIds') && adminPage.includes('amount-reserved') && adminPage.includes('Reserved {(b as any).reserved.toFixed(2)}')],
 ['Payout-paid ledger event preserves the authenticated admin actor through the service-role update', payoutLedger.includes('coalesce(auth.uid(),new.reviewed_by)')],
 ['Commission approval message correctly explains the 14-day hold', commissionReview.includes('remains on the 14-day hold')],
 ['Service enquiry captures referral code but does not create a commission', serviceForm.includes('affiliate_referral_code:') && !serviceForm.includes('affiliate_commissions')],
 ['Service referral is resolved server-side to approved affiliates and excludes self-referrals', serviceAttribution.includes("status = 'approved'") && serviceAttribution.includes('new.affiliate_id := v_affiliate.id') && serviceAttribution.includes('v_affiliate.user_id <> auth.uid()') && serviceAttribution.includes('new.email')],
 ['Paid service conversion requires accepted proposal and verified payment references', servicePayment.includes('enquiry.project_stage !== "accepted"') && servicePayment.includes('body.payment_confirmed !== true') && servicePayment.includes('invoiceReference.length < 3') && servicePayment.includes('paymentReference.length < 4')],
 ['Admin inbox only offers service commission recording after acceptance and before paid status', contactInbox.includes("stage === 'accepted'") && contactInbox.includes('!row.service_paid_at') && contactInbox.includes('admin-record-affiliate-service-payment')],
 ['Service conversion is duplicate-safe and creates pending commission with a saved rate snapshot', servicePayment.includes('.eq("service_enquiry_id", enquiryId).maybeSingle()') && servicePayment.includes('commission_rate: rate, campaign_id: enquiry.affiliate_campaign_id || null, status: "pending"')],
 ['Service refund endpoint requires authenticated admin, confirmed refund, bounded reason/reference and invokes the atomic database RPC', serviceRefund.includes('auth.getUser(token)') && serviceRefund.includes('role?.role!=="admin"') && serviceRefund.includes('body.refund_confirmed!==true') && serviceRefund.includes('record_affiliate_service_refund') && serviceRefund.includes('reason.length<10')],
 ['Service refund endpoint correctly parses Bearer whitespace and rejects ASCII control characters in refund references', serviceRefund.includes('replace(/^Bearer\\s+/i') && serviceRefund.includes('/[\\u0000-\\u001f\\u007f]/')],
 ['Refund reference uniqueness is case-insensitive at the database level', serviceRefundMigration.includes('unique index if not exists affiliate_service_refunds_reference_ci_uidx') && serviceRefundMigration.includes('lower(refund_reference)')],
 ['Verified full service refunds are idempotent, reverse unpaid unreserved commissions and flag paid/reserved commissions for reconciliation', serviceRefundMigration.includes('unique(service_enquiry_id)') && serviceRefundMigration.includes('for update') && serviceRefundMigration.includes("set status='reversed'") && serviceRefundMigration.includes('reversal_required=true') && serviceRefundMigration.includes('affiliate_payout_commissions')],
 ['Admin service inbox offers refund recording only after verified payment and prevents duplicate refund submission', contactInbox.includes('recordAffiliateServiceRefund') && contactInbox.includes('!row.service_refunded_at') && contactInbox.includes('admin-record-affiliate-service-refund') && contactInbox.includes('Full refund recorded')],
 ['Payout destination endpoint parses Bearer tokens and blocks credential secrets', payoutDetails.includes('.replace(/^Bearer\\s+/i') && payoutDetails.includes('/\\b(password|passcode|otp|one.?time.?password|pin|cvv|cvc|security.?code|bank.?login)\\b/i')],
 ['Approved commissions can be reversed only before any payout is reserved for that partner/currency', commissionReview.includes('Only pending or approved, unpaid commissions can be reversed') && commissionReview.includes('from("affiliate_payout_commissions")') && commissionReview.includes('.eq("commission_id", commissionId)') && commissionReview.includes('No money was transferred.')],
 ['Admin can initiate reversal for pending and approved commission records', adminPage.includes("['pending','approved'].includes(c.status)") && adminPage.includes("reviewCommission(c.id,'reverse')")],
 ['Database prevents commission reversal racing with an active or paid payout reservation', commissionReservationGuard.includes('before update of status') && commissionReservationGuard.includes('on public.affiliate_commissions') && commissionReservationGuard.includes('pc.commission_id = old.id') && commissionReview.includes('reversalError.code === "P0001"') && commissionReview.includes('}, 409)')],
 ['Admin reversal RPC locks affiliate before commission, matching payout request lock order', commissionReversalRpc.includes('from public.affiliates a where a.id=v_affiliate_id for update') && commissionReversalRpc.includes('for update;') && commissionReversalRpc.includes('admin_reverse_affiliate_commission') && commissionReview.includes('admin.rpc("admin_reverse_affiliate_commission"')],
 ['Commission changes create an immutable actor/reason ledger', commissionLedger.includes('affiliate_commission_events') && commissionLedger.includes('log_affiliate_commission_event') && commissionLedger.includes('after insert or update')],
 ['Order refund/cancellation automatically reverses unpaid commissions', exactOrderReversal.includes("new.status not in ('cancelled','refunded')") && exactOrderReversal.includes("then 'reversed'")],
 ['Order refunds flag only commissions reserved in that exact payout, not unrelated partner/currency payouts', exactOrderReversal.includes('pc.commission_id = c.id') && exactOrderReversal.includes('join public.affiliate_payouts p on p.id = pc.payout_id') && !exactOrderReversal.includes('p.affiliate_id = c.affiliate_id') && !exactOrderReversal.includes('p.currency = c.currency')],
 ['Paid or exactly payout-reserved commissions are flagged for reconciliation instead of silently reversed', exactOrderReversal.includes('reversal_required') && exactOrderReversal.includes('pc.commission_id = c.id') && exactOrderReversal.includes("p.status in ('requested','approved','paid')")],
 ['COD commissions are recorded only after delivery and confirmed courier cash remittance', codReconciliation.includes("row.fulfilment_status === 'delivered'") && codReconciliation.includes('Confirm the courier has actually remitted this COD amount') && orderReview.includes('order.fulfilment_status !== "delivered"') && orderReview.includes('recordAffiliateConversion()')],
 ['Payout RPC excludes reversal-flagged commissions from new payout requests', payoutReversalGuard.includes('c.reversal_required = false') && affiliatePage.includes('!row.reversal_required')],
 ['Payouts reserve exact commission rows and backfill legacy paid/requested batches FIFO', payoutReservations.includes('affiliate_payout_commissions') && payoutReservations.includes('grant all on public.affiliate_payout_commissions to service_role') && payoutReservations.includes('running_end-amount as running_start') && payoutReservations.includes('for update of c')],
 ['Legacy payout backfill never allocates a commission created after its payout request', payoutReservations.includes('c.created_at<=p.created_at') && payoutReservations.includes('c.available_at<=p.created_at') && payoutReservations.includes('Never assign a payout to commission earned after that payout was created') && payoutReservations.includes('14-day hold had elapsed then')],
 ['Payout cannot be marked paid unless reserved commission amount/currency reconcile and no reversal is flagged', payoutReview.includes('reservedTotal-Number(payout.amount)') && payoutReview.includes('row.currency!==payout.currency') && payoutReview.includes('reversal_required')],
 ['Database blocks payout settlement unless exact reservations reconcile and no commission is reversal-flagged', payoutReservations.includes('guard_affiliate_payout_paid') && payoutReservations.includes('before update of status on public.affiliate_payouts') && payoutReservations.includes('v_reserved_total is distinct from round(new.amount,2)')],
 ['Admin commission reversal checks only the exact commission reservation, not unrelated partner payouts', commissionAdminReview.includes('from("affiliate_payout_commissions")') && commissionAdminReview.includes('.eq("commission_id", commissionId)') && !commissionAdminReview.includes('payoutLookupError')],
 ['Rejected payout atomically updates status and releases exact commission reservations with an admin-attributed ledger event', payoutReview.includes('admin.rpc("reject_affiliate_payout"') && payoutRejectRpc.includes('for update') && payoutRejectRpc.includes("set status = 'rejected'") && payoutRejectRpc.includes('delete from public.affiliate_payout_commissions') && payoutRejectRpc.includes('coalesce(auth.uid(),v_actor)') && payoutRejectRpc.includes('to service_role')],
 ['Commission ledger records payout reservation, release and paid events', payoutLedger.includes("'payout_reserved'") && payoutLedger.includes("'payout_released'") && payoutLedger.includes("'payout_paid'") && payoutLedger.includes('affiliate_payout_commission_ledger_after_write') && payoutLedger.includes('affiliate_payout_paid_ledger_after_update')],
 ['Payout review stores the authenticated admin actor and ledger events attribute paid/released events to that actor', payoutActorAudit.includes('reviewed_by uuid references auth.users(id)') && payoutActorAudit.includes('coalesce(auth.uid(),new.reviewed_by)') && read('../supabase/functions/admin-review-payout/index.ts').includes('reviewed_by:auth.user.id')],
 ['Admin and partner dashboards surface payout reversal flags', adminPage.includes('reversal_required') && adminPage.includes('Reversal review') && affiliatePage.includes('reversal_required')],
 ['Partner dashboard displays append-only commission ledger events', affiliatePage.includes("from('affiliate_commission_events')") && affiliatePage.includes('Audit trail') && affiliatePage.includes('event_type.replaceAll')],
];
let passed=0;
for (const [label,ok] of checks) { try { assert.ok(ok,label); passed++; console.log('PASS '+label); } catch { console.error('FAIL '+label); process.exitCode=1; } }
console.log('Affiliate revenue lifecycle audit: '+passed+'/'+checks.length+' checks passed.');
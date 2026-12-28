import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const source = fs.readFileSync(path.join(root, "../supabase/functions/admin-review-commission/index.ts"), "utf8");
const orderReview = fs.readFileSync(path.join(root, "../supabase/functions/admin-review-order/index.ts"), "utf8");
const reviewMigration = fs.readFileSync(path.join(root, "../supabase/migrations/20261226170000_affiliate_commission_review_audit.sql"), "utf8");
const adminPage = fs.readFileSync(path.join(root, "src/pages/Admin/AffiliateAdmin.tsx"), "utf8");
const adminOrdersUi = fs.readFileSync(path.join(root, "src/App.tsx"), "utf8");
const partnerPage = fs.readFileSync(path.join(root, "src/pages/Affiliate/Affiliate.tsx"), "utf8");
const partnerRules = fs.readFileSync(path.join(root, "../docs/MEZORIA-AFFILIATE-PARTNER-RULES.md"), "utf8");
const checks = [
  ["POST-only commission endpoint", /req\.method !== "POST"/.test(source)],
  ["shared strict CORS wrapper", /withCors\(async \(req: Request\)/.test(source)],
  ["validates user session", /auth\.getUser\(token\)/.test(source)],
  ["checks admin role server-side", /from\("user_roles"\)[\s\S]*role\?\.role !== "admin"/.test(source)],
  ["bounds actual request bytes", /size \+= value\.byteLength[\s\S]{0,100}size > MAX_BODY_BYTES/.test(source)],
  ["validates UUID and action", /commission_id[\s\S]{0,500}approve[\s\S]{0,80}reverse/.test(source)],
  ["uses server-side service key", /SUPABASE_SERVICE_ROLE_KEY/.test(source)],
  ["approval is limited to pending commissions and reversal is limited to pending or approved unpaid commissions", source.includes('action === "approve" && commission.status !== "pending"') && source.includes('["pending", "approved"].includes(commission.status)') && source.includes('from("affiliate_payout_commissions")') && source.includes('.eq("commission_id", commissionId)')],
  ["reversal requires a bounded partner-visible reason", /action === "reverse"[\s\S]{0,180}reason\.length < 10[\s\S]{0,100}reason\.length > 500/.test(source)],
  ["commission review records admin actor and review timestamp", source.includes("reviewed_by: auth.user.id") && source.includes("reviewed_at: new Date().toISOString()")],
  ["commission reversal reason is stored in a constrained column", reviewMigration.includes("partner_visible_reason text") && reviewMigration.includes("between 10 and 500")],
  ["admin UI captures a reason before reversal", adminPage.includes("Enter the reason the partner will see")],
  ["partner dashboard displays the recorded reversal reason", partnerPage.includes("partner_visible_reason")],
  ["compare-and-set prevents concurrent review using the previously read status", source.includes('.eq("status", commission.status)') && source.includes("maybeSingle()")],
  ["reuses conversions only after verifying affiliate, amount, currency and approved state",
    orderReview.includes("conversion.affiliate_id !== affiliate.id") &&
    orderReview.includes("Number(conversion.amount) !== eligibleSubtotal") &&
    orderReview.includes("String(conversion.currency) !== currency") &&
    orderReview.includes('conversion.status !== "approved"')],
  ["reuses commissions only after verifying affiliate, amount, currency and payable state",
    orderReview.includes("existingCommission.affiliate_id !== affiliate.id") &&
    orderReview.includes("Number(existingCommission.amount) !== commissionAmount") &&
    orderReview.includes("String(existingCommission.currency) !== currency") &&
    orderReview.includes('!["pending", "approved", "paid"].includes(existingCommission.status)')],
  ["a concurrent commission insert conflict reloads and validates the winning ledger row", orderReview.includes("racedCommission") && orderReview.includes("racedLookupError") && orderReview.includes("racedCommission.reversal_required === true") && orderReview.includes("existingCommission.reversal_required === true")],
  ["paid-order retry can reconcile an affiliate commission after payment finalization", orderReview.indexOf("const recordAffiliateConversion") < orderReview.indexOf("if (order.status === \"paid\" && currentPayment.status === \"approved\"") && orderReview.includes("affiliate_reconciliation_required") && orderReview.includes("affiliate_warning")],
  ["admin order queue exposes a retry action for already-paid orders", adminOrdersUi.includes("Reconcile paid order") && adminOrdersUi.includes("o.status==='paid'")],

  ["admin affiliate available balance matches the approved-only payout RPC", adminPage.includes("if(c.status==='approved'&&!c.reversal_required)") && !adminPage.includes("c.status==='payable'")],
  ["verified paid hoodie orders are included in eligible affiliate commission", orderReview.includes('"physical"') && orderReview.includes('["digital", "physical", "course"].includes(type)')],
  ["COD hoodie commission waits for delivery and confirmed cash collection", orderReview.includes('order.fulfilment_status !== "delivered"') && orderReview.includes('body.payment_confirmed !== true') && orderReview.includes('recordAffiliateConversion()')],
  ["published partner rules match verified hoodie commission behaviour", partnerRules.includes("Eligible MÉZORIA physical hoodie orders are included") && partnerRules.includes("commission is created only after delivery is confirmed") && !partnerRules.includes("Physical hoodie orders are excluded")],
  ["does not initiate money transfer", /No money was transferred/.test(source)],
];
for (const [label, passed] of checks) {
  assert.ok(passed, label);
  console.log("PASS", label);
}
console.log(`Affiliate commission review audit passed: ${checks.length} checks.`);

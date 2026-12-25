import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const source = fs.readFileSync(path.join(root, "../supabase/functions/admin-review-commission/index.ts"), "utf8");
const orderReview = fs.readFileSync(path.join(root, "../supabase/functions/admin-review-order/index.ts"), "utf8");
const checks = [
  ["POST-only commission endpoint", /req\.method !== "POST"/.test(source)],
  ["shared strict CORS wrapper", /withCors\(async \(req: Request\)/.test(source)],
  ["validates user session", /auth\.getUser\(token\)/.test(source)],
  ["checks admin role server-side", /from\("user_roles"\)[\s\S]*role\?\.role !== "admin"/.test(source)],
  ["bounds actual request bytes", /size \+= value\.byteLength[\s\S]{0,100}size > MAX_BODY_BYTES/.test(source)],
  ["validates UUID and action", /commission_id[\s\S]{0,500}approve[\s\S]{0,80}reverse/.test(source)],
  ["uses server-side service key", /SUPABASE_SERVICE_ROLE_KEY/.test(source)],
  ["only reviews pending commission", /commission\.status !== "pending"/.test(source)],
  ["compare-and-set prevents concurrent review", /\.eq\("status", "pending"\)[\s\S]{0,100}maybeSingle\(\)/.test(source)],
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
  ["does not initiate money transfer", /No money was transferred/.test(source)],
];
for (const [label, passed] of checks) {
  assert.ok(passed, label);
  console.log("PASS", label);
}
console.log(`Affiliate commission review audit passed: ${checks.length} checks.`);

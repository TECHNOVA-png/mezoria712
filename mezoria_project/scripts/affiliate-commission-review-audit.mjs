import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const source = fs.readFileSync(path.join(root, "../supabase/functions/admin-review-commission/index.ts"), "utf8");
const checks = [
  ["POST-only endpoint", /req\.method !== "POST"/],
  ["shared strict CORS wrapper", /withCors\(async \(req: Request\)/],
  ["requires bearer token", /authorization[\s\S]{0,120}Bearer/],
  ["validates user session", /auth\.getUser\(token\)/],
  ["checks admin role server-side", /from\("user_roles"\)[\s\S]*role\?\.role !== "admin"/],
  ["bounds actual request bytes", /size \+= value\.byteLength[\s\S]{0,100}size > MAX_BODY_BYTES/],
  ["validates UUID and action", /commission_id[\s\S]{0,500}approve[\s\S]{0,80}reverse/],
  ["uses server-side service key", /SUPABASE_SERVICE_ROLE_KEY/],
  ["only reviews pending commission", /commission\.status !== "pending"/],
  ["compare-and-set prevents concurrent review", /\.eq\("status", "pending"\)[\s\S]{0,100}maybeSingle\(\)/],
  ["reuses conversions only after verifying affiliate, amount, currency and approved state", /conversion\\.affiliate_id !== affiliate\\.id[\\s\\S]*Number\\(conversion\\.amount\\) !== eligibleSubtotal[\\s\\S]*conversion\\.currency[\\s\\S]*conversion\\.status !== "approved"/],\n  ["reuses commissions only after verifying affiliate, amount, currency and payable state", /existingCommission\\.affiliate_id !== affiliate\\.id[\\s\\S]*Number\\(existingCommission\\.amount\\) !== commissionAmount[\\s\\S]*existingCommission\\.currency[\\s\\S]*!\\["pending", "approved", "paid"\\]\\.includes\\(existingCommission\\.status\\)/],\n  ["does not initiate money transfer", /No money was transferred/],
];
for (const [label, pattern] of checks) {
  assert.match(source, pattern, label);
  console.log("PASS", label);
}
console.log(`Affiliate commission review audit passed: ${checks.length} checks.`);

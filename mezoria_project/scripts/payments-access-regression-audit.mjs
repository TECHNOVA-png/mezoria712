import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");
const migration = read("../supabase/migrations/20261224320000_payments_authenticated_column_least_privilege.sql");
const customerOrders = read("src/pages/Dashboard/CustomerOrders.tsx");
const paymentAudit = read("src/pages/Admin/PaymentAuditLog.tsx");
const codReconciliation = read("src/pages/Admin/CodReconciliation.tsx");
const paymentProof = read("../supabase/functions/submit-payment-proof/index.ts");
const adminReview = read("../supabase/functions/admin-review-order/index.ts");

const checks = [
  ["Authenticated table-level payment privileges are revoked", /revoke all on table public\\.payments from public, anon, authenticated/i.test(migration)],
  ["Browser role receives SELECT only on the explicit safe payment columns", /grant select \\([\\s\\S]*?id,[\\s\\S]*?order_id,[\\s\\S]*?provider,[\\s\\S]*?status,[\\s\\S]*?amount,[\\s\\S]*?currency,[\\s\\S]*?provider_payment_id,[\\s\\S]*?created_at[\\s\\S]*?\\) on table public\\.payments to authenticated/i.test(migration)],
  ["Migration does not grant browser payment writes or raw_event access", !/grant (?:insert|update|delete|all)[\\s\\S]*?public\\.payments[\\s\\S]*?to authenticated/i.test(migration) && !/raw_event/i.test(migration)],
  ["Customer order history requests only safe nested payment fields", customerOrders.includes("payments(id,status,provider,amount,currency,created_at)") && !customerOrders.includes("raw_event")],
  ["Admin payment monitor requests only safe nested payment fields", paymentAudit.includes("payments(id,provider,status,amount,currency,provider_payment_id,created_at)") && !paymentAudit.includes("raw_event")],
  ["COD reconciliation requests only payment status", /payments\\(status\\)/.test(codReconciliation)],
  ["Payment proof writes use the service-side RPC, not browser table mutations", paymentProof.includes('admin.rpc("submit_payment_proof_atomic"') && !paymentProof.includes('.from("payments").insert(') && !paymentProof.includes('.from("payments").update(')],
  ["Admin payment review uses the service-role client for payment mutations", adminReview.includes("createClient(url, serviceRoleKey)") && adminReview.includes('.from("payments")')],
];

let passed = 0;
for (const [name, ok] of checks) {
  assert.ok(ok, name);
  passed += 1;
  process.stdout.write("PASS " + name + "\\n");
}
process.stdout.write(`Payment access regression audit: ${passed}/${checks.length} checks passed.\\n`);

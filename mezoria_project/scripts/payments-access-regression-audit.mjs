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

const safeColumns = ["id", "order_id", "provider", "status", "amount", "currency", "provider_payment_id", "created_at"];
const grantStart = migration.indexOf("grant select (");
const grantEnd = migration.indexOf(") on table public.payments to authenticated");
const grantedColumns = grantStart >= 0 && grantEnd > grantStart
  ? migration.slice(grantStart, grantEnd).replace("grant select (", "").split(",").map((value) => value.trim())
  : [];

const checks = [
  ["Authenticated table-level payment privileges are revoked", migration.includes("revoke all on table public.payments from public, anon, authenticated")],
  ["Separate raw_event column privileges are explicitly revoked", migration.includes("revoke all privileges (raw_event) on table public.payments from public, anon, authenticated")],
  ["Browser role receives SELECT only on the explicit safe payment columns", grantStart >= 0 && grantEnd > grantStart && safeColumns.every((column) => grantedColumns.includes(column)) && grantedColumns.length === safeColumns.length],
  ["Migration does not grant browser payment writes or raw_event access", !migration.includes("grant insert") && !migration.includes("grant update") && !migration.includes("grant delete") && !migration.includes("grant select (raw_event")],
  ["Customer order history requests only safe nested payment fields", customerOrders.includes("payments(id,status,provider,amount,currency,created_at)") && !customerOrders.includes("raw_event")],
  ["Admin payment monitor requests only safe nested payment fields", paymentAudit.includes("payments(id,provider,status,amount,currency,provider_payment_id,created_at)") && !paymentAudit.includes("raw_event")],
  ["COD reconciliation requests only payment status", codReconciliation.includes("payments(status)")],
  ["Payment proof writes use the service-side RPC, not browser table mutations", paymentProof.includes('admin.rpc("submit_payment_proof_atomic"') && !paymentProof.includes('.from("payments").insert(') && !paymentProof.includes('.from("payments").update(')],
  ["Admin payment review uses the service-role client for payment access", adminReview.includes('const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")') && adminReview.includes("const admin = createClient(url, service)") && adminReview.includes('.from("payments")')],
];

let passed = 0;
for (const [name, ok] of checks) {
  assert.ok(ok, name);
  passed += 1;
  process.stdout.write("PASS " + name + "\n");
}
process.stdout.write("Payment access regression audit: " + passed + "/" + checks.length + " checks passed.\n");

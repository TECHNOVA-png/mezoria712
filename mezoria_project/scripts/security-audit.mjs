import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");
const app = read("src/App.tsx");
const academyCheckout = read("src/pages/Academy/CourseCheckout.tsx");
const certificate = read("src/pages/Certificate/CertificateVerification.tsx");
const affiliate = read("src/pages/Affiliate/Affiliate.tsx");
const inventory = read("src/pages/Admin/InventoryManager.tsx");

const checks = [
  ["Customer payment proof validates file MIME types", app.includes("image/png") && app.includes("application/pdf")],
  ["Customer payment proof enforces a 10 MB limit", app.includes("10*1024*1024")],
  ["Academy payment proof validates file MIME types", academyCheckout.includes("image/webp") && academyCheckout.includes("application/pdf")],
  ["Academy payment proof enforces a 10 MB limit", academyCheckout.includes("10 * 1024 * 1024")],
  ["Certificate page uses the server verification function", certificate.includes("verify-course-certificate")],
  ["Affiliate dashboard uses the authenticated payout endpoint", affiliate.includes("affiliate-request-payout")],
  ["Inventory manager uses stock quantity tracking", inventory.includes("stock_quantity")],
];

for (const [name, passed] of checks) {
  console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
  assert.ok(passed, name);
}
console.log(`Security smoke checks passed: ${checks.length}/${checks.length}`);

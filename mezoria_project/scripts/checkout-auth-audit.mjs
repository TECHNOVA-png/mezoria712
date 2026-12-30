import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const app = readFileSync("src/App.tsx", "utf8");
const academy = readFileSync("src/pages/Academy/CourseCheckout.tsx", "utf8");

const checks = [
  ["main checkout tolerates blocked browser storage", app.includes("let referralCode='',campaignCode='',visitorId='';try{visitorId=window.localStorage.getItem('mezoria_affiliate_visitor_id')") && app.includes("catch{/* Checkout remains available when browser storage is blocked. */}")],
  ["currency settings request handles rejected queries safely", app.includes("void (async()=>{try{const {data,error}=await supabase.from('site_settings').select('value').eq('key','currency_settings')") && app.includes("catch{/* Keep the safe default exchange rate when settings are unavailable. */}")],
  ["main checkout rejects empty and oversized payment proofs", /file\.size<=0\|\|file\.size>10\*1024\*1024/.test(app)],
  ["main checkout never displays raw backend order errors", app.includes("We could not confirm checkout. Check My Orders before retrying") && !app.includes("setMsg(e.message||'Could not create order.')")],
  ["main payment-proof submission uses safe user-facing errors", app.includes("We could not confirm your payment proof submission.") && !app.includes("setMsg(e.message||'Could not submit payment proof.')")],
  ["admin product editor does not display raw backend errors", app.includes("The product could not be saved. Please review the details and try again.") && !app.includes("setMsg(e.message||'Could not save product.')")],
  ["main checkout limits transaction references", /maxLength=\{120\} autoComplete="off"/.test(app)],
  ["academy checkout tolerates blocked browser storage", academy.includes("let referralCode = '', campaignCode = '', visitorId = '';") && academy.includes("try {\n        visitorId = window.localStorage.getItem('mezoria_affiliate_visitor_id')") && academy.includes("Private browsing or storage restrictions: continue without referral attribution.")],
  ["academy checkout rejects empty and oversized payment proofs", /file\.size <= 0 \|\| file\.size > maxProofBytes/.test(academy)],
  ["academy checkout restricts payment proof MIME types", /const allowedProofTypes = \['image\/png', 'image\/jpeg', 'image\/webp', 'application\/pdf'\]/.test(academy)],
  ["academy proof file input resets after capturing the selected File", academy.includes("const selected = e.target.files?.[0] || null;") && academy.includes("e.target.value = '';")],
  ["academy checkout caps transaction references", /maxLength=\{120\}/.test(academy)],
  ["academy course loading always clears its loading state", /finally \{\s*if \(active\) setLoading\(false\);\s*\}/.test(academy)],
  ["academy proof upload is cleaned up if submission never starts", academy.includes("let uploadedPath: string | null = null;") && academy.includes("uploadedPath && !submissionRequestStarted") && academy.includes("remove([uploadedPath])")],
  ["academy proof upload is retained when submission outcome is uncertain", academy.includes("submissionRequestStarted = true;") && academy.includes("outcome is uncertain")],
  ["academy proof upload is only marked committed after successful function response", academy.indexOf("if (error || data?.error)") < academy.indexOf("uploadedPath = null;")],
  ["academy proof cleanup failures cannot interrupt checkout error handling", academy.includes("try {\n          const cleanup = await client.storage.from('payment-proofs').remove([uploadedPath]);") && academy.includes("} catch {\n          console.warn('Could not clean up an unsubmitted academy payment proof upload.');") && !academy.includes("cleanupError")],
  ["auth page enforces an eight-character password minimum", /minLength=\{8\} required value=\{password\}/.test(app)],
  ["auth page always resets its submitting state", /finally \{\s*setBusy\(false\);\s*\}/.test(app)],
];

for (const [name, passed] of checks) {
  assert.ok(passed, "Checkout/auth regression check failed: " + name);
  console.log("PASS " + name);
}
console.log("Checkout/auth regression audit passed: " + checks.length + "/" + checks.length + " checks.");

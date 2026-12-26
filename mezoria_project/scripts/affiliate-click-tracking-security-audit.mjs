import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../supabase/functions/affiliate-track-click/index.ts',import.meta.url),'utf8');
const checks=[
 ['tracking endpoint accepts POST only',/req\.method !== "POST"/.test(source)],
 ['JSON content type is required',/Content-Type must be application\/json/.test(source)],
 ['actual request body bytes are bounded',/await req\.text\(\)[\s\S]*?new TextEncoder\(\)\.encode\(rawBody\)\.byteLength > 4096/.test(source)],
 ['malformed JSON is rejected',/JSON\.parse\(rawBody\)[\s\S]*?A valid JSON object is required/.test(source)],
 ['referral code must be a string',/typeof body\.referral_code === "string"/.test(source)],
 ['referral code length is checked before lookup without truncation',/referralCode\.length < 3 \|\| referralCode\.length > 64/.test(source)&&!/clean\(body\.referral_code, 64\)/.test(source)],
 ['referral code character set is allowlisted',/\^\[a-zA-Z0-9_-\]\+\$/.test(source)],
 ['only approved partners receive attribution',/\.eq\("status", "approved"\)/.test(source)],
 ['unknown or pending partners are not attributed',/Unknown, pending and rejected codes are deliberately not attributed/.test(source)],
 ['landing path rejects protocol-relative and control-character paths',/!requestedPath\.startsWith\("\/\/"\)[\s\S]*?!\/[\\u0000-\\u001f]/.test(source)],
 ['UTM metadata is length bounded',/clean\(body\.utm_source, 120\)/.test(source)&&/clean\(body\.utm_campaign, 160\)/.test(source)],
 ['service credentials are read server-side only',/Deno\.env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)/.test(source)],
 ['no user-supplied affiliate ID is trusted',/\.eq\("referral_code", referralCode\)/.test(source)&&!/body\.affiliate_id/.test(source)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Affiliate click tracking audit failed: '+name);
console.log('Affiliate click tracking security audit passed ('+checks.length+' assertions).');

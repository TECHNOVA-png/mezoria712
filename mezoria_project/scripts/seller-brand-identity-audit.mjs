import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225585000_seller_storefront_brand_identity.sql',import.meta.url),'utf8');
const editor=readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx',import.meta.url),'utf8');
const storefront=readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const checkout=readFileSync(new URL('../src/pages/Studio/SellerStoreBuyerCheckout.tsx',import.meta.url),'utf8');
const checks=[
 ['storefront config supports optional brand identity',editor.includes('brand?: { logoUrl?: string; tagline?: string }')],
 ['new storefront drafts initialize logo and tagline fields',editor.includes("brand: { logoUrl: '', tagline: '' }")],
 ['existing drafts without brand identity remain backward compatible',editor.includes("brand:saved.brand&&typeof saved.brand==='object'")],
 ['seller editor exposes logo URL and tagline controls',editor.includes('Logo image URL (HTTPS)')&&editor.includes('Brand tagline (optional)')],
 ['seller editor validates HTTPS logo URLs and tagline length',editor.includes("parsed.protocol!=='https:'")&&editor.includes("length>120")],
 ['database trigger validates optional brand JSON',migration.includes("jsonb_typeof(v_brand)<>'object'")],
 ['database trigger rejects unsafe logo URLs',migration.includes("v_logo !~ '^https://")&&migration.includes("substring(v_logo from '^https://[^/]*@')")],
 ['database trigger caps tagline length',migration.includes('char_length(v_tagline)>120')],
 ['validation trigger runs when a storefront draft is saved',migration.includes('before insert or update of draft_config on public.seller_storefront_configs')],
 ['public storefront renders the seller logo and tagline',storefront.includes("config.brand?.logoUrl")&&storefront.includes("config.brand?.tagline")],
 ['seller checkout also displays seller logo and tagline',checkout.includes("config?.brand?.logoUrl")&&checkout.includes("config?.brand?.tagline")],
 ['public image rendering only permits safe HTTPS URLs',storefront.includes("url.protocol==='https:'")&&checkout.includes("url.protocol==='https:'")],
];
for(const [name,passed] of checks)assert.equal(passed,true,'Seller brand identity audit failed: '+name);
console.log('Seller brand identity audit passed ('+checks.length+' assertions).');

# MÉZORIA — live Supabase security audit (2026-12-31)

## Scope and environment

- Project: `fwnhmhxwraxaitsiehtf` (MÉZORIA), status `ACTIVE_HEALTHY`, PostgreSQL 17.
- This review used live catalog, migration ledger, storage, Edge Function, and Supabase Advisor reads.
- Fourteen reviewed, non-data-destructive migrations were applied on 2026-12-31:
  - `20261231101027_lock_down_legacy_payment_proof_after_edge_deploy`
  - `20261231101050_optimize_affiliate_rls_and_remove_duplicate_user_index`
  - `20261231101232_deduplicate_public_media_storage_policies`
  - `20261231101610_restrict_media_library_public_read_to_public_urls`
  - `20261231101633_add_safe_public_product_views`
  - `20261231102028_add_safe_public_seller_store_views`
  - `20261231102402_restrict_public_form_insert_columns`
  - `20261231102435_revoke_public_contact_workflow_fields`
  - `20261231102542_make_public_views_security_invoker`
  - `20261231102832_bound_public_variant_stock_lookup`
  - `20261231103137_add_first_batch_foreign_key_indexes`
  - `20261231103150_add_second_batch_foreign_key_indexes`
  - `20261231103202_add_third_batch_foreign_key_indexes`
  - `20261231103214_add_fourth_batch_foreign_key_indexes`
  - `20261231103137_add_first_batch_foreign_key_indexes`
  - `20261231103150_add_second_batch_foreign_key_indexes`
  - `20261231103202_add_third_batch_foreign_key_indexes`
  - `20261231103214_add_fourth_batch_foreign_key_indexes`
- The live ledger also contained `20261231101108_product_video_media`; its verified live effect is the nullable `public.products.video_object_path text` column. An idempotent repository migration now records that observed schema.
- No orders, payments, profiles, memberships, products, courses, or other application rows were edited by these migrations.

## Completed live changes

### Payment-proof RPC lockdown

The deployed `submit-payment-proof` Edge Function is active at version 10. Its source:
- authenticates the caller and derives the user ID from the validated session;
- validates the order UUID and user/order-scoped storage path;
- checks stored MIME, file size, and file signature;
- invokes the four-argument `submit_payment_proof_atomic(uuid,text,text,uuid)` through the service-role client.

The old three-argument RPC is now denied to `PUBLIC`, `anon`, and `authenticated`, while `service_role` remains allowed for rollback compatibility. Live ACL verification returned:

| RPC | anon | authenticated | service_role |
|---|---:|---:|---:|
| Legacy three-argument | denied | denied | allowed |
| Hardened four-argument | denied | denied | allowed |

Do not drop the legacy signature until the new Edge Function has passed authenticated end-to-end tests and the rollback window is closed.

### Affiliate policy and index cleanup

- Updated three affiliate RLS policies to wrap stable auth/helper calls in scalar subqueries, preserving their original authorization conditions.
- Removed the redundant `affiliates_user_id_unique_idx`; the constraint-backed `affiliates_user_id_key` remains and still enforces unique affiliate ownership.
- Removed four redundant public-media storage policies. The single admin `ALL` policy still covers `product-images` and `site-media`, and public read remains unchanged.
- Restricted `media_library` public SELECT to rows with a non-null `public_url`, while retaining admin visibility. The table had zero rows at the time of review.
- Added and verified `public_products` and `public_product_variants` security-barrier views. They expose only published product/active variant data; private download paths, template URLs, checkout URLs, and internal fulfilment metadata are omitted. The public product view returns `download_object_path` as NULL. Both views are granted to `anon` and `authenticated`; the live views currently return 6 products and 16 variants.
- Added eight security-barrier seller storefront views: published store identity, published theme snapshot, sanitized published product JSON, published variants, published collections, published custom pages, payment instructions with disabled methods masked, and enabled shipping settings. The public storefront and buyer checkout code on the working branch now query these views instead of the underlying seller tables.
- Set all 10 public projection views to `security_invoker=true` while retaining `security_barrier=true`. Verified the views under the actual `anon` role. Supabase Advisor no longer reports any `security_definer_view` findings.
- Bounded `get_public_product_variant_stock` to 1–100 product UUIDs and limited its response to published products, returning only the `has_variants` flag rather than raw inventory counts.
- Added 119 valid foreign-key covering indexes across four batches. All 119 indexes report valid/ready, and Supabase Advisor no longer reports unindexed foreign-key warnings.
- Bound the anonymous public product-variant stock RPC to 1–100 product IDs per request; null and oversized arrays return no rows.
- Restricted public form INSERT privileges on contact messages, newsletter subscribers, and talent applications to visitor-controlled fields only. Contact status, project stage, target delivery date, internal notes, assignment, quote/payment/refund fields, and talent review fields are not client-insertable. The contact-message trigger still validates affiliate referral/campaign attribution and derives the authenticated user ID.
- Added all 119 missing foreign-key covering indexes identified by the Advisor in four idempotent batches, including seller commerce, fulfilment, affiliate, academy, marketplace, privacy, and admin audit relationships. Re-ran Advisor: the `unindexed_foreign_keys` finding is now absent. The 241 `unused_index` findings include the newly created indexes, which have not yet accumulated production query usage; do not remove them based on this immediate snapshot.
- Supabase Advisor no longer reports the three `auth_rls_initplan` findings or the duplicate index finding. The 43 remaining multiple-permissive-policy findings relate to other policy combinations and remain under review.

## Current verified database posture

- 133 public/private tables inspected; RLS is enabled on all 133. Four RLS-enabled tables have no client policies (`private.seller_store_product_private_data`, `public.affiliate_click_rate_limits`, `public.affiliate_referral_sessions`, `public.ai_tutor_usage`); catalog grants show only `postgres` and/or `service_role`, with no `anon` or `authenticated` table grants. These are intentionally service-managed, not accidentally inaccessible client tables.
- 10 storage buckets exist:
  - Private: `course-certificates`, `course-files`, `payment-proofs`, `product-files`, `seller-payment-proofs`, `seller-subscription-proofs`.
  - Public: `product-images`, `product-videos`, `seller-store-assets`, `site-media`.
- Latest Advisor run: zero critical findings.
- Remaining warning groups:
  - 3 public-executable SECURITY DEFINER functions;
  - 100 authenticated-executable SECURITY DEFINER functions;
  - leaked-password protection disabled;
  - 43 multiple-permissive-policy findings
  - 241 unused-index findings (includes newly created indexes; usage needs a later observation window).

The three public SECURITY DEFINER RPCs are currently used as public read surfaces: payment-method availability flags, a published-product variant-presence summary, and reserved-stock-adjusted availability for published seller-store variants. Their responses and underlying RLS/public storefront use still need periodic review; the Advisor warning is not proof that they are unsafe, but the public execution is intentional and should stay narrowly scoped.

The 100 authenticated SECURITY DEFINER warnings require per-function authorization regression coverage. Static inspection found that 98 of the 100 functions reference `auth.uid()`, `private.is_admin()`, or seller membership checks; the two remaining are the intentionally public read RPCs `get_public_checkout_payment_methods` and `get_seller_store_variant_stock`. Do not revoke these grants in bulk: many are required by the browser application. A warning count alone is not a substitute for negative tests against non-owners, non-admins, inactive members, and cross-store IDs.

## Outstanding release gates

1. **Auth setting:** leaked-password protection is disabled. Enable it in Supabase Dashboard → Authentication → Sign In / Providers (Password security). Supabase documents this as available on Pro plan and above. This setting cannot be safely toggled through SQL.
2. **Seller asset upload:** a JWT-authenticated `seller-upload-store-asset` Edge Function and frontend integration are now implemented on the working branch. The function enforces bounded multipart input, a 2 MiB cap, JPG/PNG/WebP magic-byte checks, active owner/manager/catalog-editor membership, store/product scoping, and server-generated object paths. It has **not** been deployed to production. The live direct member INSERT policy remains until the Edge Function is deployed and an authenticated end-to-end upload test passes; only then should direct INSERT access be revoked.
3. **Policy review:** inspect the 43 multiple-permissive-policy findings. PostgreSQL ORs permissive policies; preserve intentional admin/owner/learner access and test that no policy broadens access to another user's or store's rows.
4. **SECURITY DEFINER coverage:** add negative tests for every exposed RPC group, especially admin finance, seller store membership, payment, payout, course progress, certificate, and refund operations.
5. **Migration reconciliation:** after recording the changes above, the live ledger has 222 versions and the repository root `supabase/migrations` directory has 158 files. Only 16 version strings overlap exactly; 206 live versions have no matching root migration file and 142 repository files are not recorded live. The `product_video_media` file is an idempotent representation of the verified live column, not a recovered copy of the original migration SQL. Do not run `supabase db push`, replay all migrations, or repair the ledger by marking versions applied without a schema-by-schema reconciliation.
6. **Legacy integrations:** Whop and Printify Edge Functions are still active in the live project. Verify frontend references, webhook traffic, stored secrets, and data dependencies before disabling or removing them.
7. **Payment proof E2E:** test valid owned proof, wrong-owner order, missing object, MIME/signature mismatch, oversized file, duplicate/concurrent submission, rejected-proof resubmission, and paid/closed order rejection using disposable accounts and orders only.
8. **Public base-table access:** the existing base-table SELECT policies still allow public reads of all `products` and `product_variants` columns for backwards compatibility. The new frontend branch uses the safe views, but the base-table policies must be tightened to admin-only and anonymous base-table SELECT revoked only after the new frontend is deployed and smoke-tested. The public variant view still exposes exact stock counts because the current storefront uses them for quantity limits and stock labels. Most seller public tables already use column-level grants that hide draft data; however, the base `seller_store_payment_settings` still exposes disabled wallet/bank account fields to `anon`, and `seller_storefront_pages.created_by` is public. The new seller views mask these fields, but direct base-table access should be revoked or narrowed after the updated storefront/checkout frontend is deployed.

After the updated frontend is deployed and verified, apply the following policy tightening as a separate forward-only migration (do not run before the new frontend is live):

```sql
drop policy if exists "public read published products" on public.products;
create policy "Admins read all products"
  on public.products for select to authenticated
  using ((select private.is_admin()));
revoke select on public.products from anon;

drop policy if exists "public read active variants for published products" on public.product_variants;
create policy "Admins read all product variants"
  on public.product_variants for select to authenticated
  using ((select private.is_admin()));
revoke select on public.product_variants from anon;

drop policy if exists "Visitors read published seller collections" on public.seller_store_collections;
drop policy if exists "Published storefront payment instructions are public" on public.seller_store_payment_settings;
drop policy if exists "Visitors read published product variants" on public.seller_store_product_variants;
drop policy if exists "Visitors read published seller products" on public.seller_store_products;
drop policy if exists "Published store shipping settings are public" on public.seller_store_shipping_settings;
drop policy if exists "Visitors read published storefront snapshots" on public.seller_storefront_configs;
drop policy if exists "Public can read published seller pages" on public.seller_storefront_pages;
drop policy if exists "Visitors read published seller store identity" on public.seller_stores;

revoke select on public.seller_store_collections from anon;
revoke select on public.seller_store_payment_settings from anon;
revoke select on public.seller_store_product_variants from anon;
revoke select on public.seller_store_products from anon;
revoke select on public.seller_store_shipping_settings from anon;
revoke select on public.seller_storefront_configs from anon;
revoke select on public.seller_storefront_pages from anon;
revoke select on public.seller_stores from anon;
```

Authenticated seller-team and admin policies remain in place; the public views are the replacement read surfaces for visitors.
9. **Public form abuse controls:** the three public insert paths are now column-restricted, but contact, newsletter, and talent forms still need server-side rate limiting and anti-bot protection (for example, Turnstile) before high-traffic launch.
10. **Storage and course delivery:** verify private bucket policies and signed URL ownership for course files, certificates, and all proof buckets. Do not move private course content into public media buckets.

## Operational safety

- Production database changes must be forward-only and narrowly scoped.
- Never bulk-apply repository migrations to this project while migration history is divergent.
- Keep payment approval, seller payout, refund, and subscription decisions manual; do not auto-approve or claim a transfer occurred without a verified external payment.
- Keep production deployment, frontend release, Edge Function rollout, and any billing activation as separate release gates.

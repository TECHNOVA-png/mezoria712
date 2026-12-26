# MÉZORIA production security review — 2026-12-26

This is a read-only release-gate record. No production settings, functions, grants, policies, migrations, or data were changed.

## Live advisor snapshot

### Security findings
The linked production Supabase security advisor reported:

- Four SECURITY DEFINER functions executable by the authenticated role:
  - `public.admin_adjust_product_stock(uuid, integer, text, text)`
  - `public.cancel_unpaid_customer_order(uuid, text)`
  - `public.request_order_refund(uuid, text)`
  - `public.submit_payment_proof_atomic(uuid, text, text)`
- Leaked-password protection is disabled in Supabase Auth.

The first three functions were previously inspected and contain internal ownership/admin checks. Their authenticated execution warning still requires an intentional-grant review; do not revoke blindly because customer flows may rely on them.

**Critical:** `submit_payment_proof_atomic` is directly callable by authenticated users. The RPC validates order ownership but does not perform the Edge Function's storage-object existence, MIME, and file-signature validation. A coordinated hardening change is required: remove direct authenticated execution, expose only a service-role path, and keep the Edge Function as the validated entry point. Update frontend calls only as part of the same release. Test valid proof, wrong-owner order, missing object, disallowed MIME, signature mismatch, oversized file, duplicate submission, and concurrent submission.

### Performance findings
The advisor reported 55 unused-index findings. These are informational, not proof that indexes should be dropped. Do not remove indexes during launch preparation without workload review, query-plan evidence, and a separate migration.

### Health
No health advisor lints were returned in this snapshot.

## Live database verification — 2026-12-26

A read-only query against the linked production database confirmed the release blocker is still live:

- The only live function is `submit_payment_proof_atomic(uuid,text,text)`.
- It remains `SECURITY DEFINER` with `search_path = public, pg_temp`.
- Its ACL includes `authenticated` execution (`postgres=X/postgres,authenticated=X/postgres`).
- The branch's hardened four-argument function and service-role-only grant are **not yet present in production**.

This confirms the branch migration is staged code, not a live security fix. Do not describe the payment-proof RPC as hardened in production until the coordinated migration and Edge Function release is applied and verified.

### Migration history parity snapshot

A second read-only comparison on 2026-12-26 found:

- Branch contains **94** SQL migration files.
- Production migration history contains **42** recorded versions.
- Latest production version is `20261223190003`.
- Earlier parity comparison found only one exact version overlap; this means filenames in the branch must not be treated as a safe ordered deployment queue.
- Branch-only migrations include dependent commerce/variant/checkout work. Production-only historical versions also exist.

The counts are not a migration plan. Before any deployment, build a reviewed mapping of each live schema object to the intended branch migration and function version. Resolve dependencies, already-applied-but-unrecorded changes, and branch-only migrations individually. Never bulk replay the 94 branch files.

## Release gates

- [ ] Inspect exact live function definitions and grants for all four SECURITY DEFINER findings.
- [ ] Harden payment-proof RPC and Edge Function together in a reviewed migration/release.
- [ ] Confirm authenticated users cannot call the privileged proof RPC directly after release.
- [ ] Verify admin-only and owner-only functions retain required legitimate access.
- [ ] Enable leaked-password protection after reviewing the Auth configuration and user impact.
- [ ] Re-run Supabase security advisors after changes.
- [ ] Run payment-proof, order ownership, storage, and access-after-approval regression tests.
- [ ] Confirm no existing order, payment proof, profile, or auth data is altered.

## Production safety

No live writes were made during this review. The production verification queries were read-only. Do not apply migrations or deploy Edge Functions until the migration-history drift is reconciled and the paired changes have been tested in an isolated staging environment. The current repository branch and production migration history are not in parity; never blindly replay all branch migrations.

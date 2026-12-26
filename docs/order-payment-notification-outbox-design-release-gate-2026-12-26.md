# MÉZORIA order/payment notification outbox — design and release gate

Date: 2026-12-26

Status: **design only; not implemented or deployed**.

## Verified current state

- The existing `privacy_notification_outbox` migration is privacy-request scoped. It is not an order/payment queue.
- Payment approval/rejection and fulfilment currently persist in-app notifications directly to `user_notifications`.
- The Edge Functions return explicit warning/manual-contact information when notification persistence fails.
- A read-only production query on 2026-12-26 found neither `public.privacy_notification_outbox` nor a generic `public.notification_outbox`; the privacy outbox trigger was also absent in production.
- No production schema or data was changed.

## Required generic event model

Use a dedicated generic queue rather than widening the privacy-request table. Minimum fields:

- `id` UUID primary key
- `event_key` unique, stable idempotency key
- `event_type` allowlisted (payment approved/rejected, order status changed, fulfilment changed, service inquiry status changed, affiliate application/payout status changed)
- `recipient_user_id` nullable FK
- `template_key` allowlisted
- `payload` minimal, schema-validated JSON with a strict size limit; never include payment proof bytes, passwords, tokens, or unnecessary personal data
- `status` pending/processing/sent/failed/skipped
- `attempt_count`, `next_attempt_at`, `locked_at`, `locked_by`
- `created_at`, `delivered_at`, bounded `last_error_code`

## Delivery and recovery contract

1. Insert the business event and outbox event in the same database transaction. A failed queue insert must not silently masquerade as a delivered notification.
2. Enforce a unique `event_key` so retries and repeated webhook/admin requests do not duplicate messages.
3. Claim work atomically with a short lease (e.g. `FOR UPDATE SKIP LOCKED`); only a backend worker/service role may claim or mutate queue state.
4. Apply bounded exponential backoff, a maximum attempt count, and a terminal failed state.
5. Keep in-app notification persistence independent from email provider delivery; do not imply email was sent unless the provider confirms it.
6. Provide admin visibility for pending/failed items and a guarded retry action with audit trail.
7. Never put proof paths, transaction references, private download paths, or secrets into outbound email payloads.

## Required tests before release

- Same event inserted twice -> one queue row.
- Transaction rollback -> neither business state nor outbox event commits.
- Worker crash after claim -> lease expires and event can be reclaimed.
- Provider timeout/429/5xx -> retry with bounded backoff.
- Permanent provider 4xx -> terminal failure or explicit skip policy.
- Repeated worker execution -> no duplicate delivery.
- User without account / deleted user -> safe recipient handling.
- Admin retry -> permission checked and audited.
- In-app notification failure -> customer receives visible manual-follow-up state.
- No email provider configured -> no false success; queue remains pending/skipped by explicit policy.

## Deployment blockers

- Reconcile the branch/production migration-history drift before applying schema changes.
- Build and test in an isolated staging project; no staging project is currently approved.
- Choose and configure a provider/worker only after cost, sender-domain, and deliverability review. No paid SMTP/provider is assumed.
- Deploy migration, event writers, worker, and admin recovery UI as one compatible release.
- Verify production advisor output and queue permissions after deployment.

Do not apply this design directly to production or claim generic order/payment notification recovery is available until all gates pass.

# Order and payment notification recovery — release gate

## Current verified state

- `privacy_notification_outbox` is scoped to privacy-request lifecycle events. It is not a general order/payment/fulfilment queue.
- Payment approval/rejection and fulfilment handlers currently insert rows directly into `user_notifications`.
- Those handlers surface a warning when the notification insert fails, but there is no durable retry queue for those events.
- No email provider or generic notification delivery worker is assumed to exist.

## Required implementation before claiming durable recovery

1. Add a forward-only migration for a generic transactional outbox. Use stable event keys with unique constraints; store only the recipient, event type, safe template key and minimal non-sensitive payload. Never place payment proofs, transaction references, addresses or raw PII in the outbox.
2. Insert outbox events in the same database transaction as the state transition that caused them. Avoid a second non-atomic insert from the Edge Function.
3. Add service-role-only claim/lease and completion RPCs. Claim with row locking / `SKIP LOCKED`, bounded attempts, lease expiry and retry backoff. Authenticated clients must not be able to enqueue, claim or mark events delivered.
4. Make delivery idempotent. A worker crash after creating `user_notifications` must not create duplicates on retry; enforce a stable event key on the notification record or use an atomic delivery RPC.
5. Add an admin-only failed/pending queue view and a guarded retry action. Preserve current customer-facing warnings until the retry path is live.
6. Test duplicate events, concurrent workers, expired leases, max attempts, retry after transient errors, permanent errors, RLS and service-role boundaries.

## Deployment gate

Do not deploy this schema or worker to production until migration history drift is reconciled and the same migration + Edge Function versions pass in a staging project. Do not label the existing privacy queue as generic notification recovery.

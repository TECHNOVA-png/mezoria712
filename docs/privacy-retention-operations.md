# MÉZORIA privacy retention and deletion operations

This is an operational control document, not a promise of a fixed statutory retention period.

## Principles

- Keep account data only while needed to provide the account and requested services.
- Keep order, payment, tax, fraud-prevention and dispute records for the period required by applicable law and legitimate accounting obligations.
- Keep privacy request event metadata separately from request narrative wherever practical.
- Never delete payment evidence or order records solely because a customer clicked a deletion request.
- Remove optional analytics identifiers when consent is withdrawn, subject to provider capabilities and legal obligations.
- Avoid storing passwords, card numbers, payment PINs or one-time codes in privacy request details.

## Deletion request workflow

1. Authenticate the requester and verify control of the account using an approved verification process.
2. Record verification in the privacy request record.
3. Identify related account, course, download, affiliate, service, order and payment data.
4. Separate data eligible for deletion from records that must be retained for legal, accounting, security or dispute purposes.
5. Record the action and any retained-data rationale without copying sensitive source data into the audit log.
6. Fulfil only after a human administrator has approved the scoped deletion plan.

## Automation gate

No automatic account or financial-record purge is enabled by this change. A jurisdiction-specific retention schedule, operational owner, backup expiry procedure and legal review must be approved before scheduled deletion jobs are configured.

## Privacy notification handling

Privacy request submission and status changes create a minimal outbox event containing only the request type and status. The admin console can inspect queue state. No customer request narrative, identity-verification method, payment evidence or full email address is copied into the queue.

Email delivery is not active. Before enabling a worker, configure an approved transactional email provider and secrets, verify recipient ownership and template content, add retry/backoff and idempotency controls, and test suppression/bounce handling. Do not send request details in email; direct customers to sign in to the authenticated privacy centre.

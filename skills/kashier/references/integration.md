# Integration reference

Official entry points: [developer docs](https://developers.kashier.io/docs), [quick start](https://developers.kashier.io/docs/get-started/quickstart), [merchant portal](https://portal.kashier.io/). These are navigation links, not a frozen API contract.

For each operation record the official source URL, retrieval date, API version, HTTP method, URL, authentication, required fields, response schema and error semantics. Do not mix legacy hosted payment hashes with session API credentials or webhook signatures.

| Operation | Verify before coding |
|---|---|
| Session / checkout | Environment host, merchant credentials, customer fields, amount format, expiry, return URL |
| Webhook | Signature location, signed fields, encoding, ordering, digest algorithm, event IDs, retry policy |
| Status | Lookup key, captured amount, terminal states, pagination |
| Refund | Original transaction reference, partial refund support, remaining amount, asynchronous status |
| Authorization / capture | Merchant eligibility, expiry, capture limits |
| Payment links / recurring | Feature entitlement, consent, token handling, revocation |

## Suggested application architecture
Client -> authenticated application server -> Kashier hosted checkout. Kashier -> verified webhook -> transactional payment ledger -> order fulfillment. A reconciliation worker resolves ambiguous or delayed events.

Maintain separate order and payment-attempt records. Suggested internal states (not Kashier API enums): pending, authorized, captured, failed, canceled, partially_refunded, refunded. Map provider states only after consulting documentation. Preserve raw provider status separately. Use unique constraints for provider transaction/event identifiers and lock rows during transitions.

## Troubleshooting
401/403: check credential type, environment, merchant permissions and rotation; never disable authentication. 400: compare request schema and required fields; do not guess parameters. Timeout: retain pending state and reconcile. Duplicate event: return successful acknowledgement after confirming prior durable processing. Invalid signature: reject, log sanitized metadata and investigate. Redirect success with no capture evidence: retain pending state.

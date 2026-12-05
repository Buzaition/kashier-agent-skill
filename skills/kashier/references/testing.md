# Acceptance checklist

Use mocked provider responses first, then official sandbox credentials and test cards. Never use live cards or secrets in fixtures.

- Session creation: correct total, required fields, authenticated customer, repeated request does not create duplicate collectible attempts.
- Reject altered amount, currency, order ownership and redirect URLs.
- Webhook: valid signature accepted; missing, malformed, wrong-key and tampered signatures rejected.
- Reject wrong merchant, environment, order, amount and currency.
- Duplicate and concurrent events produce exactly one ledger transition and fulfillment.
- Out-of-order events do not regress captured or refunded states.
- Redirect alone cannot mark paid.
- Network timeout retains pending; reconciliation resolves status without duplicate charges.
- Cancellation or COD switch waits for verified non-collectibility or an explicitly designed recovery process.
- Refund limits, authorization, duplicate requests and pending refund status are handled.
- Logs and client bundles contain no secrets, PAN or CVV.
- Sandbox end-to-end evidence includes provider transaction reference (redacted where appropriate), verified capture, signed webhook, reconciliation and refund where supported.

Report each case as passed, failed, blocked or not applicable with evidence. A mock pass is not a sandbox pass.

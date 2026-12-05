# API contract notes — 2026-12-05

Sources: [sessions](https://developers.kashier.io/docs/accept-payments/payment-sessions), [create schema](https://developers.kashier.io/docs/api-reference/payment-sessions/createPaymentSession), [API index](https://developers.kashier.io/docs/api-reference), [webhooks](https://developers.kashier.io/docs/webhooks), [credentials](https://developers.kashier.io/docs/get-started/api-keys).

## Session API
Test origin: https://test-api.kashier.io ; live: https://api.kashier.io.
POST /v3/payment/sessions uses raw Secret Key in Authorization (no Bearer), Payment API Key in api-key, JSON content type. Use matching merchantId and environment credentials.
Construct from persisted order: amount (decimal string), currency (EGP/USD/GBP/EUR), unique order reference, future expireAt, maxFailureAttempts, merchantRedirect, type (one-time in hosted example), merchantId. Include customer.email and customer.reference for checkout compatibility; serverWebhook is optional. Do not send mode in this request; select host instead. Redirect encoding guidance differs between schema prose and example: verify against sandbox.
Response includes _id, sessionUrl, status, capturedAmount, refundedAmount. CREATED is not payment success. Validate sessionUrl origin against https://payments.kashier.io before redirect.
GET /v3/payment/sessions/{sessionId}/payment reads payment state; consult endpoint-specific auth and schema before implementing. Verify capture, order, amount, currency and merchant before fulfillment.

## Webhooks
POST JSON event/data envelope. HMAC-SHA256 using Payment API Key (not Secret Key). Sort data.signatureKeys lexically, concatenate key=encodeURIComponent(value) with ampersands, compare hex digest to x-kashier-signature in constant time. Reject missing signed business fields. The outer event is not covered by this recipe; independently confirm operation type before financial state changes. SUCCESS/FAILURE/PENDING describe transaction outcome, not order settlement. Deduplicate transactionId + status within merchant/environment scope, using durable transactional processing. HTTP 200 or 409 acknowledges delivery; acknowledge after durable inbox write, before slow work.
Transfer webhooks use a different key and are outside these examples.

## Additional documented read routes
GET /v2/aggregator/transactions
GET /v2/aggregator/transactions/{transactionId}
GET /v3/payment/settlement/windows
GET /v2/aggregator/settlement-transactions
GET /v2/paymentPage
Consult the API index for auth, filters and schemas. Refund, capture, void, reversal, recurring and payout mutation contracts are not frozen here; retrieve their exact current endpoint documentation before writing code. No live mutations without explicit approval.

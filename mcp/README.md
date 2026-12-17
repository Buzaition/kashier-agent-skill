# Kashier MCP — development preview (0.1.0)

Unofficial companion to the existing agent skill. Local stdio only, Node.js 22+, sandbox only. No production operation, transfer, refund or live credential is accepted. Not a full API implementation.

## Development setup

From the repository root:
```sh
cd mcp
npm install
npm test
npm start
```

The server communicates over stdin/stdout; it is not a web server. Use an MCP client or Inspector. Register with Codex using `codex mcp add kashier -- node /absolute/path/to/kashier-agent-skill/mcp/src/server.mjs`. Use an absolute Windows path in quotes on Windows. Configure the environment privately in the client or launch environment; do not include secrets in shell history, prompts or committed config. See .env.example for names. npm lockfile and client compatibility must be verified before distribution.

## Available tools

- kashier_config_status: presence checks only, no connectivity verification.
- kashier_api_docs: official reference links.
- kashier_create_sandbox_session: synthetic customer; opt-in via KASHIER_ENABLE_SANDBOX_WRITES=true, unique mcp-test- reference, test key and configured HTTPS return URL. No automatic retry. Check portal after ambiguous failure.
- kashier_api_coverage: offline inventory summary.
- kashier_list_api_operations: offline searchable and paginated catalog.
- kashier_get_sandbox_session: test status only, checks merchant and session identity before returning a minimized result.

No test credentials are required for mock tests. Real sandbox requests have not been verified. No production readiness claim. Existing skill and examples remain available.

## Contract sources

https://developers.kashier.io/docs/api-reference/payment-sessions/createPaymentSession
https://developers.kashier.io/docs/api-reference/payment-sessions/getPaymentSession
https://developers.kashier.io/docs/get-started/secret-keys
https://developers.kashier.io/openapi.yaml

The pinned v3 specification is now inventoried: 159 operations, 132 paths, 21 modules. Nineteen endpoint previews (including five public reference reads); zero real sandbox verifications. Nineteen operations have offline contract previews; 121 operations are pending review. The inventory is metadata only, not an arbitrary HTTP executor. The pinned specification declares a proprietary license; confirm redistribution rights before public distribution. See ../docs/MCP_ROADMAP.md.

## Phase 3A preview

Five public reference tools: `kashier_list_banks`, `kashier_list_cities`, `kashier_list_countries`, `kashier_list_industries`, `kashier_list_payment_methods`. Paginated output, no credentials sent. `kashier_lookup_sandbox_order` and `kashier_list_sandbox_transactions` use only synthetic mcp-test- references and test secret, exact filtering, and minimized output. Order lookup relies on merchant-scoped API authorization when no merchant ID is returned. No production or fulfillment authorization. Provider connectivity remains unverified. Transaction detail, exports, and financial mutations remain disabled.

## Phase 3B preview

`kashier_prepare_sandbox_order_operation` constructs an offline, non-executable request preview for refund, capture, void or reversal. It cannot move money, does not verify eligibility or balances, and never calls an API. Common FEP route is explicit in the spec for refund/capture/void; reversal origin and the separate aliases need confirmation. No financial write is implemented. Public banks endpoint was observed successfully through the operator's MCP Inspector (46 entries) on 2026-12-16; authenticated sandbox acceptance remains zero.

## Phase 3C — merchant resource reads

Ten list/get tools cover payment links, pages, customers, products and categories. Require KASHIER_ENABLE_SANDBOX_MERCHANT_READS=true and a separately configured test merchant and test secret; disabled by default. All queries use fixed test origin, bounded pagination, exact IDs for details, strict merchant matching and projected fields. Customer outputs include IDs and timestamps only; no names, contacts or audit timelines. No create/update/delete/share/export functionality. Actual authenticated test account behavior and response contracts remain unverified. The 15/15 Phase 3B unit tests and successful offline refund MCP invocation were reported by the operator on 2026-12-16.

## Phase 3D — merchant write previews

One offline tool, kashier_prepare_sandbox_merchant_write, covers 14 documented basic create/update/delete operations with restricted synthetic examples. No product delete is documented. Links are draft/suspended, pages unpublished, customers synthetic without contact details. Product updates cover name and price. No network execution or permission claim. Update and delete eligibility must be verified before implementing sandbox execution. Phase 3C operator reported 19/19 tests passing and 24 tools discovered.

## Phase 3E.1 — financial read previews

Nine opt-in test-origin reads cover account info, balance account list/detail, transfer list/detail, beneficiary list/detail and instant settlement request list/detail. Set KASHIER_ENABLE_SANDBOX_FINANCIAL_READS=true privately only for a verified test account. No recipient names, account numbers, payout credentials or raw response bodies are returned. Actual sandbox availability for these modules is unverified; standard settlement reporting is live-only according to the pinned spec and remains disabled. No financial execution. Phase 3D operator reported 23/23 tests and successful offline payment-link invocation. Current inventory: 28 network previews, 19 offline previews, 112 pending; one public endpoint verified, zero authenticated sandbox verification.

## Phase 3E.2 — fee quotes and authenticated connectivity

Operator reported 27/27 tests passing and authenticated empty-list responses for payment links and balance accounts on 2026-12-16. No account-specific data recorded. `authenticatedEndpointVerified` counts these connectivity observations separately from `sandboxVerified` (full contract verification remains zero). Two new test-only fee quote tools require financial read opt-in. Transfer fee inquiry uses the documented POST quote route, not the create-transfer route. Payment fee calculation uses GET. No transfers or payments initiated. Actual fee endpoint support, permissions and IP allowlist remain unverified. Current: 30 network previews, 19 offline previews, 110 pending. New tests pending.

## Safe diagnostic follow-up

Operator reported 31/31 tests passing and successful authenticated empty customer list. Products list and payment fee calculation returned generic MCP errors; root cause unknown. Safe diagnostics now expose only fixed error codes, HTTP status and allowlisted response field types for merchant reads and fee quotes. No raw provider payload, credentials, identity values or exception messages. No contract validation relaxed. Three authenticated connectivity observations, zero full record-level sandbox validations. New tests pending.

## Observed sandbox contract differences

Operator reported 35/35 tests passing. Product list returned body array instead of documented data array; both mutually exclusive envelopes are now supported for product lists only, with strict merchant/ID and size checks unchanged. Fee calculation returned a root amount but omitted expected fee/total/currency/channel fields; keep the quote tool fail-closed. Run `node --env-file=.env scripts/probe-payment-fee.mjs` locally from mcp to inspect only top-level field names and types (review/redact names before sharing). No raw response values or credentials printed. Neither endpoint is marked verified pending successful retest. New regression test pending.

## Read acceptance batch

Operator confirmed 36/36 tests and successful product list with empty results. Payment fee probe found numeric amount and originalAmount only; meanings remain unverified and the MCP fee quote remains fail-closed. Run `node --env-file=.env scripts/run-read-acceptance.mjs` to test all five merchant resource lists and two fixed synthetic fee amounts in one read-only pass. The report contains record counts and numeric fee observations only, not customer records or credentials. No inferred fee or currency. Four authenticated empty-list observations; full sandbox verification remains zero. New tests pending.

## Second acceptance observations

Operator confirmed 39/39 tests and successful empty payment pages list; five authenticated empty-list endpoints observed. Categories returned a data object instead of documented array. Run `node --env-file=.env scripts/probe-categories.mjs` for allowlisted nested field names/types and array lengths, no record values. Fee response at 100 and 250 had equal amount/originalAmount; fee semantics remain unverified. New read-only `kashier_observe_sandbox_payment_fee_response` exposes validated alternate numeric fields without claiming a fee or currency. The strict quote tool remains unchanged. Alternate response observation counted separately; 37 MCP tools, 40 written tests (new test pending), 30 network and 19 offline previews, no production execution.

## Category list compatibility

Operator reported 40/40 tests and observed category list data.docs array with nested pagination (empty). Support this envelope only for categories alongside the documented data array. Identity and page limits remain mandatory; ambiguous envelopes are rejected. Retest required; do not count category list as verified until normalized result succeeds. One new regression test pending. No permission changes, new network operations or production execution.

## Phase 4A — extended reads

Operator confirmed 41/41 tests and all five merchant lists returning successful empty responses. Six authenticated list endpoints observed. Added eight fixed test GET tools: installment banks and plans (no secret header, configured merchant only), webhook event catalog, discount names, payout schedulers list/detail, transfer batch list and transfer lookup by merchant transfer ID. Payout record identity checks remain strict even where documented responses omit merchantId; actual responses may fail closed. Discount list uses provider key scope rather than independent merchant identity verification. No cross-mode webhook configurations or payout execution exposed. 45 MCP tools, 45 written tests (4 new pending), 38 network previews, 19 offline previews, 102 pending. Actual extended endpoints unverified.

## Phase 4A compatibility follow-up

Operator confirmed 45/45 tests and empty discount list. Webhook event catalog returned body[] rather than documented root array; support both exclusive forms with strict event fields and bounded size. Installment banks returned HTTP 404 on the documented sandbox route; keep route unchanged, no retries or live fallback. Official direct API guide still documents the same test endpoint (https://developers.kashier.io/docs/direct-api/installment-plans). Cause unconfirmed; separate checkout reference endpoints are not interchangeable with priced installments. Seven authenticated list observations, 47 written tests (2 pending). The pinned 159-operation inventory is unchanged in scope; current online reference includes additional operations, so a separate spec refresh is needed before claiming complete current coverage.

## Webhook row contract investigation

Operator reported 47/47 tests passing. Webhook event catalog still rejects an object after body[] envelope support; individual event schema is unconfirmed. Run `node --env-file=.env scripts/probe-webhook-events.mjs` from mcp. Fixed test GET with local merchant-read opt-in; output contains allowlisted field names/types, public documented event literals only, bounded sample count and unknown field counts. No arbitrary payload values. Strict event parser unchanged pending evidence. Two new probe tests pending (49 written total). Coverage unchanged; installments remain blocked on 404.

## Forward-compatible webhook event catalog

Operator reported 49/49 tests and 11 catalog records with string value, label and resource fields. Nine records match known literals; two records contain undisclosed literals outside the probe allowlist. The exact unknown literals are not established. Replace the hard-coded resource family check and identifier restriction with bounded, validated descriptive catalog tokens preserving case and internal spaces. This does not authorize subscriptions, payment fulfillment, transfers or any write. Malformed records still fail closed. One new regression test pending (50 written total); actual MCP catalog acceptance pending. Coverage unchanged.

## Phase 4B — reconciliation reads

Operator confirmed 50/50 tests and 11 webhook event catalog records, including session_expired and session_abandoned. Eight authenticated endpoint observations. Added five fixed test GET tools for page payments list/detail, transaction detail, eligible instant settlement transactions and request transactions. Parent checks on nested lists; strict merchant checks on every record (even where provider docs omit merchantId), bounded output and no sensitive payment fields. Real nonempty contract compatibility remains pending. Payment-session list and link statistics have unspecified response contracts in pinned spec and are deferred for a shape probe. 50 tools, 54 written tests (4 pending), 43 network previews, 19 offline previews, 97 pending. No financial execution enabled.

## Phase 4C — administration reads

Operator confirmed 54/54 tests and coverage report; eligible instant settlement transactions returned HTTP 401, cause unconfirmed. Added seven test-only reads for bulk billing batches (summary/detail/item with verified parent), test terminals (strict merchant and mode), payment-link history and product timeline. No customer names, actor details, hardware serials or changed field values returned. Fixed local shape probe `node --env-file=.env scripts/probe-session-statistics.mjs` for session list and link stats; these two remain pending. Actual calls and nonempty compatibility unverified. 57 tools, 58 written tests (4 new pending), 50 network previews, 19 offline previews, 90 pending. No live access or new writes.

## Phase 4D

58/58 tests passed per operator. Empty billing batch read connected; session and statistics shapes observed. Two minimized test GET tools added, plus local shape probe `node --env-file=.env scripts/probe-administration.mjs`. 59 tools, 61 written tests (3 pending), 52 network previews, 19 offline, 88 pending. Nine normalized authenticated endpoint observations. Terminal shape unresolved; stats partial; default session page only. No writes or live access.

## Phase 4D acceptance and compatibility

Operator confirmed 61/61 unit tests and four actual minimized payment-session records (merchant identity checks passed), and partial link statistics normalized successfully. Eleven authenticated normalized endpoint observations, one nonempty merchant record-read endpoint observation. This is not end-to-end financial verification (`sandboxVerified` remains zero). Added terminal list data[] envelope compatibility with strict tenant/test-mode checks and five additional observed integer statistics counters. Two unknown statistics fields remain omitted, no currency inferred. Two regression tests pending (63 written); terminal normalized acceptance and expanded statistics retest pending. 59 tools; coverage unchanged at 52 network previews, 19 offline, 88 pending. No live access or new writes.

## Phase 5A — payment evidence

Operator confirmed 63/63 tests, terminal empty-list acceptance and six numeric link statistics fields. Twelve authenticated endpoint observations. Three new read-only tools inspect a session and independently compare expected payment/refund identity and amounts against session plus exact merchant order. Strict single-capture and refund-total checks; no fulfillment, settlement or mutation authorization. Existing synthetic order lookup now rejects missing merchant identity. Offline refund preview accepts optional targeted transaction with a contract note because the field is observed in a reference integration but omitted from the pinned refund schema. Additional GET/PATCH `/v3/payment/sessions/{id}` routes observed in reference source are not yet verified or registered; PATCH stays disabled. 62 tools, 70 written tests (7 pending); pinned API coverage unchanged (52 network, 19 offline, 88 pending). New verification tools reuse existing documented endpoints, not additional coverage. No private project details, credentials, or actual record IDs copied.

## Phase 5A acceptance diagnostics

Operator confirmed 70/70 tests and successful exact test session inspection. Independent capture verification reached a matched PAID session, CAPTURED order, matching capture transaction and zero reported refunds, but returned requiresReview=true. Actual blocking activity remains unidentified. Added fixed reviewReasons, redacted blockingActivities and activityCounts without changing any acceptance predicate. Two new tests pending (72 written). Fourteen authenticated read observations, three nonempty merchant record-read endpoints. This does not establish financial verification or change coverage. No private identifiers or raw provider values recorded.

## Phase 5A — observed 3DS challenge compatibility

Operator confirmed 72/72 tests. Test order history showed `3dsecure_verify:SUCCESS`, `authenticate_payer:PENDING`, `3dsecure_process_acs_result:SUCCESS`, `pay:SUCCESS`. The exact three authentication activity pattern is now handled separately from financial transactions. This narrow compatibility rule is based on observed sandbox history, not a universal provider guarantee. Final session/order states, exact merchant/order/currency/amount, single capture, refund totals, and other pending or unsupported financial activity checks remain mandatory. Incomplete or ambiguous patterns remain subject to review. Three new regression tests pending (75 written). No new endpoints, tools, writes, or production access. Actual capture verification retest pending.

## Phase 5A — observed full refund status compatibility

Operator confirmed 75/75 tests and independent sandbox capture verification with no review blockers. A second sandbox order showed REFUNDED session, CAPTURED order, two successful refund transactions whose exact total equals the single original capture, and matching provider totalRefundedAmount. The verifier now accepts this narrow full-refund status combination with at least two successful refunds and all existing identity, amount, currency, duplicate, and financial consistency predicates intact. Individual refund transaction and expected amount remain mandatory. Partial refunds with CAPTURED order status are not newly accepted. This is observed sandbox compatibility, not a universal provider guarantee or bank settlement proof. Two new regression tests pending (77 written); actual refund verification retest pending. No new tools, API coverage or financial execution; no private transaction identifiers copied.

## Phase 5B — additional session lifecycle contracts

Operator confirmed 77/77 tests and exact independent verification of both successful refunds (40 and 400 EGP), matching full captured amount of 440 EGP. Phase 5A observed acceptance complete; no settlement proof. Added three tools for reference session lifecycle GET, read-only synthetic abandon preview and separate reference-route catalog. The additional GET/PATCH routes are outside the pinned OpenAPI and provider acceptance is pending. PATCH never sent. Strict merchant, session, reference, amount, currency, explicit captured/refunded values and test-only checks. The preview requires synthetic reference and CREATED/OPENED zero capture. 65 tools, 81 written tests (4 pending). Pinned coverage unchanged (52 network, 19 offline, 88 pending); no private IDs copied. No new financial execution or live access.

Phase 5B operator acceptance: 81/81 tests passed. Authenticated reference GET matched a refunded session with captured/refunded amounts both 440 EGP. A paid session returned HTTP 400; cause unknown. Reference route is partially observed, not generally verified. Added local read-only acceptance matrix (up to five sessions from default page, one lookup per endpoint, no raw IDs or error bodies, bounded keyword indicators only). Run `node --env-file=.env scripts/run-lifecycle-acceptance.mjs`. Two regression tests pending (83 written). No new tools, no PATCH execution, pinned coverage and 14 pinned authenticated endpoint observations unchanged.

Phase 5B: operator confirmed 83/83 tests. Default-page sample: documented payment lookup matched 4/4; reference lifecycle matched one refunded session, three paid sessions returned HTTP 400 with generic validation indicator. Cause unknown; no fallback to live, no PATCH, no universal state rule inferred. Phase 5C adds offline `kashier_diagnose_api_error` using only fixed diagnostic codes/status/indicators and operation kind. Returns hypotheses and safe checks, never retries or receives raw bodies. 66 tools, 86 written tests (3 pending), pinned coverage unchanged.

## Phase 5D — payment webhook intelligence

Operator confirmed Phase 5C 86/86 tests and offline diagnostic tool acceptance. Added `kashier_webhook_signature_self_test` using the public Kashier documentation fixture, and `kashier_verify_sandbox_webhook_signature` for minimized allowlisted signed fields with local test Payment API Key. RFC3986 value encoding, HMAC-SHA256 constant-time comparison, six required signed business fields, exact optional signed merchant check, no raw payload or key exposure in output. Do not send raw webhook payloads to MCP; unsupported fields fail closed. Signature validity is not event-type, replay, merchant (unless signed and matched), provider transaction, settlement or fulfillment proof. No payout webhook support in this phase; different key and signature recipe. Sources: https://developers.kashier.io/docs/webhooks and https://developers.kashier.io/docs/payouts/webhook. 68 tools, 90 written tests (4 pending), no network coverage change. Real webhook delivery and durable inbox/replay protection pending; existing examples unchanged.

## Phase 6A — settlement reporting

Phase 5D operator acceptance: 90/90 tests, public webhook vector and three negative controls passed; actual delivery and durable replay protection unverified. Phase 6A adds four test-only settlement reporting reads: list windows, get window, get window batch with parent membership and conflicting-field checks, list settled transactions with explicit merchant identity. No standalone batch read yet (documented response lacks merchant binding), exports, settlement initiation, unbound summary, inferred currency or bank receipt proof. Strict test financial read opt-in, bounded pages, allowlisted fields. 72 tools, 94 written tests (4 pending); pinned inventory 56 network previews, 19 offline previews, 84 pending; 14 authenticated pinned observations unchanged until sandbox acceptance. Source: pinned OpenAPI Settlement reporting schemas.

## Phase 6B — balance account reporting (first batch)

Operator confirmed Phase 6A 94/94 tests and empty authenticated settlement windows and settled transactions pages. Nonempty records and detail routes remain unverified. Added account overview, parent-bound statement records and holds, and search limited to five results with independent owner checks. No account names, payout credentials, free-text statement comments, inferred currencies, exports or writes. Payments/payouts aggregate schemas are unspecified; deferred until safe shape evidence. Standalone balance record/payout details and primary payout method deferred pending ownership contract. 76 tools, 98 written tests (4 pending), 60 network previews, 19 offline, 80 pending, 16 authenticated pinned observations. Sandbox acceptance pending.

## Phase 6C — webhook metadata reads

Phase 6B operator: 98/98 tests passed; account search HTTP 403, cause unknown. Real account details/records/holds pending; no permissions expanded. Phase 6C adds three read-only tools for webhook configuration and transaction/transfer delivery metadata. Provider list spans both modes; only test records returned, explicit merchant checks and parent resource binding, no URLs, headers, payloads, response bodies, names, mutation or resend. Transfer logs additionally require financial read opt-in. Bounded collections and fixed event/status labels. 79 tools, 102 written tests (4 pending), 63 network previews, 19 offline, 77 pending, 16 authenticated pinned observations. Actual sandbox acceptance pending; no webhook delivery or signature proof from logs.

Phase 6C operator: 102/102 tests passed. Webhook list returned an object with body array instead of documented root array; added exclusive envelope compatibility while preserving all tenant/mode checks. Transaction webhook record lookup failed MERCHANT_MISMATCH; exact cause and location unknown. Added local read-only parent probe showing fixed field types and comparisons, no raw data or ownership acceptance. Run `node --env-file=.env scripts/probe-webhook-parent.mjs <transactionId>` with an existing test transaction ID. Two new tests pending (104 written). No new tools or coverage; no new verified endpoints. No live access, mutations or permission changes.

Phase 6C operator: 104/104 tests passed; webhook configuration returned zero test items (raw list size unknown). Parent transaction detail lacked merchantId and merchantPayformanceId, but exact transactionId matched and merchantOrderId and nested order.orderId were present. Added bounded independent order binding only for missing merchantId, requiring financial read opt-in, explicit matching merchant on order, exact reference/order ID and unique transaction membership; explicit mismatches fail closed. No transfer relaxation, no mutations. 107 written tests (3 pending), 17 normalized authenticated pinned observations, transaction webhook delivery acceptance pending. Coverage unchanged.

Phase 6C operator: 107/107 tests passed, transaction webhook record tool returned HTTP 404 twice. Failing request not identified by existing diagnostics. Added allowlisted request-stage labels preserving error code/status (transaction detail, transfer detail, order ownership, webhook configuration, delivery records). No new requests, retries, alternate hosts or ownership relaxation. 110 written tests (3 pending); no new API observation or coverage. A delivery-record 404 remains an error, not an empty list.

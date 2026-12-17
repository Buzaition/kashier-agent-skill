# Kashier MCP roadmap

Preserve the community-maintained agent skill and add a separate executable MCP package. This repository is public: no merchant secrets, production records, or actual customer information may enter it.

## Gate 0: API inventory (enumeration complete; contract review pending)

Acquire the official OpenAPI file from https://developers.kashier.io/openapi.yaml, pin its SHA-256 and version, resolve references, enumerate every operation, and classify each as read, sandbox write, live write, sensitive or unsupported. Record exact server origin, auth scheme, input/output schema, required merchant role, test availability and source. Do not auto-expose raw endpoint execution. Coverage = accounted-for documented operations / total documented operations, with implemented and sandbox-verified counts reported separately.

Modules to inventory: sessions, transactions, order operations, tokens, installments, links, pages, customers, recurring payments, payouts, beneficiaries, balances, settlements, instant settlements, products, categories, POS, terminals, webhooks, credentials and access. Exact endpoint counts depend on the pinned spec and enabled merchant products.

## Gate 1: local foundation (preview)

Local Node stdio MCP, fixed sandbox origin, configuration status and docs pointers, synthetic checkout and status lookup. Reuses existing checkout example. Add a dependency lock, SDK protocol smoke test, full schema contract tests and independent sandbox acceptance. All production operations disabled.

## Gate 2: verified read tools

Generate typed schema inventory and operation-specific read tools. Minimize outputs, paginate, restrict by merchant and environment, test authentication and error responses. Never expose card numbers, CVV, reusable tokens, secrets or raw sensitive response bodies.

## Gate 3: sandbox writes and financial operations

Add documented refund/capture/void, links, subscriptions and other supported operations individually. Enforce explicit operator approval, idempotency where documented, durable attempt records, decimal arithmetic, status reconciliation, rate limits and audit logs. Mock failure modes and perform sandbox tests with synthetic data. No blind retries.

## Gate 4: production authorization

Default deny. Require separate credentials, merchant-scoped least privilege, trusted human approval bound to exact operation/amount/currency/merchant and expiry, single-use authorization outside model control, independent reconciliation and redacted audit trail. Provider-side credential management and payout functions require additional review; never return secrets. No arbitrary HTTP proxy.

## Gate 5: packaging and remote hosting

Bundle existing skill with verified MCP manifest for Codex, Claude Code and other supported clients. Publish only after lockfile, license, security review and install tests. Evaluate Cloudflare Workers remote transport, OAuth, encrypted tenant-scoped secret storage, D1 audit logs and provider IP allowlist compatibility. Do not deploy publicly until authentication and isolation tests pass.

## Current blockers

Pinned OpenAPI v3 snapshot now enumerated: 159 operations, 132 paths, 21 modules. Git blob e0e1aa4eb6dbe4832b0c442c4e6403a103a92752. Nine sandbox/test-origin previews, 150 pending review, zero sandbox-verified and zero production-enabled. Authentication/schema/risk review of remaining operations is incomplete. GET is not proof of read-only behavior (e.g. save-import and export operations). The source declares a proprietary license: verify redistribution permission. No real sandbox credentials provided, no live calls performed. All non-preview operations remain unimplemented.

Phase 3A: five public reference operations and two synthetic order/transaction reads added. Mock verification pending. No transaction-detail or export endpoint enabled; no financial mutations added.

Phase 3A validation: operator reported 11/11 tests passing on Windows and a successful public bank constants call (46 entries) on 2026-12-16. Phase 3B adds offline order-operation previews only: 9 network endpoint previews, 5 offline contract previews, 145 pending review. One public test-origin endpoint observed; zero authenticated sandbox acceptance. Financial mutation execution remains blocked pending provider host confirmation, authoritative remaining-amount/state verification, approval and durable reconciliation. New mock tests pending run.

Phase 3B validated by operator: 15/15 local tests and offline refund tool invocation with string amount. Phase 3C adds ten opt-in merchant-scoped read previews for links/pages/customers/products/categories. Current counts: 19 network previews, 5 offline contract previews, 135 pending review, one public endpoint observed, zero authenticated sandbox verification. No new mutations. New tests pending run.

Phase 3C operator validation: 19/19 mock tests, 24 tools discovered. Phase 3D adds 14 restricted offline CRUD contract previews (no product delete). Current counts: 19 network previews, 19 offline previews, 121 pending review. No new executable writes; new tests pending. Authenticated sandbox acceptance still zero.

Phase 3D validated: operator reported 23/23 tests and offline link preview. Phase 3E.1 adds nine opt-in financial read previews; no payout or settlement mutations. 28 network previews, 19 offline previews, 112 pending. Standard settlement reporting live-only; do not route to production. Test availability and provider response contracts remain unverified. New tests pending.

Phase 3E.1 operator validation: 27/27 tests; authenticated payment-link and balance-account lists returned successful empty results. Phase 3E.2 adds two fee quote previews and reports authenticated connectivity separately from full record-level sandbox validation. Current: 30 network previews, 19 offline, 110 pending; one public and two authenticated endpoints observed, no full sandbox acceptance or production operations. New tests pending. No transfer or settlement creation enabled.

Phase 3E.2 local tests 31/31 passed; authenticated customers list succeeded (empty). Product list and payment fee quote failed with generic errors. Diagnostic patch keeps strict validation and exposes fixed codes/status/shape types only; retest required. Three authenticated endpoints observed. No new network operations or production access.

Diagnostic retest: 35/35 tests passed. Product list has observed body[] envelope; compatibility patch retains all identity checks. Payment fee quote has unconfirmed field names; local operator-only shape probe added, no financial value mapping guessed. Retest pending, coverage unchanged.

Operator confirmed 36/36 tests and product compatibility. Payment fee shape observed: amount and originalAmount numeric; no semantic mapping confirmed. Added local read acceptance batch for five merchant lists and two synthetic fee inputs, with minimized reports. Four authenticated empty-list connections, no new API coverage or production operations. New tests pending.

Operator reported 39/39 tests and five connected authenticated list endpoints; categories nested envelope unconfirmed. Fee numeric alternate response observed twice; no fee semantics inferred. Added local category shape probe and separate fee observation tool. New regression test pending. Coverage counts unchanged.

40/40 tests passed per operator. Category probe confirmed data.docs and nested pagination, so category-only compatibility added with regression checks. Retest pending. Other coverage unchanged.

Phase 4A: operator confirmed 41/41 tests and category list acceptance. Added eight test-only reads (installments, event catalog, discounts, payout schedulers/batches/lookup), no money movement. 38 network previews, 19 offline, 102 pending; six authenticated empty-list observations. Four new mock tests pending; real extended calls unverified. Full record-level sandbox verification remains zero.

Phase 4A: operator confirmed 45/45 tests; discount list connected (empty), webhook events observed body[] envelope and patched, installment banks HTTP 404 on documented test route (cause unknown). Two regression tests pending. No new execution or coverage counts; seven authenticated list observations. Current online reference appears expanded beyond pinned inventory; reconcile a fresh spec before claiming full coverage.

47/47 tests passed per operator. Webhook catalog still rejects event object; bounded local shape probe added without changing event parser. Two probe tests pending; no new API operations or production access.

49/49 tests passed. Webhook probe returned 11 well-shaped records, including two with unknown literals. Catalog parser now accepts bounded descriptive identifiers instead of hard-coding two resource families. No mutation authorization changes. New regression test and actual MCP retest pending.

Phase 4B: 50/50 tests and 11 webhook catalog records confirmed by operator. Added five read-only reconciliation endpoints; strict tenant checks, no financial actions. 43 network and 19 offline previews, 97 pending; eight authenticated endpoint observations. Four new tests and actual calls pending. Session list/statistics response contracts unspecified; defer pending probe.

Phase 4C: 54/54 tests passed per operator; eligible instant settlement HTTP 401 unconfirmed cause. Added seven administration read previews and local session/statistics shape probe. 50 network, 19 offline, 90 pending. Four new tests pending, no financial execution or new verified endpoints.

Phase 4D: 58/58 tests passed, billing batch list connected. Added session and partial statistics reads and terminal shape probe. 52 network, 19 offline, 88 pending; 3 new tests pending.

Phase 4D acceptance: operator confirmed 61/61 tests, four nonempty session records and partial statistics read. Eleven normalized authenticated endpoint observations; one nonempty merchant record-read endpoint. Added terminal data[] compatibility and five observed stats counters; two tests pending. Full financial verification remains unconfirmed; coverage unchanged.

Phase 5A: 63/63 tests passed per operator. Terminal and six-field partial statistics accepted. Added three evidence tools, targeted refund offline preview and strict missing-merchant rejection. Seven new tests pending (70 written); 62 tools; 12 authenticated endpoint observations. Additional session lifecycle GET/PATCH reference routes unverified and excluded from pinned inventory. No new financial execution.

70/70 tests passed per operator. Session inspection and exact order read connected; capture consistency still requires review. Added redacted reason codes and blocker counts, no acceptance predicate relaxed. 72 tests written (2 pending), 14 authenticated endpoint observations, 3 nonempty merchant record-read endpoints. No new operations or financial execution.

Phase 5A: 72/72 tests passed; observed 3DS challenge history explains false review. Narrow observed authentication-pattern compatibility added, all financial predicates retained. Three new regression tests pending (75 written); real capture verification retest required. No new execution or coverage claims.

Phase 5A: operator confirmed 75/75 tests and independent sandbox capture verification. Observed fully refunded session with retained CAPTURED order and two successful refunds matching the original capture. Added narrow full-refund status compatibility; exact transaction evidence remains mandatory. Two regression tests pending (77 written); actual refund verification pending. No settlement or execution claims.

Phase 5A acceptance: 77/77 tests and both actual refund reads verified, no settlement proof. Phase 5B adds two reference session route contracts outside pinned inventory: strict GET lifecycle preview and non-executable PATCH preview, plus separate catalog tool. 65 tools, 81 written tests (4 pending), actual GET compatibility pending. No new write execution; pinned coverage unchanged.

Phase 5B: 81/81 tests passed; one refunded lifecycle read matched, one paid lifecycle read HTTP 400 unknown cause. Added partial reference-route acceptance record and bounded local read-only matrix. 83 tests written (2 pending). No PATCH, no full provider verification, no change to pinned coverage.

Phase 5B acceptance matrix: 83/83 tests passed, documented payment read 4/4, reference lifecycle 1/4 (refunded matched, three paid HTTP 400; cause unknown). Keep partial acceptance, PATCH disabled. Phase 5C offline diagnostic guidance implemented, 66 tools and 86 written tests (3 pending). No new API calls or coverage.

Phase 5C accepted: 86/86 tests and diagnostic tool output confirmed. Phase 5D adds two offline payment webhook signature tools, strict minimized signed field validation and public vector. 68 tools, 90 written tests (4 pending); actual provider delivery and durable replay protection pending. No payout signature support or write execution. Pinned coverage unchanged.

Phase 5D accepted offline: 90/90 tests and public vector self-test passed; actual delivery/replay protection pending. Phase 6A four settlement reporting reads implemented, parent-bound batch, strict tenant checks, no exports or execution. 72 tools, 94 written tests (4 pending), 56 network previews, 19 offline previews, 84 pending. Sandbox acceptance pending.

Phase 6A operator acceptance: 94/94 tests, two authenticated empty settlement lists; nonempty and detail acceptance pending. Phase 6B first batch: four account reads implemented, exact parent ownership and bounded verified search. Aggregates and sensitive details deferred. 76 tools, 98 written tests (4 pending), 60 network previews, 19 offline, 80 pending, 16 authenticated pinned endpoint observations.

Phase 6B: 98/98 tests, account search HTTP 403 (cause unknown), sandbox acceptance blocked. Phase 6C adds three read-only webhook metadata tools with test-mode filtering and parent ownership checks, no secrets or resend. 79 tools, 102 written tests (4 pending); 63 network previews, 19 offline, 77 pending. No new authenticated observation yet.

Phase 6C: 102/102 tests passed; webhook list body envelope observed, parent/record merchant mismatch unresolved. Added exclusive body compatibility and local redacted parent structural probe. 104 written tests (2 pending). No ownership relaxation, new tools or coverage claims.

Phase 6C: 104/104 tests, zero test webhook configurations returned. Transaction detail missing merchant identity; added independent exact owned-order binding, with no fallback for explicit mismatches. 107 written tests (3 pending), 17 authenticated pinned observations, delivery record acceptance pending.

Phase 6C: 107/107 tests, two HTTP 404 responses for transaction webhook record tool, unknown failing request. Stage-labelled diagnostics added; 110 tests written (3 pending). No route changes or ownership relaxation. Acceptance remains partial.

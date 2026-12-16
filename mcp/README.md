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
- kashier_get_sandbox_session: test status only, checks merchant and session identity before returning a minimized result.

No test credentials are required for mock tests. Real sandbox requests have not been verified. No production readiness claim. Existing skill and examples remain available.

## Contract sources

https://developers.kashier.io/docs/api-reference/payment-sessions/createPaymentSession
https://developers.kashier.io/docs/api-reference/payment-sessions/getPaymentSessionById
https://developers.kashier.io/docs/get-started/secret-keys
https://developers.kashier.io/openapi.yaml

Full OpenAPI content could not be retrieved during this change; endpoint contracts must be reviewed against a pinned copy before expansion. See ../docs/MCP_ROADMAP.md.

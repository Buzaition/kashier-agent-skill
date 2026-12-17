# Kashier Agent Skill

An unofficial, community-maintained Agent Skill for secure Kashier payment integrations in Codex, Claude Code and Google Antigravity.

## Install

Clone the repository, then copy the entire `skills/kashier` directory into your project's supported skills directory:

| Agent | Project directory |
|---|---|
| Codex | `.agents/skills/kashier/` |
| Claude Code | `.claude/skills/kashier/` |
| Antigravity | `.agent/skills/kashier/` (check your installed version's documentation) |

Restart or reload the agent if necessary. Ask: "Use the kashier skill to integrate hosted checkout and verified webhooks in this project."

See [Agent Skills specification](https://agentskills.io/specification) and your agent's current installation documentation.

## Scope
Payment sessions, hosted checkout, webhook verification, reconciliation, refunds, payment links, recurring payments, authorization/capture, troubleshooting and production audits. API details must be checked against current official Kashier documentation.

## Status
Initial documentation-based release; runtime compatibility and payment sandbox acceptance have not been independently verified. No credentials required to install. This is not an official Kashier SDK or an endorsement.

[Arabic README](README.ar.md) · [Skill](skills/kashier/SKILL.md) · [Security](SECURITY.md)

## MCP development preview

See [local Kashier MCP](mcp/README.md) and the [implementation roadmap](docs/MCP_ROADMAP.md). The existing skill remains independently installable. The MCP is sandbox-only and not production ready.

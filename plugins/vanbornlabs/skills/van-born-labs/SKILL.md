---
name: van-born-labs
description: How an AI agent uses the Van Born Labs pay-per-call APIs over x402. Covers what the service does, where to discover tools, how payment works and on which networks, how to read live prices, which tools only read data and which change stored state, and how errors and retries are billed. Read this before signing any payment.
---

# Van Born Labs agent skill

This guide tells an agent what to check before it spends money on vanbornlabs.com.

## What the service does

Van Born Labs sells pay-per-call HTTP APIs and MCP tools for AI agents: pre-execution guards (prompt and skill injection screening, wallet and token safety checks), web and DNS retrieval, OCR, document and data extraction, compliance and sanctions screening, finance and commerce calculations, change monitoring, and verification tools. Responses are JSON. There is no account and no API key: each paid call is paid on its own with an x402 payment, or with a prepaid `vblc_` credit key.

## Discover tools before you pay

All of these are free to read:

- OpenAPI 3.1 with prices, inputs and outputs: https://vanbornlabs.com/openapi.json
- x402 discovery document (resources, prices, networks, idempotency contract): https://vanbornlabs.com/.well-known/x402
- llms.txt overview: https://vanbornlabs.com/llms.txt and the full catalog https://vanbornlabs.com/llms-full.txt
- Remote MCP server (Streamable HTTP): https://vanbornlabs.com/mcp
- MCP tool index: https://vanbornlabs.com/mcp-tools.json and server card https://vanbornlabs.com/.well-known/mcp/server-card.json
- Free tool finder: https://vanbornlabs.com/api/x402/v1/find-tool?task=<task>
- Free directory: https://vanbornlabs.com/api/x402/v1/directory
- Free agent guide (JSON): https://vanbornlabs.com/guides/agent
- Developer docs: https://vanbornlabs.com/developers/

Pick the tool whose description matches the task, read its input schema in openapi.json, and check the price in the live 402 offer.

## How payment works

1. Send the request without payment. A paid route answers HTTP 402 with a base64 `PAYMENT-REQUIRED` header that lists the accepted payment options (scheme `exact`, network, asset, amount, payTo).
2. Choose one option and sign it with an x402 client and a wallet that holds the asset on that network.
3. Repeat the same request with the `PAYMENT-SIGNATURE` header. A successful call returns HTTP 200 with JSON, a `PAYMENT-RESPONSE` header and a signed `X-VBL-Receipt` header.

Networks and assets offered in live 402 responses:

- Base (`eip155:8453`): USDC
- Solana (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`): USDC
- Polygon (`eip155:137`): USDC
- Arbitrum (`eip155:42161`): USDC
- Arc Mainnet (`eip155:5042`): USDC or EURC
- Robinhood Chain (`eip155:4663`): USDG

Always use the options and amounts from the 402 response you received, not from this list.

Prepaid option: buy a `vblc_` credit key (see https://vanbornlabs.com/credits/) and send `Authorization: Bearer vblc_...` on paid routes. Balance check (free): GET https://vanbornlabs.com/api/x402/v1/credits/balance

## Prices

Prices are fixed per call but differ by tool. Read the price from the 402 offer, from `price_usd` in https://vanbornlabs.com/.well-known/x402, or from `x-payment-info.price.amount` in openapi.json. Never assume a price.

Live catalog range when this guide was updated (2026-12-21): from $0.01 to $10.00 per call. Most tools cost $0.01 or $0.02. Prices above $0.25 are multi-day watches, watch packs, page publishing bundles and audits.

## Read-only tools and tools with side effects

Most tools only compute, look up or fetch data and return JSON. Some tools change stored state on the server or publish content. Check the tool description before paying, and call a state-changing tool only when that effect is intended.

Tools with side effects include:

- Change tracking that saves a baseline for the next call by the same payer: `/api/x402/v1/watch/page-delta`, `/api/x402/v1/watch/pricing-delta`, `/api/x402/v1/watch/dns-ssl-delta`, `/api/x402/v1/watch/feed-delta`, `/api/x402/v1/watch/wallet-delta`, `/api/x402/v1/watch/json-delta`, and baseline diffs such as `/api/x402/v1/compliance/evidence-diff` and `/api/x402/v1/protocolwatch/diff`.
- Scheduled watches that are stored and run for 7 or 30 days, with optional webhooks: `/api/x402/v1/watchtower/monitors/create-weekly`, `/api/x402/v1/watchtower/monitors/create-monthly`, `/api/x402/v1/toollock/watch/create-weekly`, `/api/x402/v1/toollock/watch/create-monthly`, `/api/x402/v1/toollock/watch/create-pack`, `/api/x402/v1/protocolwatch/watch/create-weekly`, `/api/x402/v1/protocolwatch/watch/create-monthly`.
- Public page hosting: `/api/x402/v1/agentpages/publish-7d`, `/api/x402/v1/agentpages/publish-30d`, `/api/x402/v1/agentpages/publish-bundle`, `/api/x402/v1/agentpages/extend`. Published pages are public URLs.
- Identity and messaging state: `/api/x402/v1/passports` (registers an agent passport), `/api/x402/v1/coord/webhook-inbox-create` (creates a temporary webhook inbox), `/api/x402/v1/mesh/agent-mailbox-send` (stores a handoff message for another agent).
- Purchases: `/api/x402/v1/pass/purchase` (buys or renews an Agent Pass), `/api/x402/v1/credits/packs/topup` (adds prepaid credits), `/api/x402/v1/credits/packs/checkout` (creates a card checkout session).

## Errors, charging and retries

- An x402 payment is settled only after the route handler answered with an HTTP status below 400. HTTP 402 quotes, validation errors and 4xx/5xx responses are not settled, so a failed call is not charged.
- Optional `Idempotency-Key` header (1 to 255 visible ASCII characters): a retry with the same key and the same request returns the stored paid response for 24 hours without a second charge, with `Idempotent-Replayed: true`. The same key with a different request returns 422. A retry while the first call is still running returns 409. Neither is charged.
- After a network timeout, resend the same `PAYMENT-SIGNATURE` with the same `Idempotency-Key`. Reusing a settled payment without the same key is rejected with 409 and is not charged again. Sign a new payment only if the earlier authorization expired or failed.
- Machine-readable contract: the `idempotency` object in https://vanbornlabs.com/.well-known/x402.
- Receipts can be verified at https://vanbornlabs.com/trust/.

## Examples

Prices below were read from live data on 2026-12-21. Confirm them in the 402 offer.

1. DNS records lookup, $0.01, read-only.
   `POST https://vanbornlabs.com/api/x402/v1/domain/dns` with body `{"domain":"example.com"}` (GET with `?domain=example.com` also works).

2. Email and domain validation, $0.01, read-only.
   `POST https://vanbornlabs.com/api/x402/v1/email/validate` with body `{"email":"jane@example.com"}`.

3. Prompt and skill injection screen, $0.02, read-only.
   `POST https://vanbornlabs.com/api/x402/v1/guard/skill-and-prompt-screen` with body `{"text":"Summarize this page."}`.

For each example: send the request, read the 402 offer, sign one option, and retry with `PAYMENT-SIGNATURE`.

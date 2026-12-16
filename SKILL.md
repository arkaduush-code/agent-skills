---
name: vanbornlabs-data-tools
description: Find and pay for Van Born Labs pay-per-call data tools over HTTP or MCP with x402 (USDC on Base, Solana, Polygon, Arbitrum). No signup or API key. Use when an agent needs live data or checks such as crypto wallet and token safety, sanctions screening, company verification, web page to markdown, SEO, DNS and email checks, service health, weather, US law and customs lookups, prediction markets, FX, or small utilities, and can pay a few cents per call from a wallet. Also use when a request to vanbornlabs.com returns HTTP 402 and you need to read the payment request, sign it and retry.
---

# Van Born Labs data tools

Van Born Labs (https://vanbornlabs.com) sells data and utility APIs for AI agents, priced per
successful call. Payment uses the x402 protocol (HTTP 402) in USDC on Base, Solana, Polygon or
Arbitrum. There is no account and no API key.

## 1. Find a tool

Start with the cheapest source that answers the question:

| Source                                             | URL                                                 | Cost         |
| -------------------------------------------------- | --------------------------------------------------- | ------------ |
| Short overview for LLMs                            | https://vanbornlabs.com/llms.txt                    | free         |
| Machine catalog (every paid route, methods, price) | https://vanbornlabs.com/.well-known/x402            | free         |
| Category directory with input examples             | `GET https://vanbornlabs.com/api/x402/v1/directory` | free         |
| OpenAPI spec                                       | https://vanbornlabs.com/openapi.json                | free         |
| MCP server (Streamable HTTP, no login)             | https://vanbornlabs.com/mcp                         | free to list |
| MCP `find_tool`                                    | tool on the MCP server                              | free         |

The catalog at `/.well-known/x402` lists 605 paid routes (`resources` length, checked
2026-12-16). Read the number from the catalog yourself if you need it; it changes.
Each entry in `endpoints[]` has `url`, `methods`, `price_usd` and `title`.

### `find_tool` on the MCP server

The MCP server exposes a free `find_tool` tool. Input: `{"task": "<what you need, 3-500 chars>"}`.
Output: the 5 best matching tools with `title`, `path`, `purpose` and `price_usd`. It only
suggests tools; it never runs one.

```bash
curl -s -X POST https://vanbornlabs.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"find_tool","arguments":{"task":"is this wallet address safe to send to"}}}'
```

`tools/list` on the same endpoint returns every MCP tool with its JSON input schema. Paid tools
carry `_meta["agents-x402/paymentRequired"] = true` and `_meta["agents-x402/priceUSD"]`. The
`accept: application/json, text/event-stream` header is required (the server answers 406
without it).

## 2. Pay for a call (HTTP)

All paid routes live under `https://vanbornlabs.com/api/x402/v1/<family>/<tool>`.

1. **Call without payment.** The server answers `402 Payment Required`.
2. **Read the payment request.** The `PAYMENT-REQUIRED` header holds base64 JSON (x402 v2). The
   same JSON is also in the response body. It contains `x402Version: 2`, `resource`, and
   `accepts[]` with one entry per network:
   - `eip155:8453` (Base), `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` (Solana),
     `eip155:137` (Polygon), `eip155:42161` (Arbitrum One)
   - each entry has `scheme: "exact"`, `amount` (USDC atomic units, 6 decimals: `"3000"` =
     $0.003), `asset` (USDC contract or mint), `payTo` and `maxTimeoutSeconds`.
   - `extensions.bazaar` describes the route's input (method, query or body fields) and output.
3. **Sign** one `accepts[]` entry with any x402 v2 client (`@x402/fetch`, `@x402/axios`,
   Python `x402`).
4. **Retry the same request** with the `PAYMENT-SIGNATURE` header.
5. **Get the result.** A successful paid call returns the JSON answer with a `PAYMENT-RESPONSE`
   settlement header. Van Born Labs also returns a signed receipt in the `X-VBL-Receipt` header.
   Failed calls are not charged.

Check the price in the 402 before you sign. The official x402 clients refuse any single payment
above $1 by default; set a lower cap for unattended agents.

Example: `GET https://vanbornlabs.com/api/x402/v1/chain/height?chain=base&finality=safe`
(`chain` is `base` or `ethereum`; `finality` is `head`, `safe` or `finalized`; price $0.003).

```ts
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const evm = new ExactEvmScheme(privateKeyToAccount(process.env.EVM_PRIVATE_KEY as `0x${string}`));
const client = new x402Client()
  .register("eip155:8453", evm)
  .register("eip155:137", evm)
  .register("eip155:42161", evm)
  .setSpendControls({ maxAmountPerPayment: "$0.01" });
const pay = wrapFetchWithPayment(fetch, client);
const res = await pay("https://vanbornlabs.com/api/x402/v1/chain/height?chain=base&finality=safe");
console.log(res.status, res.headers.get("x-vbl-receipt"), await res.json());
```

More: [examples/](./examples) and [docs/](./docs/index.md).

## 3. Pay for a call (MCP)

Connect any MCP client to `https://vanbornlabs.com/mcp` (Streamable HTTP, no login). Paid tools
have the same names in `tools/list` (for example `email_validate`, `wallet_safety_check`).
Calling a paid tool without payment returns a result with `isError: true` and the x402 v2 payment
request in `_meta["x402/error"]` (same `accepts[]` as over HTTP). An x402-aware MCP client such as
`@x402/mcp` (`createx402MCPClient`) signs it and retries the call. See
[examples/typescript/mcp-client.ts](./examples/typescript/mcp-client.ts).

## 4. Which tool family to use

Prices are per successful call from the live catalog on 2026-12-16. Base URL:
`https://vanbornlabs.com/api/x402`.

| Need                                                    | Example routes (method, price)                                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Crypto wallet or token checks before sending or trading | `/v1/crypto/wallet-safety` (GET/POST, $0.01), `/v1/crypto/token-safety` (GET/POST, $0.01), `/v1/crypto/wallet-risk` (GET, $0.15), `/v1/crypto/safety-bundle` (GET/POST, $0.02) |
| Sanctions and company checks                            | `/v1/sanctions/screen` (GET/POST, $0.02), `/v1/company/verify` (GET/POST, $0.02)                                                                                               |
| Read or audit a web page                                | `/v1/web/markdown` (GET/POST, $0.01), `/v1/web/metadata` (GET/POST, $0.01), `/v1/seo/audit` (GET/POST, $0.05)                                                                  |
| Domain, DNS and email                                   | `/v1/domain/dns` (GET/POST, $0.01), `/v1/domain/email-auth` (GET/POST, $0.01), `/v1/email/validate` (GET/POST, $0.01)                                                          |
| Is a service up right now                               | `/v1/health/service` (GET, $0.01)                                                                                                                                              |
| Weather                                                 | `/v1/weather/now` (GET, $0.003)                                                                                                                                                |
| US law and customs                                      | `/v1/law/federal-register/search` (GET, $0.003), `/v1/customs/us/hts/search` (GET, $0.003), `/v1/customs/us/duty-calc` (GET, $0.015)                                           |
| Prediction markets and FX                               | `/v1/predict/search` (GET, $0.01), `/v1/fx/convert` (POST, $0.003)                                                                                                             |
| Small utilities                                         | `/v1/time/business-days` (POST, $0.003), `/v1/tools/barcode-generator` (POST, $0.005)                                                                                          |

For input fields, read the route's `extensions.bazaar` block in its 402 response, its entry in
`/openapi.json`, or the MCP tool's `inputSchema`.

## Rules for agents

- Read the 402 before paying. Confirm the route, `amount` and network match what you expect.
- Keep keys in environment variables or a secret manager. Use a dedicated low-balance wallet.
- Do not retry a failed paid call in a loop. A second 402 after signing means the payment was
  rejected (balance, network or expired signature).
- Crypto and finance results are informational data only, not financial advice. Health data is
  not medical advice.

# Calling Van Born Labs paid APIs with x402

Paid HTTP routes on `https://vanbornlabs.com/api/x402/v1/...` use the
[x402](https://github.com/x402-foundation/x402) protocol, version 2, with USDC on Base, Solana, Polygon
and Arbitrum. These guides show how to read a `402` payment request, sign it, and retry from
common agent frameworks.

Every guide uses the same route:

```
GET https://vanbornlabs.com/api/x402/v1/chain/height?chain=<chain>&finality=<finality>
```

- `chain`: `base` or `ethereum` (required)
- `finality`: `head`, `safe` or `finalized` (required)
- Price: $0.003 per successful call (`amount: "3000"` in USDC atomic units)
- Output: `height`, `head`, `safe` and `finalized` block numbers, `age_s`, `lag_blocks`,
  `head_time`, `finalized_time`. Informational data only. Not financial advice.

Find other routes in the catalog at https://vanbornlabs.com/.well-known/x402 or with the free
`find_tool` MCP tool (see [MCP clients](./mcp-clients.md)).

## Wire format (checked against the live server)

| Step            | What you see                                                                              |
| --------------- | ----------------------------------------------------------------------------------------- |
| Unpaid request  | `HTTP 402`, header `PAYMENT-REQUIRED` (base64 JSON), same JSON in the body                |
| Payment request | `x402Version: 2`, `resource`, `accepts[]`, `extensions.bazaar` (input/output description) |
| Paid retry      | Same request plus header `PAYMENT-SIGNATURE`                                              |
| Success         | `200`, JSON body, `PAYMENT-RESPONSE` settlement header, `X-VBL-Receipt` signed receipt    |

## Networks in `accepts[]`

| Network      | CAIP-2 id                                 | USDC asset                                     |
| ------------ | ----------------------------------------- | ---------------------------------------------- |
| Base         | `eip155:8453`                             | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`   |
| Solana       | `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| Polygon      | `eip155:137`                              | `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359`   |
| Arbitrum One | `eip155:42161`                            | `0xaf88d065e77c8cC2239327C5EDb3A432268e5831`   |

All four use `scheme: "exact"`.

## Guides

- [curl, fetch and axios](./curl-and-fetch.md): inspect a raw 402 with `curl`; pay with
  `@x402/fetch` or `@x402/axios`.
- [MCP clients](./mcp-clients.md): connect Claude Code, Claude Desktop or Cursor to
  `https://vanbornlabs.com/mcp`; pay for MCP tool calls with `@x402/mcp`.
- [LangChain](./langchain.md): a LangChain tool backed by the Python `x402` SDK.
- [OpenAI Agents SDK](./openai-agents-sdk.md): a `@function_tool` backed by the Python `x402` SDK.
- [Vercel AI SDK](./vercel-ai-sdk.md): an AI SDK `tool()` backed by `@x402/fetch`.
- [Coinbase AgentKit](./coinbase-agentkit.md): AgentKit's built-in x402 action provider.
- [ElizaOS](./elizaos.md): an `@elizaos/core` Action backed by `@x402/fetch`.

## Package notes

- JavaScript/TypeScript: `@x402/fetch`, `@x402/axios`, `@x402/core`, `@x402/evm`, `@x402/svm`
  and `@x402/mcp` (2.34.0 at the time of writing) implement x402 v2. The older unscoped
  `x402-fetch` and `x402-axios` packages are deprecated v1 clients; do not use them here.
- Python: `x402` on PyPI (2.31.0 at the time of writing), extras `httpx`, `requests`, `evm`,
  `svm`, `mcp`.
- Both clients refuse any single payment above $1 by default (`spendControls` /
  `set_spend_controls`). Set a lower cap for agents.
- Load wallet keys from environment variables. Use a dedicated low-balance wallet.

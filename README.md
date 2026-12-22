# agent-skills

An Agent Skill plus examples and guides for using [Van Born Labs](https://vanbornlabs.com)
pay-per-call data tools from AI agents. Tools are paid per successful call with x402 (HTTP 402)
in USDC on Base, Solana, Polygon or Arbitrum. No signup and no API key.

## Install the skill

```bash
npx skills add arkaduush-code/agent-skills
```

Or copy [`SKILL.md`](./SKILL.md) into your agent's skills folder.

## Install as a plugin (MCP server + skill)

This repo is also a plugin marketplace. The `vanbornlabs` plugin in
[`plugins/vanbornlabs`](./plugins/vanbornlabs) connects the remote MCP server
`https://vanbornlabs.com/mcp` and adds the skill.

Claude Code:

```text
/plugin marketplace add arkaduush-code/agent-skills
/plugin install vanbornlabs@vanbornlabs
```

Cursor: [Add the MCP server](cursor://anysphere.cursor-deeplink/mcp/install?name=vanbornlabs&config=eyJ1cmwiOiJodHRwczovL3ZhbmJvcm5sYWJzLmNvbS9tY3AifQ==),
or put `{"mcpServers":{"vanbornlabs":{"url":"https://vanbornlabs.com/mcp"}}}` in
`~/.cursor/mcp.json`.

Listing tools and `find_tool` are free. Paid tools return x402 payment instructions.

## What the skill covers

- Finding tools: [llms.txt](https://vanbornlabs.com/llms.txt), the
  [x402 catalog](https://vanbornlabs.com/.well-known/x402),
  [OpenAPI](https://vanbornlabs.com/openapi.json), and the free `find_tool` tool on the
  [MCP server](https://vanbornlabs.com/mcp).
- Paying: call → `402` with `PAYMENT-REQUIRED` (x402 v2) → sign with an x402 client → retry with
  `PAYMENT-SIGNATURE` → JSON result plus `PAYMENT-RESPONSE` and `X-VBL-Receipt` headers.
- Which tool family to use for a task, with real routes and prices.

## Examples

[`examples/`](./examples):

- `curl/inspect-402.sh`: decode a live 402 and call `find_tool`, without paying
- `python/chain_height.py`: pay with the `x402` Python SDK
- `typescript/fetch-chain-height.ts`: pay with `@x402/fetch`
- `typescript/mcp-client.ts`: pay for an MCP tool call with `@x402/mcp`
- `mcp/`: config for Claude Code, Cursor and Claude Desktop

## Framework guides

[`docs/`](./docs/index.md): curl/fetch/axios, MCP clients, LangChain, OpenAI Agents SDK,
Vercel AI SDK, Coinbase AgentKit, ElizaOS.

## Safety

Keys come from environment variables only. Use a dedicated wallet with a small USDC balance and
set a per-payment cap in your x402 client. Crypto and finance results are informational data only,
not financial advice.

## License

[MIT](./LICENSE)

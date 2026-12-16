# MCP clients

Van Born Labs runs a hosted MCP server at `https://vanbornlabs.com/mcp` (Streamable HTTP, no
login). `tools/list` returns every tool with its JSON input schema. Free tools such as
`find_tool` run directly. Paid tools return an x402 payment request that the client must sign.

## Connect a client

**Claude Code**

```bash
claude mcp add --transport http vanbornlabs https://vanbornlabs.com/mcp
```

**Claude Desktop**: Settings → Connectors → Add custom connector, URL
`https://vanbornlabs.com/mcp`. Or run the `mcp-remote` stdio bridge from
`claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows:
`%APPDATA%\Claude\`):

```json
{
  "mcpServers": {
    "vanbornlabs": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://vanbornlabs.com/mcp"]
    }
  }
}
```

**Cursor**: add the same `mcpServers` entry to `~/.cursor/mcp.json`.

Ready-made files are in [examples/mcp](../examples/mcp).

## Find a tool

`find_tool` is free. Input `{"task": "..."}` (3-500 characters). Output: the 5 best matching tools
with `title`, `path`, `purpose` and `price_usd`. It never runs a tool.

```bash
curl -s -X POST https://vanbornlabs.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"find_tool","arguments":{"task":"validate an email address"}}}'
```

The `accept` header must list both `application/json` and `text/event-stream`; without it the
server answers `406`.

## What a paid tool returns without payment

Paid tools are marked in `tools/list` with `_meta["agents-x402/paymentRequired"]: true` and
`_meta["agents-x402/priceUSD"]`. Called without payment, they return:

```json
{
  "isError": true,
  "_meta": {
    "x402/error": {
      "x402Version": 2,
      "error": "Payment required to access this tool",
      "resource": { "url": "https://vanbornlabs.com/mcp?tool=email_validate", "...": "..." },
      "accepts": [{ "scheme": "exact", "network": "eip155:8453", "amount": "10000", "...": "..." }]
    }
  }
}
```

`accepts[]` lists the same four networks as the HTTP routes. Plain MCP clients show this as a
tool error; they do not sign payments.

## Pay for MCP tool calls with `@x402/mcp`

`@x402/mcp` (2.34.0 at the time of writing) wraps the MCP SDK client. On a payment request it
signs an `accepts[]` entry and retries the call with the payment in `_meta["x402/payment"]`.

```bash
npm install @x402/mcp @x402/core @x402/evm @modelcontextprotocol/sdk viem
```

```ts
import { createx402MCPClient } from "@x402/mcp";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { privateKeyToAccount } from "viem/accounts";

const key = process.env.EVM_PRIVATE_KEY;
if (!key) throw new Error("EVM_PRIVATE_KEY is required");
const evmScheme = new ExactEvmScheme(privateKeyToAccount(key as `0x${string}`));

const mcp = createx402MCPClient({
  name: "my-agent",
  version: "1.0.0",
  schemes: [
    { network: "eip155:8453", client: evmScheme },
    { network: "eip155:137", client: evmScheme },
    { network: "eip155:42161", client: evmScheme },
  ],
  autoPayment: true,
  // Approve only small payments. Returning false makes callTool throw.
  onPaymentRequested: async ({ paymentRequired }) =>
    paymentRequired.accepts.every((a) => BigInt(a.amount) <= 20_000n),
});

await mcp.connect(new StreamableHTTPClientTransport(new URL("https://vanbornlabs.com/mcp")));
const result = await mcp.callTool("email_validate", { email: "jane@example.com" }); // $0.01
console.log(result.content, result.paymentMade, result.paymentResponse?.transaction);
await mcp.close();
```

A full script is in [examples/typescript/mcp-client.ts](../examples/typescript/mcp-client.ts).

## Error handling

- Check `isError` on every tool result. A paid-tool error with `_meta["x402/error"]` means
  payment is needed, not that the tool failed.
- Approve payments in `onPaymentRequested` only for the prices you expect.
- If you run a local stdio MCP server of your own, write logs to stderr; stdout carries the
  JSON-RPC frames.

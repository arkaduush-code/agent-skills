# Examples

Runnable examples for calling Van Born Labs pay-per-call tools with x402 v2.
Keys are read from environment variables only. Use a dedicated wallet with a small USDC balance.

| Folder                        | What it shows                                                                                                         | Pays?                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| [`curl/`](./curl)             | `inspect-402.sh`: decode a live 402 payment request, list MCP tools, call the free `find_tool`                        | No                     |
| [`python/`](./python)         | `inspect_402.py`: read a 402 offer. `chain_height.py`: pay with the `x402` Python SDK                                 | `chain_height.py` only |
| [`typescript/`](./typescript) | `fetch-chain-height.ts`: pay over HTTP with `@x402/fetch`. `mcp-client.ts`: pay for an MCP tool call with `@x402/mcp` | Yes                    |
| [`mcp/`](./mcp)               | Config for Claude Code, Cursor and Claude Desktop pointing at `https://vanbornlabs.com/mcp`                           | No (see note)          |

## curl

```bash
./curl/inspect-402.sh                                   # default route: chain/height
./curl/inspect-402.sh /api/x402/v1/email/validate        # any paid path from the catalog
```

## Python (3.10+)

```bash
cd python
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python inspect_402.py
EVM_PRIVATE_KEY=0x... python chain_height.py
```

`chain_height.py` calls `GET /api/x402/v1/chain/height?chain=base&finality=safe` ($0.003).
Set `SVM_PRIVATE_KEY` (base58 keypair) to also allow payment on Solana.

## TypeScript (Node 20+)

```bash
cd typescript
npm install
cp .env.example .env   # fill it in, or export the variables in your shell
EVM_PRIVATE_KEY=0x... npx tsx fetch-chain-height.ts
EVM_PRIVATE_KEY=0x... npx tsx mcp-client.ts
npm run typecheck
```

Both scripts set a per-payment cap (`$0.01` over HTTP, `$0.02` over MCP). The x402 clients also
refuse any single payment above `$1` by default.

## MCP clients

- **Claude Code**: `claude mcp add --transport http vanbornlabs https://vanbornlabs.com/mcp`
  (see [`mcp/claude-code.sh`](./mcp/claude-code.sh)).
- **Claude Desktop**: Settings → Connectors → Add custom connector, URL
  `https://vanbornlabs.com/mcp`. Or add the stdio bridge in
  [`mcp/claude_desktop_config.json`](./mcp/claude_desktop_config.json) to
  `claude_desktop_config.json`.
- **Cursor**: merge [`mcp/cursor.mcp.json`](./mcp/cursor.mcp.json) into `~/.cursor/mcp.json`.

The Cursor and Claude Desktop files use the `mcp-remote` npm package as a stdio-to-HTTP bridge.

Note: these clients can list tools and run free tools such as `find_tool`. A paid tool answers
with an x402 payment request (`isError: true`, details in `_meta["x402/error"]`). The client has to
sign and retry. Plain MCP clients do not sign on their own. Use
[`typescript/mcp-client.ts`](./typescript/mcp-client.ts) (`@x402/mcp`) or the HTTP routes with an
x402 client to pay.

// Connect to the hosted Van Born Labs MCP server and pay for a tool call with @x402/mcp.
//
// 1. find_tool (free) suggests tools for a task.
// 2. A paid tool call first returns an x402 payment request; the client signs and retries.
//
// Run:  EVM_PRIVATE_KEY=0x... npx tsx mcp-client.ts
import { createx402MCPClient } from "@x402/mcp";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { privateKeyToAccount } from "viem/accounts";

const evmKey = process.env.EVM_PRIVATE_KEY;
if (!evmKey) {
  console.error("Set EVM_PRIVATE_KEY in the environment.");
  process.exit(1);
}
const evmScheme = new ExactEvmScheme(privateKeyToAccount(evmKey as `0x${string}`));

const MAX_ATOMIC_USDC = 20_000n; // $0.02 (USDC has 6 decimals)

const mcp = createx402MCPClient({
  name: "vbl-example",
  version: "1.0.0",
  schemes: [
    { network: "eip155:8453", client: evmScheme },
    { network: "eip155:137", client: evmScheme },
    { network: "eip155:42161", client: evmScheme },
  ],
  autoPayment: true,
  onPaymentRequested: async ({ paymentRequired }) => {
    const offer = paymentRequired.accepts[0];
    console.error(`Payment requested: ${offer?.amount} atomic units on ${offer?.network}`);
    return offer !== undefined && BigInt(offer.amount) <= MAX_ATOMIC_USDC;
  },
});

await mcp.connect(new StreamableHTTPClientTransport(new URL("https://vanbornlabs.com/mcp")));

// Free discovery.
const found = await mcp.callTool("find_tool", { task: "validate an email address" });
console.log(JSON.stringify(found.content, null, 2));

// Paid call: email_validate costs $0.01. If onPaymentRequested returns false, callTool throws.
try {
  const result = await mcp.callTool("email_validate", { email: "jane@example.com" });
  console.log(JSON.stringify(result.content, null, 2));
  if (result.paymentMade && result.paymentResponse) {
    console.log("Settled in transaction:", result.paymentResponse.transaction);
  }
} catch (err) {
  console.error("Paid call not made:", err instanceof Error ? err.message : err);
}

await mcp.close();

# Vercel AI SDK

Call a paid Van Born Labs route from a Vercel AI SDK (`ai`) tool with `@x402/fetch`. The tool
pays the `402` in USDC and returns the JSON to `generateText` or `streamText`.

## Install

```bash
npm install ai @ai-sdk/openai zod @x402/core @x402/fetch @x402/evm viem
```

Checked with `ai` 7.1.7 and `@ai-sdk/openai` 4.0.136. Tools use `inputSchema`.

## Example

```ts
import { generateText, stepCountIs, tool } from "ai";
import { openai } from "@ai-sdk/openai";
import { z } from "zod";
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const key = process.env.EVM_PRIVATE_KEY;
if (!key) throw new Error("EVM_PRIVATE_KEY is required");

const evmScheme = new ExactEvmScheme(privateKeyToAccount(key as `0x${string}`));
const client = new x402Client()
  .register("eip155:8453", evmScheme) // Base
  .register("eip155:137", evmScheme) // Polygon
  .register("eip155:42161", evmScheme) // Arbitrum One
  .setSpendControls({ maxAmountPerPayment: "$0.01" });
const fetchWithPayment = wrapFetchWithPayment(fetch, client);

const result = await generateText({
  model: openai("gpt-4o"),
  prompt: "What is the latest safe block on Base?",
  stopWhen: stepCountIs(3),
  tools: {
    chainHeight: tool({
      description: "Get the current Base or Ethereum block height. Costs $0.003 per call.",
      inputSchema: z.object({
        chain: z.enum(["base", "ethereum"]),
        finality: z.enum(["head", "safe", "finalized"]),
      }),
      execute: async ({ chain, finality }) => {
        const url = new URL("https://vanbornlabs.com/api/x402/v1/chain/height");
        url.searchParams.set("chain", chain);
        url.searchParams.set("finality", finality);

        const response = await fetchWithPayment(url, { method: "GET" });
        if (!response.ok) return { error: `HTTP ${response.status}` };

        const settlement = response.headers.get("payment-response");
        return {
          data: await response.json(),
          settlement: settlement ? decodePaymentResponseHeader(settlement) : null,
          receipt: response.headers.get("x-vbl-receipt"),
        };
      },
    }),
  },
});

console.log(result.text);
```

## Read the 402 before paying

```ts
const probe = await fetch("https://vanbornlabs.com/api/x402/v1/chain/height");
if (probe.status === 402) {
  const header = probe.headers.get("payment-required");
  if (header) {
    const offer = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    console.log(offer.x402Version, offer.accepts);
  }
}
```

The offer is x402 v2: `accepts[]` lists Base `eip155:8453`, Solana
`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`, Polygon `eip155:137` and Arbitrum `eip155:42161`,
each with the USDC `asset`, `amount` (6 decimals) and `payTo`. The same JSON is in the body.

## How the retry works

`wrapFetchWithPayment` catches the `402`, signs an `accepts[]` entry for a registered network,
and resends the request with `PAYMENT-SIGNATURE`. On success, decode `PAYMENT-RESPONSE` with
`decodePaymentResponseHeader` and keep the `X-VBL-Receipt` header.

## Error handling

- Return `{ error }` from `execute` instead of throwing, so the model can report the failure.
- Cap multi-step loops (`stopWhen: stepCountIs(n)`) so a failing paid tool is not called again
  and again.
- Keep the spend cap at or just above the prices you expect.

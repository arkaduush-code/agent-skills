# ElizaOS

Wrap a paid Van Born Labs route in an ElizaOS `Action` with `@elizaos/core` and `@x402/fetch`.

## Install

```bash
npm install @elizaos/core @x402/core @x402/fetch @x402/evm viem
```

Checked against `@elizaos/core` 2.0.5. Put `EVM_PRIVATE_KEY` in the agent's settings or `.env`;
never in source.

## Example

```ts
import type {
  Action,
  ActionResult,
  HandlerCallback,
  IAgentRuntime,
  Memory,
  Plugin,
  State,
} from "@elizaos/core";
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

function createPaymentFetch(signingKey: `0x${string}`) {
  const evmScheme = new ExactEvmScheme(privateKeyToAccount(signingKey));
  const client = new x402Client()
    .register("eip155:8453", evmScheme) // Base
    .register("eip155:137", evmScheme) // Polygon
    .register("eip155:42161", evmScheme) // Arbitrum One
    .setSpendControls({ maxAmountPerPayment: "$0.01" });
  return wrapFetchWithPayment(fetch, client);
}

export const chainHeightAction: Action = {
  name: "VBL_CHAIN_HEIGHT",
  similes: ["BASE_BLOCK_HEIGHT"],
  description:
    "Get the latest safe Base block height from the paid Van Born Labs chain/height route.",
  validate: async (runtime: IAgentRuntime): Promise<boolean> =>
    Boolean(runtime.getSetting("EVM_PRIVATE_KEY")),
  handler: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state?: State,
    _options?: unknown,
    callback?: HandlerCallback,
  ): Promise<ActionResult> => {
    const key = runtime.getSetting("EVM_PRIVATE_KEY");
    if (typeof key !== "string") {
      return { success: false, error: "EVM_PRIVATE_KEY setting is missing." };
    }

    const url = new URL("https://vanbornlabs.com/api/x402/v1/chain/height");
    url.searchParams.set("chain", "base");
    url.searchParams.set("finality", "safe");

    const response = await createPaymentFetch(key as `0x${string}`)(url, { method: "GET" });
    if (!response.ok) {
      return { success: false, error: `Van Born Labs returned HTTP ${response.status}` };
    }

    const settlement = response.headers.get("payment-response");
    const data = await response.json();
    if (callback) await callback({ text: JSON.stringify(data) });

    return {
      success: true,
      text: "Base block height fetched.",
      data: {
        result: data,
        settlement: settlement ? decodePaymentResponseHeader(settlement) : null,
        receipt: response.headers.get("x-vbl-receipt"),
      },
    };
  },
  examples: [],
};

export const vanbornlabsPlugin: Plugin = {
  name: "vanbornlabs-x402",
  description: "Calls paid Van Born Labs x402 routes.",
  actions: [chainHeightAction],
};
```

## Read the 402 before paying

```ts
const probe = await fetch("https://vanbornlabs.com/api/x402/v1/chain/height");
if (probe.status === 402) {
  const header = probe.headers.get("payment-required");
  const offer = header ? JSON.parse(Buffer.from(header, "base64").toString("utf8")) : null;
  console.log(offer?.accepts); // network, asset (USDC), amount, payTo
}
```

## How the retry works

`fetchWithPayment` catches the `402`, signs an `accepts[]` entry for a registered network
(`eip155:8453`, `eip155:137`, `eip155:42161`, or Solana if you register `@x402/svm`), and
resends with `PAYMENT-SIGNATURE`. On success, decode `PAYMENT-RESPONSE` with
`decodePaymentResponseHeader` and keep `X-VBL-Receipt`.

## Error handling

- Return `false` from `validate` when `EVM_PRIVATE_KEY` is not set, so the runtime skips the
  action.
- Return `{ success: false, error }` from `handler` instead of throwing. A repeated `402` usually
  means low USDC balance or an unregistered network; do not retry in a loop.
- Fund the agent wallet with only what it may spend.

# Coinbase AgentKit

Coinbase AgentKit (`@coinbase/agentkit`, 0.10.4 at the time of writing) has a built-in x402
action provider. It lets an agent read a `402` payment request and pay it from the AgentKit
wallet.

AgentKit's x402 provider supports these networks: `base-mainnet`, `base-sepolia`,
`solana-mainnet`, `solana-devnet`. Against Van Born Labs that means paying on **Base**
(`eip155:8453`) or **Solana** (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`). To pay on Polygon or
Arbitrum, use `@x402/fetch` as in [curl-and-fetch.md](./curl-and-fetch.md).

## Install

```bash
npm install @coinbase/agentkit
```

Credentials for the CDP wallet come from the environment (never hard-code them):

```bash
export CDP_API_KEY_ID="..."
export CDP_API_KEY_SECRET="..."
export CDP_WALLET_SECRET="..."
```

## Example

```ts
import { AgentKit, CdpEvmWalletProvider, x402ActionProvider } from "@coinbase/agentkit";

const walletProvider = await CdpEvmWalletProvider.configureWithWallet({
  networkId: "base-mainnet",
});

const agentKit = await AgentKit.from({
  walletProvider,
  actionProviders: [x402ActionProvider()],
});

const actions = agentKit.getActions();
const makeHttpRequest = actions.find((a) => a.name.endsWith("make_http_request"));
if (!makeHttpRequest) throw new Error("x402 actions not loaded");

// Step 1: request without paying. On a 402 the action returns the payment options.
const offer = await makeHttpRequest.invoke({
  url: "https://vanbornlabs.com/api/x402/v1/chain/height",
  method: "GET",
  queryParams: { chain: "base", finality: "safe" },
});
console.log(offer);
```

In an agent, pass the same actions to your LLM framework with an AgentKit framework extension
(for example `getLangChainTools(agentKit)` from `@coinbase/agentkit-langchain`) and let the model
choose the actions below.

## Actions

The provider registers four actions. `getActions()` returns them with a provider prefix, for
example `X402ActionProvider_make_http_request`.

| Action                         | What it does                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `discover_x402_services`       | Lists x402 services from a facilitator's discovery index, with an optional `maxUsdcPrice` filter                                                                         |
| `make_http_request`            | Sends the request without payment. On a `402` it returns `status: "error_402_payment_required"` and `acceptablePaymentOptions` (read from the `PAYMENT-REQUIRED` header) |
| `retry_http_request_with_x402` | Retries with a `selectedPaymentOption` taken from the 402, signs it with the wallet and returns the response with payment details                                        |
| `make_http_request_with_x402`  | Requests and pays in one step. Its own description warns that it skips user confirmation                                                                                 |

Prefer `make_http_request` followed by `retry_http_request_with_x402`, so the agent (or a person)
sees the price before paying. For Van Born Labs, the `selectedPaymentOption` must be the Base or
Solana entry of `accepts[]`.

## Error handling

- **Network mismatch**: a wallet on a network outside the list above cannot pay. The action
  reports which networks were offered.
- **Low balance**: fund the AgentKit wallet with USDC on the network you pay on.
- **Non-402 errors**: returned to the agent as action output. Tell the agent not to retry
  `400`/`401`/`403` responses.

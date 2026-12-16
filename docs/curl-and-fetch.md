# curl, fetch and axios

Use `curl` to read the raw `402` payment request, and `@x402/fetch` or `@x402/axios` to sign and
retry from Node.js or TypeScript.

## Install

```bash
# fetch (Node 20+)
npm install @x402/core @x402/fetch @x402/evm viem
# optional Solana payer
npm install @x402/svm @solana/kit @scure/base

# axios
npm install axios @x402/core @x402/axios @x402/evm viem
```

## Read the 402 with curl

```bash
curl -i -s "https://vanbornlabs.com/api/x402/v1/chain/height?chain=base&finality=safe"
```

The server answers `HTTP 402` with a `PAYMENT-REQUIRED` header (base64 JSON, x402 v2). The same
JSON is in the response body. Decode the header:

```bash
curl -s -D - -o /dev/null "https://vanbornlabs.com/api/x402/v1/chain/height" \
  | awk 'tolower($1)=="payment-required:" {print $2}' \
  | tr -d '\r' \
  | base64 --decode \
  | python3 -m json.tool
```

Abridged live output:

```json
{
  "x402Version": 2,
  "error": "Payment required",
  "resource": { "url": "https://vanbornlabs.com/api/x402/v1/chain/height", "...": "..." },
  "accepts": [
    {
      "scheme": "exact",
      "network": "eip155:8453",
      "amount": "3000",
      "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "payTo": "0x890c6Ce32c638300DaEF35604B4e7Eba2e16A2De",
      "maxTimeoutSeconds": 120,
      "extra": { "name": "USD Coin", "version": "2" }
    }
  ]
}
```

`accepts[]` has one entry per network: `eip155:8453`, `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`,
`eip155:137`, `eip155:42161`. `amount` is in USDC atomic units (6 decimals).

## Pay with `@x402/fetch`

```ts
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

const url = new URL("https://vanbornlabs.com/api/x402/v1/chain/height");
url.searchParams.set("chain", "base");
url.searchParams.set("finality", "safe");

const response = await fetchWithPayment(url, { method: "GET" });
if (!response.ok) throw new Error(`Request failed with status ${response.status}`);

const settlement = response.headers.get("payment-response");
if (settlement) console.log("Settlement:", decodePaymentResponseHeader(settlement));
console.log("Receipt:", response.headers.get("x-vbl-receipt"));
console.log(await response.json());
```

To also pay on Solana, register an `ExactSvmScheme`:

```ts
import { x402Client } from "@x402/fetch";
import { ExactSvmScheme } from "@x402/svm/exact/client";
import { createKeyPairSignerFromBytes } from "@solana/kit";
import { base58 } from "@scure/base";

const client = new x402Client();
const svmSigner = await createKeyPairSignerFromBytes(base58.decode(process.env.SVM_PRIVATE_KEY!));
client.register("solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", new ExactSvmScheme(svmSigner));
```

## Pay with `@x402/axios`

```ts
import axios from "axios";
import { wrapAxiosWithPaymentFromConfig } from "@x402/axios";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

const key = process.env.EVM_PRIVATE_KEY;
if (!key) throw new Error("EVM_PRIVATE_KEY is required");
const evmScheme = new ExactEvmScheme(privateKeyToAccount(key as `0x${string}`));

const api = wrapAxiosWithPaymentFromConfig(axios.create(), {
  schemes: [
    { network: "eip155:8453", client: evmScheme }, // Base
    { network: "eip155:137", client: evmScheme }, // Polygon
    { network: "eip155:42161", client: evmScheme }, // Arbitrum One
  ],
  spendControls: { maxAmountPerPayment: "$0.01" },
});

const response = await api.get("https://vanbornlabs.com/api/x402/v1/chain/height", {
  params: { chain: "base", finality: "safe" },
});
console.log(response.data);
```

## How the retry works

On a `402`, the wrapper picks an `accepts[]` entry whose network you registered, signs it, adds
the `PAYMENT-SIGNATURE` header and sends the same request again. On success the response carries
`PAYMENT-RESPONSE` (settlement details; decode with `decodePaymentResponseHeader`) and
`X-VBL-Receipt` (Van Born Labs signed receipt).

To retry by hand after building a base64 payment payload with your own signer:

```bash
curl -i "https://vanbornlabs.com/api/x402/v1/chain/height?chain=base&finality=safe" \
  -H "PAYMENT-SIGNATURE: <BASE64_PAYMENT_PAYLOAD>"
```

## Error handling

- **402 after the paid retry**: the payment was rejected (low USDC balance, unregistered network,
  expired signature). Read the new 402 and stop; do not retry in a loop.
- **No matching scheme**: none of the `accepts[]` networks is registered on your client. Register
  one of `eip155:8453`, `eip155:137`, `eip155:42161` or `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.
- **Over the spend cap**: the client refuses to sign. Raise the cap only if you expect the price.
- **Other 4xx/5xx**: passed through unchanged; handle them as normal HTTP errors.

// Pay for one Van Born Labs call over plain HTTP with @x402/fetch (x402 v2).
//
// Route: GET https://vanbornlabs.com/api/x402/v1/chain/height?chain=<base|ethereum>&finality=<head|safe|finalized>
// Price: $0.003 per successful call (check the live 402 before you rely on it).
//
// Run:  EVM_PRIVATE_KEY=0x... npx tsx fetch-chain-height.ts
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { ExactSvmScheme } from "@x402/svm/exact/client";
import { createKeyPairSignerFromBytes } from "@solana/kit";
import { base58 } from "@scure/base";
import { privateKeyToAccount } from "viem/accounts";

const evmKey = process.env.EVM_PRIVATE_KEY;
if (!evmKey) {
  console.error("Set EVM_PRIVATE_KEY in the environment.");
  process.exit(1);
}

const client = new x402Client();
const evmScheme = new ExactEvmScheme(privateKeyToAccount(evmKey as `0x${string}`));
client.register("eip155:8453", evmScheme); // Base
client.register("eip155:137", evmScheme); // Polygon
client.register("eip155:42161", evmScheme); // Arbitrum One

// Optional Solana payer.
const svmKey = process.env.SVM_PRIVATE_KEY;
if (svmKey) {
  const svmSigner = await createKeyPairSignerFromBytes(base58.decode(svmKey));
  client.register("solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", new ExactSvmScheme(svmSigner));
}

// The client refuses any single payment above $1 by default. Tighten it for agents.
client.setSpendControls({ maxAmountPerPayment: "$0.01" });

const fetchWithPayment = wrapFetchWithPayment(fetch, client);

const url = new URL("https://vanbornlabs.com/api/x402/v1/chain/height");
url.searchParams.set("chain", "base"); // base or ethereum
url.searchParams.set("finality", "safe"); // head, safe or finalized

const response = await fetchWithPayment(url, { method: "GET" });
console.log("HTTP", response.status);

const settlement = response.headers.get("payment-response");
if (settlement) console.log("Settlement:", decodePaymentResponseHeader(settlement));

const receipt = response.headers.get("x-vbl-receipt");
if (receipt) console.log("X-VBL-Receipt:", receipt);

console.log(JSON.stringify(await response.json(), null, 2));

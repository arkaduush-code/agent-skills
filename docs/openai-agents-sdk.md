# OpenAI Agents SDK

Call a paid Van Born Labs route from an OpenAI Agents SDK (`openai-agents`) agent by wrapping the
official `x402` Python SDK (`x402HttpxClient`) in a `@function_tool`.

## Install

```bash
pip install "openai-agents==0.27.0" "x402[httpx,evm]==2.31.0" eth-account
# optional Solana payer
pip install "x402[svm]==2.31.0"
```

Set `OPENAI_API_KEY` and `EVM_PRIVATE_KEY` in the environment.

## Example

```python
import asyncio
import os

import httpx
from agents import Agent, Runner, function_tool
from eth_account import Account
from x402 import x402Client
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm import EthAccountSigner
from x402.mechanisms.evm.exact.register import register_exact_evm_client

CHAIN_HEIGHT_URL = "https://vanbornlabs.com/api/x402/v1/chain/height"


def build_x402_client() -> x402Client:
    client = x402Client()
    signer = EthAccountSigner(Account.from_key(os.environ["EVM_PRIVATE_KEY"]))
    register_exact_evm_client(client, signer, networks=["eip155:8453", "eip155:137", "eip155:42161"])
    client.set_spend_controls({"max_amount_per_payment": "$0.01"})
    return client


@function_tool
async def chain_height(chain: str, finality: str) -> str:
    """Get the current block height and finality lag. Costs $0.003 per call.

    Args:
        chain: base or ethereum.
        finality: head, safe or finalized.
    """
    try:
        async with x402HttpxClient(build_x402_client(), timeout=60) as http:
            response = await http.get(CHAIN_HEIGHT_URL, params={"chain": chain, "finality": finality})
            response.raise_for_status()
            return response.text
    except httpx.HTTPError as exc:
        return f"chain_height failed: {exc}"


agent = Agent(
    name="chain-monitor",
    instructions="Use chain_height to read block heights. Results are not financial advice.",
    tools=[chain_height],
    model="gpt-4o",
)


async def main() -> None:
    result = await Runner.run(agent, "What is the latest safe block on Base?")
    print(result.final_output)


if __name__ == "__main__":
    asyncio.run(main())
```

## Read the 402 before paying

```python
import base64
import json

import httpx


async def read_offer(url: str) -> dict:
    async with httpx.AsyncClient() as http:
        resp = await http.get(url)
        if resp.status_code != 402:
            return {"status": resp.status_code}
        return json.loads(base64.b64decode(resp.headers["payment-required"]))
```

The payment request is x402 v2 (header `PAYMENT-REQUIRED`, same JSON in the body). Each
`accepts[]` entry gives the CAIP-2 network, USDC `asset`, `amount` (6 decimals) and `payTo`.

## How the retry works

`x402HttpxClient` handles the `402`: it signs an `accepts[]` entry for a registered network with
`EthAccountSigner` and resends the request with `PAYMENT-SIGNATURE`. On success the response has
`PAYMENT-RESPONSE` and `X-VBL-Receipt` headers.

## Error handling

- Catch `httpx.HTTPError` in the tool and return a short message so `Runner.run` can continue.
- A `402` after the paid retry means the payment was rejected. Do not retry in a loop.
- For a human approval step before paying, pass `needs_approval=True` to `@function_tool`.

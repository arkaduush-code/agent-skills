# LangChain

Expose a paid Van Born Labs route as a LangChain tool with the official `x402` Python SDK
(`x402HttpxClient`). The tool pays the `402` in USDC and returns the JSON to the agent.

## Install

```bash
pip install "langchain==1.7.0" langchain-openai "x402[httpx,evm]==2.31.0" eth-account
# optional Solana payer
pip install "x402[svm]==2.31.0"
```

Set `OPENAI_API_KEY` and `EVM_PRIVATE_KEY` in the environment.

## Example

```python
import asyncio
import os

import httpx
from eth_account import Account
from langchain.agents import create_agent
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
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


@tool
async def chain_height(chain: str, finality: str) -> str:
    """Get the current block height. chain is base or ethereum; finality is head, safe or
    finalized. Costs $0.003 per successful call."""
    try:
        async with x402HttpxClient(build_x402_client(), timeout=60) as http:
            response = await http.get(CHAIN_HEIGHT_URL, params={"chain": chain, "finality": finality})
            response.raise_for_status()
            return response.text
    except httpx.HTTPError as exc:
        return f"chain_height failed: {exc}"


async def main() -> None:
    agent = create_agent(ChatOpenAI(model="gpt-4o", temperature=0), tools=[chain_height])
    result = await agent.ainvoke(
        {"messages": [{"role": "user", "content": "What is the latest safe block on Base?"}]}
    )
    print(result["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
```

`create_agent` is the LangChain 1.x agent constructor (`from langchain.agents import create_agent`).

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

Van Born Labs sends the x402 v2 payment request in the `PAYMENT-REQUIRED` header and the same
JSON in the body. `accepts[]` lists `eip155:8453`, `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`,
`eip155:137` and `eip155:42161`, each with the USDC `asset`, `amount` (6 decimals) and `payTo`.
The SDK also exports `decode_payment_required_header` from `x402.http`.

## How the retry works

`x402HttpxClient` catches the `402`, signs an `accepts[]` entry for a registered network, and
resends the request with the `PAYMENT-SIGNATURE` header. On success, read `PAYMENT-RESPONSE`
(decode with `x402.http.decode_payment_response_header`) and the `X-VBL-Receipt` header.

## Error handling

- Return a short error string from the tool instead of raising, so the agent does not loop on a
  failing paid call.
- A `402` after the paid retry means the payment was rejected (balance, network, expired
  signature). Do not retry automatically.
- For synchronous code, use `x402ClientSync` with `x402_requests` from `x402.http.clients`
  (`pip install "x402[requests,evm]"`).

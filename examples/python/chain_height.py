"""Pay for one Van Born Labs call with the official x402 Python SDK (x402 v2).

Route: GET https://vanbornlabs.com/api/x402/v1/chain/height?chain=<base|ethereum>&finality=<head|safe|finalized>
Price: $0.003 per successful call (check the live 402 before you rely on it).

Run:
    pip install -r requirements.txt
    EVM_PRIVATE_KEY=0x... python chain_height.py
"""

import asyncio
import json
import os
import sys

from eth_account import Account
from x402 import x402Client
from x402.http import decode_payment_response_header
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm import EthAccountSigner
from x402.mechanisms.evm.exact.register import register_exact_evm_client

URL = "https://vanbornlabs.com/api/x402/v1/chain/height"
NETWORKS = ["eip155:8453", "eip155:137", "eip155:42161"]  # Base, Polygon, Arbitrum One


def build_client() -> x402Client:
    client = x402Client()
    signer = EthAccountSigner(Account.from_key(os.environ["EVM_PRIVATE_KEY"]))
    register_exact_evm_client(client, signer, networks=NETWORKS)

    # Optional Solana payer: base58-encoded 64-byte keypair.
    svm_key = os.environ.get("SVM_PRIVATE_KEY")
    if svm_key:
        from solders.keypair import Keypair
        from x402.mechanisms.svm import KeypairSigner
        from x402.mechanisms.svm.exact.register import register_exact_svm_client

        register_exact_svm_client(
            client,
            KeypairSigner(Keypair.from_base58_string(svm_key)),
            networks="solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
        )

    # The client refuses any single payment above $1 by default. Tighten it for agents.
    client.set_spend_controls({"max_amount_per_payment": "$0.01"})
    return client


async def main() -> int:
    if not os.environ.get("EVM_PRIVATE_KEY"):
        print("Set EVM_PRIVATE_KEY in the environment.", file=sys.stderr)
        return 1

    async with x402HttpxClient(build_client(), timeout=60) as http:
        response = await http.get(URL, params={"chain": "base", "finality": "safe"})

    print("HTTP", response.status_code)
    settlement = response.headers.get("payment-response")
    if settlement:
        print("Settlement:", decode_payment_response_header(settlement))
    receipt = response.headers.get("x-vbl-receipt")
    if receipt:
        print("X-VBL-Receipt:", receipt)
    print(json.dumps(response.json(), indent=2))
    return 0 if response.status_code == 200 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))

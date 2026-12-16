"""Read a Van Born Labs 402 payment request without paying. Needs only httpx.

Run:  python inspect_402.py [path]
Default path: /api/x402/v1/chain/height
"""

import base64
import json
import sys

import httpx

path = sys.argv[1] if len(sys.argv) > 1 else "/api/x402/v1/chain/height"
resp = httpx.get("https://vanbornlabs.com" + path, timeout=30)
print("HTTP", resp.status_code)
header = resp.headers.get("payment-required")
if resp.status_code != 402 or not header:
    sys.exit(0)

offer = json.loads(base64.b64decode(header))
print("x402Version:", offer["x402Version"])
for option in offer["accepts"]:
    usd = int(option["amount"]) / 1_000_000  # USDC has 6 decimals
    print(f'{option["network"]:<42} {option["scheme"]:<6} ${usd:.4f}  payTo={option["payTo"]}')

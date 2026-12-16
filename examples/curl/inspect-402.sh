#!/usr/bin/env bash
# Inspect a Van Born Labs x402 payment request with curl. Nothing is paid.
# Needs: curl, base64, and python3 (only to pretty-print JSON).
#
# Usage: ./inspect-402.sh [path]
#   default path: /api/x402/v1/chain/height
set -euo pipefail

BASE="https://vanbornlabs.com"
ROUTE="${1:-/api/x402/v1/chain/height}"

echo "== Status line"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE$ROUTE"

echo "== Decoded PAYMENT-REQUIRED header (x402 v2, base64 JSON)"
curl -s -D - -o /dev/null "$BASE$ROUTE" \
  | awk 'tolower($1)=="payment-required:" {print $2}' \
  | tr -d '\r' \
  | base64 --decode \
  | python3 -m json.tool

echo "== MCP: list tools (no login, JSON-RPC over Streamable HTTP)"
curl -s -X POST "$BASE/mcp" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' \
  | python3 -c 'import json,sys; t=json.load(sys.stdin)["result"]["tools"]; print(len(t), "tools")'

echo "== MCP: find_tool (free)"
curl -s -X POST "$BASE/mcp" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"find_tool","arguments":{"task":"check if a wallet address is safe to send to"}}}' \
  | python3 -c 'import json,sys; print(json.dumps(json.loads(json.load(sys.stdin)["result"]["content"][0]["text"]), indent=2))'

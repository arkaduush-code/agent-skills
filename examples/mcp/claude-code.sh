#!/usr/bin/env bash
# Add the hosted Van Born Labs MCP server to Claude Code (Streamable HTTP, no login).
claude mcp add --transport http vanbornlabs https://vanbornlabs.com/mcp

# Check it:
claude mcp list

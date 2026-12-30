#!/usr/bin/env bash
# Publish mmtmcp/server.json to the official MCP Registry (stable only).
# Caller must already be logged in (`mcp-publisher login github` or `github-oidc`).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_JSON="$REPO_ROOT/mmtmcp/server.json"
MCP_PKG="$REPO_ROOT/mmtmcp/package.json"

if [[ ! -f "$SERVER_JSON" ]]; then
  echo "Missing $SERVER_JSON"
  exit 1
fi

MCP_VERSION="$(node -p "require('$MCP_PKG').version")"
SERVER_VERSION="$(node -p "JSON.parse(require('fs').readFileSync('$SERVER_JSON','utf8')).version")"

if [[ "$MCP_VERSION" != "$SERVER_VERSION" ]]; then
  echo "mmt-mcp ($MCP_VERSION) and server.json ($SERVER_VERSION) must share a version"
  exit 1
fi

if [[ "$MCP_VERSION" == *-* ]]; then
  echo "Skip MCP Registry: version '${MCP_VERSION}' is not stable"
  exit 0
fi

if ! command -v mcp-publisher >/dev/null 2>&1; then
  echo "mcp-publisher is required"
  exit 1
fi

echo "Publishing MCP Registry io.github.mshobeyri/multimeter@${MCP_VERSION}"
mcp-publisher validate --offline "$SERVER_JSON"
mcp-publisher wait-for-npm --timeout 10m "$SERVER_JSON"
mcp-publisher publish --skip-existing "$SERVER_JSON"

echo "Confirming registry latest is ${MCP_VERSION}"
CONFIRM_URL="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.mshobeyri/multimeter"
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "$CONFIRM_URL" | node -e '
    const fs = require("fs");
    const want = process.argv[1];
    const data = JSON.parse(fs.readFileSync(0, "utf8"));
    const latest = (data.servers || []).find((row) =>
      row && row._meta && row._meta["io.modelcontextprotocol.registry/official"] &&
      row._meta["io.modelcontextprotocol.registry/official"].isLatest);
    const version = latest && latest.server && latest.server.version;
    if (version === want) {
      process.exit(0);
    }
    console.error("latest is " + (version || "missing") + ", want " + want);
    process.exit(1);
  ' "$MCP_VERSION"; then
    echo "MCP Registry latest is ${MCP_VERSION}"
    exit 0
  fi
  echo "Waiting for MCP Registry ${MCP_VERSION} (${i}/10)"
  sleep 6
done

echo "MCP Registry did not show ${MCP_VERSION} as latest"
exit 1

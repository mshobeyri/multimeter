#!/usr/bin/env bash
# Publish the official MCP Registry entry for io.github.mshobeyri/multimeter.
# A stable tree publishes mmtmcp/server.json.
# A pre-release tree publishes the npm @latest stable manifest from tag vX.Y.Z,
# so the registry can catch up without waiting for the next stable release.
# Caller must already be logged in (`mcp-publisher login github` or `github-oidc`).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_JSON="$REPO_ROOT/mmtmcp/server.json"
MCP_PKG="$REPO_ROOT/mmtmcp/package.json"
TMP_JSON=""

cleanup() {
  if [[ -n "$TMP_JSON" && -f "$TMP_JSON" ]]; then
    rm -f "$TMP_JSON"
  fi
}
trap cleanup EXIT

if [[ ! -f "$SERVER_JSON" ]]; then
  echo "Missing $SERVER_JSON"
  exit 1
fi

if ! command -v mcp-publisher >/dev/null 2>&1; then
  echo "mcp-publisher is required"
  exit 1
fi

TREE_VERSION="$(node -p "require('$MCP_PKG').version")"
SERVER_VERSION="$(node -p "JSON.parse(require('fs').readFileSync('$SERVER_JSON','utf8')).version")"

if [[ "$TREE_VERSION" != "$SERVER_VERSION" ]]; then
  echo "mmt-mcp ($TREE_VERSION) and server.json ($SERVER_VERSION) must share a version"
  exit 1
fi

PUBLISH_JSON="$SERVER_JSON"
PUBLISH_VERSION="$TREE_VERSION"

if [[ "$TREE_VERSION" == *-* ]]; then
  STABLE_VERSION="$(npm view mmt-mcp@latest version)"
  if [[ -z "$STABLE_VERSION" || "$STABLE_VERSION" == *-* ]]; then
    echo "Skip MCP Registry: npm latest '${STABLE_VERSION:-missing}' is not stable"
    exit 0
  fi
  if ! git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/v${STABLE_VERSION}" >/dev/null; then
    git -C "$REPO_ROOT" fetch --tags --force origin
  fi
  if ! git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/v${STABLE_VERSION}" >/dev/null; then
    echo "Missing tag v${STABLE_VERSION} for stable MCP Registry publish"
    exit 1
  fi
  TMP_JSON="$(mktemp)"
  git -C "$REPO_ROOT" show "v${STABLE_VERSION}:mmtmcp/server.json" > "$TMP_JSON"
  TAG_VERSION="$(node -p "JSON.parse(require('fs').readFileSync('$TMP_JSON','utf8')).version")"
  TAG_PACKAGE="$(node -p "JSON.parse(require('fs').readFileSync('$TMP_JSON','utf8')).packages[0].version")"
  if [[ "$TAG_VERSION" != "$STABLE_VERSION" || "$TAG_PACKAGE" != "$STABLE_VERSION" ]]; then
    echo "Tag v${STABLE_VERSION} server.json is ${TAG_VERSION} / ${TAG_PACKAGE}"
    exit 1
  fi
  PUBLISH_JSON="$TMP_JSON"
  PUBLISH_VERSION="$STABLE_VERSION"
  echo "Tree is ${TREE_VERSION}; publishing stable MCP Registry ${PUBLISH_VERSION}"
fi

echo "Publishing MCP Registry io.github.mshobeyri/multimeter@${PUBLISH_VERSION}"
mcp-publisher validate --offline "$PUBLISH_JSON"
mcp-publisher wait-for-npm --timeout 10m "$PUBLISH_JSON"
mcp-publisher publish --skip-existing "$PUBLISH_JSON"

echo "Confirming registry latest is ${PUBLISH_VERSION}"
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
  ' "$PUBLISH_VERSION"; then
    echo "MCP Registry latest is ${PUBLISH_VERSION}"
    exit 0
  fi
  echo "Waiting for MCP Registry ${PUBLISH_VERSION} (${i}/10)"
  sleep 6
done

echo "MCP Registry did not show ${PUBLISH_VERSION} as latest"
exit 1

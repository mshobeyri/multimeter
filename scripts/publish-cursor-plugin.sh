#!/usr/bin/env bash
# Copy Cursor / Grok Build plugin files to mshobeyri/multimeter-plugin.
# Same idea as mshobeyri/testlight-action: source of truth stays in this
# monorepo; the small public repo is what Cursor Marketplace reviews.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN_REPO="${PLUGIN_REPO:-mshobeyri/multimeter-plugin}"
PLUGIN_DESC="Cursor plugin for Multimeter: MCP, .mmt rules, commands, and starter examples."

if [ -n "${CI:-}" ] && [ -z "${TESTLIGHT_ACTION_TOKEN:-}" ]; then
  echo "TESTLIGHT_ACTION_TOKEN is required to publish $PLUGIN_REPO"
  exit 1
fi

if [ -n "${TESTLIGHT_ACTION_TOKEN:-}" ]; then
  export GH_TOKEN="$TESTLIGHT_ACTION_TOKEN"
fi

if command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
  gh auth setup-git
fi

WORKDIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

ensure_remote_repo() {
  if command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
    if gh repo view "$PLUGIN_REPO" >/dev/null 2>&1; then
      return 0
    fi
    echo "Creating public repo $PLUGIN_REPO"
    gh repo create "$PLUGIN_REPO" --public --description "$PLUGIN_DESC"
    return 0
  fi
  return 0
}

ensure_remote_repo

DST="$WORKDIR/plugin"
if git ls-remote --exit-code "https://github.com/${PLUGIN_REPO}.git" HEAD >/dev/null 2>&1 \
  || git ls-remote --exit-code "https://github.com/${PLUGIN_REPO}.git" refs/heads/main >/dev/null 2>&1; then
  git clone --depth 1 "https://github.com/${PLUGIN_REPO}.git" "$DST"
else
  mkdir -p "$DST"
  git -C "$DST" init -b main
  git -C "$DST" remote add origin "https://github.com/${PLUGIN_REPO}.git"
fi

rm -rf "$DST/.cursor-plugin" "$DST/commands" "$DST/rules" "$DST/res" "$DST/examples"
mkdir -p "$DST/.cursor-plugin" "$DST/commands" "$DST/rules" "$DST/res" "$DST/examples"

cp "$REPO_ROOT/.cursor-plugin/plugin.json" "$DST/.cursor-plugin/plugin.json"
cp "$REPO_ROOT/mcp.json" "$DST/mcp.json"
cp "$REPO_ROOT/commands/"*.md "$DST/commands/"
cp "$REPO_ROOT/rules/mmt-authoring.mdc" "$DST/rules/mmt-authoring.mdc"
cp "$REPO_ROOT/rules/mmt-mcp.instructions.md" "$DST/rules/mmt-mcp.instructions.md"
cp "$REPO_ROOT/res/plugin-logo.svg" "$DST/res/plugin-logo.svg"
cp "$REPO_ROOT/res/plugin-logo.png" "$DST/res/plugin-logo.png"
cp "$REPO_ROOT/LICENSE.md" "$DST/LICENSE.md"
cp "$REPO_ROOT/scripts/cursor-plugin-README.md" "$DST/README.md"
cp "$REPO_ROOT/examples/basic/01_simple_api/post_echo_json_body.mmt" "$DST/examples/simple-post.mmt"
cp "$REPO_ROOT/examples/basic/01_simple_api/get_json.mmt" "$DST/examples/simple-get.mmt"
cp "$REPO_ROOT/examples/basic/02_simple_test/echo_test.mmt" "$DST/examples/simple-test.mmt"

node -e '
const fs = require("fs");
const p = process.argv[1];
const j = JSON.parse(fs.readFileSync(p, "utf8"));
j.repository = "https://github.com/" + process.argv[2];
fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
' "$DST/.cursor-plugin/plugin.json" "$PLUGIN_REPO"

if [ "${PLUGIN_DRY_RUN:-}" = "1" ]; then
  echo "Dry-run contents of $PLUGIN_REPO:"
  (cd "$DST" && find . -type f | sort)
  exit 0
fi

cd "$DST"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
if [ -n "${GH_TOKEN:-}" ]; then
  git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${PLUGIN_REPO}.git"
fi

git add -A
if git diff --cached --quiet; then
  echo "No Cursor plugin file changes"
  exit 0
fi

VERSION="$(node -p "require('$REPO_ROOT/.cursor-plugin/plugin.json').version")"
git commit -m "Sync Cursor plugin v${VERSION} from mshobeyri/multimeter"

push_plugin() {
  if git ls-remote --exit-code origin refs/heads/main >/dev/null 2>&1; then
    git push origin HEAD:main
  else
    git push -u origin HEAD:main
  fi
}

if ! push_plugin; then
  echo "Push to $PLUGIN_REPO was denied."
  echo "TESTLIGHT_ACTION_TOKEN needs Contents: Read and write on $PLUGIN_REPO."
  exit 1
fi

echo "Published $PLUGIN_REPO (plugin v${VERSION})"

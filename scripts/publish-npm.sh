#!/usr/bin/env bash
# Publish mmt-testlight and mmt-mcp, then wait until the registry shows
# both versions and the requested dist-tag.
#
# Usage:
#   NPM_TAG=latest bash scripts/publish-npm.sh
#   NPM_TAG=pre bash scripts/publish-npm.sh
#
# npm accepts a publish before the version is readable. v1.53.1 failed
# because the job waited about two minutes and the packages appeared as
# that wait ended. This script reads registry.npmjs.org and waits up to
# ten minutes per package.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

NPM_TAG="${NPM_TAG:-}"
if [[ -z "$NPM_TAG" ]]; then
  echo "NPM_TAG is required (latest or pre)" >&2
  exit 1
fi
if [[ "$NPM_TAG" != "latest" && "$NPM_TAG" != "pre" ]]; then
  echo "NPM_TAG must be latest or pre" >&2
  exit 1
fi
if [[ -z "${NODE_AUTH_TOKEN:-}" && -z "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" ]]; then
  echo "npm publish needs GitHub OIDC trusted publishing or NODE_AUTH_TOKEN" >&2
  exit 1
fi

echo "npm $(npm -v) ($(command -v npm))"
echo "node $(node -v)"
echo "workflow ${GITHUB_WORKFLOW_REF:-missing}"
if [[ -n "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" && -n "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ]]; then
  echo "GitHub OIDC request is available"
else
  echo "GitHub OIDC request is missing"
fi
npm_major="$(npm -v | cut -d. -f1)"
if [[ "${npm_major}" -lt 11 ]]; then
  echo "npm $(npm -v) cannot use trusted publishing" >&2
  exit 1
fi

# An empty or leftover registry token makes npm skip OIDC and fail with ENEEDAUTH.
userconfig="${NPM_CONFIG_USERCONFIG:-${HOME}/.npmrc}"
if [[ -f "${userconfig}" ]] && grep -q '_authToken' "${userconfig}"; then
  echo "Removing registry auth token from npm user config so trusted publishing can run"
  stripped="$(mktemp)"
  grep -v '_authToken' "${userconfig}" > "${stripped}" || true
  mv "${stripped}" "${userconfig}"
fi

CLI_VERSION="$(node -p "require('./mmtcli/package.json').version")"
MCP_VERSION="$(node -p "require('./mmtmcp/package.json').version")"
if [[ "$CLI_VERSION" != "$MCP_VERSION" ]]; then
  echo "mmt-testlight ($CLI_VERSION) and mmt-mcp ($MCP_VERSION) must share a version"
  exit 1
fi

registry_version() {
  local name="$1"
  local version="$2"
  curl -fsS "https://registry.npmjs.org/${name}/${version}" >/dev/null
}

registry_tag() {
  local name="$1"
  curl -fsS "https://registry.npmjs.org/-/package/${name}/dist-tags" | node -e '
    const fs = require("fs");
    const tag = process.argv[1];
    const data = JSON.parse(fs.readFileSync(0, "utf8"));
    process.stdout.write(String(data[tag] || ""));
  ' "$NPM_TAG"
}

publish_one() {
  local dir="$1"
  local name="$2"
  local version
  version="$(node -p "require('./${dir}/package.json').version")"
  echo "Publishing ${name}@${version} (tag ${NPM_TAG})"
  if registry_version "$name" "$version"; then
    echo "${name}@${version} already on npm; skipping publish"
  elif (cd "$dir" && npm publish --access public --tag "$NPM_TAG"); then
    echo "Published ${name}@${version}"
  elif registry_version "$name" "$version"; then
    echo "${name}@${version} already on npm; skipping"
  else
    echo "Failed to publish ${name}@${version}"
    return 1
  fi

  local current_tag
  current_tag="$(registry_tag "$name" || true)"
  if [[ "$current_tag" != "$version" ]]; then
    echo "Pointing ${name}@${NPM_TAG} at ${version}"
    npm dist-tag add "${name}@${version}" "$NPM_TAG"
  fi
}

confirm_one() {
  local name="$1"
  local version="$2"
  local i
  local tag_version
  for i in $(seq 1 40); do
    tag_version="$(registry_tag "$name" || true)"
    if registry_version "$name" "$version" && [[ "$tag_version" == "$version" ]]; then
      echo "${name}@${version} is on npm (tag ${NPM_TAG})"
      return 0
    fi
    echo "Waiting for ${name}@${version} on the registry (${i}/40, tag ${NPM_TAG}=${tag_version:-missing})"
    sleep 15
  done
  echo "${name}@${version} did not appear on npm with tag ${NPM_TAG}"
  return 1
}

publish_one mmtcli mmt-testlight
publish_one mmtmcp mmt-mcp
echo "Confirming npm has both packages at ${CLI_VERSION} (tag ${NPM_TAG})"
confirm_one mmt-testlight "$CLI_VERSION"
confirm_one mmt-mcp "$MCP_VERSION"

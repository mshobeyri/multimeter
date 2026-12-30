#!/usr/bin/env bash
# Publish mshobeyri/mmt-testlight for an existing release tag.
# Used by the docker job in release-testlight.yml, and by
# .github/workflows/publish-docker.yml when a tag's Docker job failed
# or the image has to be pushed again.
#
# Usage:
#   VERSION=1.53.1 DOCKERHUB_USERNAME=mshobeyri ./scripts/publish-docker.sh
#
# Checks out nothing. Run it from a tree that matches the release, or let
# the workflow check the tag out first. If that tag's Dockerfile does not
# copy the sample catalog inputs, this script adds those two COPY lines
# before the build. A stable version also moves :latest only when it is
# the newest stable tag. A pre-release moves :pre only when it is the
# newest pre tag.
set -euo pipefail

REPO_ROOT="$(pwd)"
if [[ ! -f "$REPO_ROOT/Dockerfile" || ! -f "$REPO_ROOT/scripts/version-channel.sh" ]]; then
  echo "Run this script from the repository root" >&2
  exit 1
fi

VERSION="${VERSION:-${1:-}}"
VERSION="${VERSION#v}"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-pre)?$ ]]; then
  echo "VERSION must look like 1.53.1 or 1.54.1-pre" >&2
  exit 1
fi

# shellcheck source=scripts/version-channel.sh
. "$REPO_ROOT/scripts/version-channel.sh"

TAG="v${VERSION}"
if ! git rev-parse -q --verify "refs/tags/${TAG}" >/dev/null; then
  echo "Missing git tag ${TAG}" >&2
  exit 1
fi

USERNAME="${DOCKERHUB_USERNAME:-mshobeyri}"
IMAGE="${USERNAME}/mmt-testlight"

ensure_catalog_copy() {
  if grep -Fq 'COPY scripts/gen-sample-catalog.cjs scripts/' Dockerfile; then
    return 0
  fi
  if ! grep -Fq 'COPY res/doc-template.html res/doc-template.html' Dockerfile; then
    echo "Dockerfile is missing the sample catalog copy, and the doc-template COPY line used to insert it" >&2
    exit 1
  fi
  if [[ ! -f scripts/gen-sample-catalog.cjs || ! -d samples ]]; then
    echo "Release tree is missing scripts/gen-sample-catalog.cjs or samples/" >&2
    exit 1
  fi
  echo "Dockerfile does not copy the sample catalog; adding the two COPY lines for this build"
  awk '
    { print }
    $0 == "COPY res/doc-template.html res/doc-template.html" && !done {
      print "COPY scripts/gen-sample-catalog.cjs scripts/"
      print "COPY samples/ samples/"
      done = 1
    }
  ' Dockerfile > Dockerfile.publish-docker
  mv Dockerfile.publish-docker Dockerfile
}

newest_tag_for_channel() {
  local want_pre="$1"
  local tag version best=""
  while IFS= read -r tag; do
    version="${tag#v}"
    if [[ "$want_pre" == "true" ]]; then
      if ! is_prerelease "$version"; then
        continue
      fi
    else
      if is_prerelease "$version"; then
        continue
      fi
    fi
    if [[ -z "$best" ]] || [[ "$(printf '%s\n%s\n' "$best" "$version" | sort -V | tail -n 1)" == "$version" ]]; then
      best="$version"
    fi
  done < <(git tag -l 'v*')
  echo "$best"
}

ensure_catalog_copy

TAGS=(-t "${IMAGE}:${VERSION}")
FLOAT=""
if is_prerelease "$VERSION"; then
  NEWEST="$(newest_tag_for_channel true)"
  FLOAT="$(prerelease_channel "$VERSION")"
else
  NEWEST="$(newest_tag_for_channel false)"
  FLOAT="latest"
fi

if [[ "$VERSION" == "$NEWEST" ]]; then
  TAGS+=(-t "${IMAGE}:${FLOAT}")
  echo "Publishing ${IMAGE}:${VERSION} and ${IMAGE}:${FLOAT}"
else
  echo "Publishing ${IMAGE}:${VERSION} only; ${FLOAT} stays on ${NEWEST}"
fi

# buildx --push works with the docker-container driver used in CI.
# A plain docker build would leave that image out of the local daemon,
# and the following docker push would fail.
docker buildx build --push "${TAGS[@]}" .

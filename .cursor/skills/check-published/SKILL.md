---
name: check-published
description: Checks live Multimeter published versions and release pipelines. Use when the user asks whether deploys, Marketplace, Open VSX, npm, Docker, Homebrew, the GitHub Action, MCP Registry, Cursor plugin, VSIX channels, or release pipelines are current and fine.
---

# Check published versions and pipelines

Run this from the repo root:

```bash
node scripts/check-published.mjs
```

The script reads live stores and pipelines. It does not publish, and it does not rewrite `AGENTS.md`.

The release workflow and the Docker republish workflow run `node scripts/check-published.mjs --ci` as their last step. `--ci` checks the stores those pipelines publish: GitHub Releases, npm, Docker, Homebrew, the GitHub Action, and the official MCP Registry. It retries for a short time while a just-published version appears. It skips Marketplace, Open VSX, the Cursor plugin, the GitHub MCP gallery, the Azure task, pipeline status, and publish-key deprecation warnings, because those are outside the job or are still running. A local `node scripts/check-published.mjs` is the full check.

## What it checks

Stable target is the latest non-prerelease GitHub Release. Pre target is the latest GitHub prerelease.

Required matches:

- npm `mmt-testlight` and `mmt-mcp`: `@latest` is the stable target, `@pre` is the pre target
- VS Code Marketplace: stable is the stable target; pre is the pre target without `-pre`
- Open VSX, Homebrew tap, GitHub Action `vX.Y.Z` and `v1`, official MCP Registry `io.github.mshobeyri/multimeter`
- Docker tag `X.Y.Z` and `:latest` share a digest; tag `X.Y.Z-pre` and `:pre` share a digest
- Cursor plugin version matches the newer of the stable extension and the pre-release extension; plugin MCP pin matches npm `@latest`

Pipelines:

- GitHub **Release testlight** for `vX.Y.Z` and `vX.Y.Z-pre`. A failed run is still OK when the failed jobs are only publish jobs and the live versions those jobs publish now match. Otherwise a failed run must list the failed jobs.
- GitHub **Test** on `dev` and `main`
- GitHub **Publish MCP Registry**
- GitHub **Publish Cursor plugin**. No run is a warning; the live plugin version is still checked.
- GitHub **Publish Marketplace** for `vX.Y.Z` and `vX.Y.Z-pre`. A failed run is still OK when the live Marketplace version already matches.

Warnings, still not fine:

- GitHub MCP gallery / VS Code `@mcp` is not listed, or is behind the stable target
- Azure Pipelines task `Testlight@1` is behind and is not published from CI
- A publish key that is stored, referenced by a workflow, or still named in the release docs is deprecated or being deprecated. The check reads secret names only.

## Report

Show the script output. Say everything is fine only when the script exits 0.

If it exits non-zero, list every `FAIL` and `WARN` with the live version or pipeline link. Do not publish, rerun a pipeline, or refresh the `AGENTS.md` table unless the user asks.

Report pipeline times in Europe/Amsterdam.

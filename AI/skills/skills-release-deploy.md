# Release & deploy

## Versions

Only these files are bumped:

| File | Stable `release X.Y.Z` | Pre-release |
|---|---|---|
| `package.json` (VS Code extension) | `X.Y.Z` | `X.Y.Z` (Marketplace forbids `-pre`) |
| `.cursor-plugin/plugin.json` | `X.Y.Z` | `X.Y.Z` (same as the extension; Cursor forbids `-pre`) |
| `mmtcli/package.json` | `X.Y.Z` | `X.Y.Z-pre` |
| `mmtmcp/package.json` | `X.Y.Z` | `X.Y.Z-pre` |
| `mmtmcp/server.json` | same as MCP `package.json` | same as MCP `package.json` |

- **release X.Y.Z** → all three `package.json` files are `X.Y.Z`, tag `vX.Y.Z` (stable).
- **pre-release X.Y.Z** → extension `X.Y.Z`, CLI and MCP `X.Y.Z-pre`, tag `vX.Y.Z-pre`.
- npm: `mmt-testlight` and `mmt-mcp` always publish together with the same version and dist-tag (`latest` or `pre`).

```bash
node scripts/sync-versions.mjs --set 1.42.3      # or 1.42.3-pre
# CHANGELOG.md → ## [1.42.3] or ## [1.42.3-pre]
npm run compile --silent
npm run pack              # stable local VSIX
# npm run pack-pre-release  # pre-release local VSIX (same Marketplace version, --pre-release)
# commit: Release version 1.42.3   (or 1.42.3-pre)
git tag v1.42.3 && git push origin v1.42.3       # or v1.42.3-pre
# after CI and manual stores finish:
node scripts/update-published-versions.mjs
# commit AGENTS.md published-versions table
```

Pushing `vX.Y.Z` or `vX.Y.Z-pre` starts GitHub **Publish Marketplace** (`.github/workflows/publish-marketplace.yml`), which packs and runs `vsce publish --oidc`. Azure Pipelines (`azure-pipelines.yml`) still packs the VSIX on those tags and does not publish. Do not run `vsce publish` locally unless the GitHub Marketplace job failed and trusted publishing cannot be rerun.

Whenever the user asks to **release**, **pre-release**, or **create a version**, always pack a local VS Code VSIX after versions are set (`pack` or `pack-pre-release`). Do not wait to be asked. The VSIX is gitignored (`multimeter-X.Y.Z.vsix` at repo root). After a release or pre-release tag, confirm the GitHub **Publish Marketplace** run published the extension.

CI (`.github/workflows/release-testlight.yml`) publishes from the tag: **build → GitHub Release**, then Docker, npm, Homebrew (stable only), the GitHub Action, and the official MCP Registry (stable only). npm uses `scripts/publish-npm.sh` with GitHub OIDC trusted publishing and waits up to ten minutes for each package and dist-tag. Each package must trust `release-testlight.yml` and `publish-npm.yml`, with `npm publish` and `npm dist-tag` allowed. Docker uses `scripts/publish-docker.sh`. The last job runs `node scripts/check-published.mjs --ci`. A failed build or GitHub Release stops the rest. Missing publish secrets fail the job. If the Docker job failed after the GitHub Release exists, run **Publish Docker** (`.github/workflows/publish-docker.yml`) with the version and no leading `v`. That workflow builds the tag and pushes the image. If the npm job failed after publish, or a dist-tag is wrong, run **Publish npm packages** (`.github/workflows/publish-npm.yml`) with the git ref and `latest` or `pre`. The MCP Registry job uses GitHub OIDC (`id-token: write`); no extra secret. Open VSX is **not** published from CI. VS Code Marketplace uses GitHub trusted publishing (`.github/workflows/publish-marketplace.yml`) for both pre-release and stable tags. If that job failed, rerun it with `workflow_dispatch` and the version without the leading `v`.

| Tag | npm | Docker | GitHub | Homebrew | Action | Marketplace | Open VSX | MCP Registry |
|---|---|---|---|---|---|---|---|---|
| `vX.Y.Z` | `@latest` | `:latest` | latest + `@v1` | tap `mmt-testlight` | `@vX.Y.Z` + `@v1` | **CI** trusted publishing | **manual** (same VSIX) | **CI** (`scripts/publish-mcp-registry.sh`) |
| `vX.Y.Z-pre` | `@pre` | `:pre` | prerelease | skipped | skipped | **CI** trusted publishing `--pre-release` | **skip** | **skip** |

Secrets: `DOCKERHUB_*`, `TESTLIGHT_ACTION_TOKEN`, `HOMEBREW_TAP_TOKEN` (stable Homebrew; Action token is a fallback). npm publish uses GitHub OIDC; each of `mmt-testlight` and `mmt-mcp` must trust `release-testlight.yml` and `publish-npm.yml`. Marketplace publish uses GitHub OIDC; the publisher trusted-publishing policy must name `publish-marketplace.yml`. Open VSX stays manual (`OVSX_PAT` from [open-vsx.org tokens](https://open-vsx.org/user-settings/tokens)).

Do not put versions in comments, READMEs, the GitHub Action default, or website copy. Do not bump lockfiles as part of a release. `scripts/sync-versions.mjs` sets the extension, Cursor plugin, CLI, MCP, and `mmtmcp/server.json` versions. After every release or pre-release, once publishes have finished, run `node scripts/update-published-versions.mjs` so the live table in `AGENTS.md` matches the stores. The Homebrew copy in `packaging/homebrew/mmt-testlight.rb` is a template; the tap `mshobeyri/homebrew-multimeter` is the published formula.

## Pack (always, local)

Root `package.json` is already `X.Y.Z`. Use `EXTENSION.md` as the readme. Always run this when creating a version.

```bash
npm run pack              # stable
npm run pack-pre-release  # same version, --pre-release flag
```

## Binaries

`@yao-pkg/pkg` SEA, Node 22, `--compress Brotli -c package.json` (enhanced SEA; simple `pkg file.js --sea` cannot compress), bundle via `mmtcli/esbuild.mjs --pkg`. Host Node ≥ 22. From `mmtcli`: `npm exec --no -- pkg` (not `npx pkg`). Windows icon: `scripts/apply-windows-icon.mjs` after pack. Layout: `bin/<platform>/testlight`.

## Marketplace & Open VSX

**Pre-release (`vX.Y.Z-pre`):** GitHub **Publish Marketplace** packs, then `vsce publish --oidc --pre-release --packagePath`. Tag `v1.44.0-pre` is excluded. Do not `vsce publish` a pre-release from the laptop unless that GitHub job failed and trusted publishing cannot be rerun.

**Stable (`vX.Y.Z`):** the same workflow packs `multimeter-X.Y.Z.vsix` and publishes it to Marketplace with no `--pre-release`. Open VSX stays manual and uses that same VSIX. **Open VSX is stable only** — never publish a pre-release VSIX there.

```bash
# Open VSX (stable only) — token from https://open-vsx.org/user-settings/tokens
npx --yes ovsx publish "./multimeter-${VERSION}.vsix" -p "$OVSX_PAT"
```

If the GitHub Marketplace job failed, rerun `.github/workflows/publish-marketplace.yml` first. Publish that VSIX locally only after checking the failure and only if trusted publishing cannot be rerun:

```bash
npx vsce publish --packagePath "./multimeter-${VERSION}.vsix" --allow-proposed-apis chatProvider --allow-package-all-secrets --allow-package-env-file
```


Then confirm the version on the publisher page (must match `package.json` / Marketplace):

https://open-vsx.org/user-settings/extensions/mshobeyri/multimeter

Public listing: https://open-vsx.org/extension/mshobeyri/multimeter

`package.json` `homepage` must stay `https://mmt.dev` so the Open VSX listing and Cursor verification point at the site, not GitHub. After publish, confirm the listing homepage is `https://mmt.dev`.

If the version is stale, re-publish the same VSIX. Do not create a second Open VSX namespace.

## Official MCP Registry (CI on stable)

Stable tags publish `mmtmcp/server.json` from `.github/workflows/release-testlight.yml` (`mcp-registry` job) after npm. `.github/workflows/publish-mcp-registry.yml` publishes the same registry with GitHub OIDC, including a catch-up of npm `@latest` while the tree is a pre-release. PulseMCP, Glama, and GitHub MCP gallery sync from this record. **Skip pre-release versions** — do not publish `X.Y.Z-pre` here.

If the CI job failed, rerun **Publish MCP Registry** (`workflow_dispatch`). Manual fallback after npm `mmt-mcp@X.Y.Z` is on `@latest`:

```bash
# once per machine if needed
brew install mcp-publisher
mcp-publisher login github

# from repo root
bash scripts/publish-mcp-registry.sh
```

Then confirm the latest record is `X.Y.Z` (same as `mmtmcp/package.json` / `mmtmcp/server.json`):

https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.mshobeyri/multimeter

Namespace stays `io.github.mshobeyri/multimeter`. Do not create a second name.

GitHub MCP gallery (`https://github.com/mcp`, VS Code `@mcp` search) is a separate curated list. First listing is a one-time request to `partnerships@github.com`. After that, new official-registry versions sync there.

## Other channels

- **Homebrew**: CI updates tap `mshobeyri/homebrew-multimeter` after a **stable** GitHub Release (`scripts/publish-homebrew.sh`).
- **Action**: `mmtaction/` ↔ `mshobeyri/testlight-action`. Default install is `mmt-testlight@latest`. This repo’s workflows do not consume that Action; customers do (`uses: mshobeyri/testlight-action@v1`).
- **Azure task**: `mmtazure/` packs an Azure Pipelines task (`Testlight@1`) with the same YAML inputs. Not published from CI yet.
- **MCP Registry**: `server.json` version tracks npm `mmt-mcp`. Stable tags publish it from CI (`scripts/publish-mcp-registry.sh`, GitHub OIDC). `.github/workflows/publish-mcp-registry.yml` catches the registry up to npm `@latest` and can be rerun by hand.
- **Cursor plugin**: `.cursor-plugin/plugin.json` version tracks the extension (`X.Y.Z`, no hyphen). Pushes to `main` that change plugin files mirror to `mshobeyri/multimeter-plugin` (`.github/workflows/publish-cursor-plugin.yml`, `scripts/publish-cursor-plugin.sh`, secret `TESTLIGHT_ACTION_TOKEN` with Contents read and write on that repo). Submit **that** repo to Cursor Marketplace (`cursor.com/marketplace/publish`), not this monorepo. Listing updates are still a manual re-submit after review.

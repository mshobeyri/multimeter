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
```

Pushing `vX.Y.Z-pre` also starts Azure Pipelines (`azure-pipelines.yml`): pack + `vsce publish --pre-release` to publisher `mshobeyri`. Do not run `vsce publish` locally for a pre-release unless that Azure job failed. Stable Marketplace publish stays manual.

Whenever the user asks to **release**, **pre-release**, or **create a version**, always pack a local VS Code VSIX after versions are set (`pack` or `pack-pre-release`). Do not wait to be asked. The VSIX is gitignored (`multimeter-X.Y.Z.vsix` at repo root). After a pre-release tag, confirm the Azure DevOps run for `azure-pipelines.yml` published the extension.

CI (`.github/workflows/release-testlight.yml`) publishes from the tag: **build → GitHub Release**, then Docker, npm, Homebrew (stable only), and the GitHub Action. A failed build or GitHub Release stops the rest. Missing publish secrets fail the job. Open VSX and the official MCP Registry are **not** published from CI. VS Code Marketplace **pre-releases** use Azure Pipelines (`azure-pipelines.yml`); stable Marketplace is still manual.

| Tag | npm | Docker | GitHub | Homebrew | Action | Marketplace | Open VSX | MCP Registry |
|---|---|---|---|---|---|---|---|---|
| `vX.Y.Z` | `@latest` | `:latest` | latest + `@v1` | tap `mmt-testlight` | `@vX.Y.Z` + `@v1` | **manual** | **manual** (same VSIX) | **manual** (`mcp-publisher`) |
| `vX.Y.Z-pre` | `@pre` | `:pre` | prerelease | skipped | skipped | **Azure Pipelines** `--pre-release` | **skip** | **skip** |

Secrets: `NPM_TOKEN`, `DOCKERHUB_*`, `TESTLIGHT_ACTION_TOKEN`, `HOMEBREW_TAP_TOKEN` (stable Homebrew; Action token is a fallback). Marketplace PAT `VSCE_PAT` lives on the Azure DevOps pipeline (org `mehrdadshobeyri`, project `multimeter`), not in GitHub. Open VSX stays manual (`OVSX_PAT` from [open-vsx.org tokens](https://open-vsx.org/user-settings/tokens)).

Do not put versions in comments, READMEs, the GitHub Action default, or website copy. Do not bump lockfiles as part of a release. `scripts/sync-versions.mjs` sets the extension, Cursor plugin, CLI, MCP, and `mmtmcp/server.json` versions.

## Pack (always, local)

Root `package.json` is already `X.Y.Z`. Use `EXTENSION.md` as the readme. Always run this when creating a version.

```bash
npm run pack              # stable
npm run pack-pre-release  # same version, --pre-release flag
```

## Binaries

`@yao-pkg/pkg` SEA, Node 22, `--compress Brotli -c package.json` (enhanced SEA; simple `pkg file.js --sea` cannot compress), bundle via `mmtcli/esbuild.mjs --pkg`. Host Node ≥ 22. From `mmtcli`: `npm exec --no -- pkg` (not `npx pkg`). Windows icon: `scripts/apply-windows-icon.mjs` after pack. Layout: `bin/<platform>/testlight`.

## Marketplace & Open VSX

**Pre-release (`vX.Y.Z-pre`):** Azure Pipelines file `azure-pipelines.yml` (DevOps org `mehrdadshobeyri`, project `multimeter`). Trigger is that tag only. It packs, then `vsce publish --pre-release --packagePath` using pipeline secret `VSCE_PAT`. Manual runs on a branch pack only. Tag `v1.44.0-pre` is excluded. Do not `vsce publish` a pre-release from the laptop unless Azure failed.

**Stable (`vX.Y.Z`):** still manual, after the tag is out and the local VSIX exists (`multimeter-X.Y.Z.vsix`). Same file for Marketplace and Open VSX. **Open VSX is stable only** — never publish a pre-release VSIX there.

```bash
# VS Code Marketplace (stable)
npx vsce publish --readme-path EXTENSION.md --allow-package-all-secrets --allow-package-env-file
# or: npm run publish

# Open VSX (stable only) — token from https://open-vsx.org/user-settings/tokens
npx --yes ovsx publish "./multimeter-${VERSION}.vsix" -p "$OVSX_PAT"
```

Then confirm the version on the publisher page (must match `package.json` / Marketplace):

https://open-vsx.org/user-settings/extensions/mshobeyri/multimeter

Public listing: https://open-vsx.org/extension/mshobeyri/multimeter

`package.json` `homepage` must stay `https://mmt.dev` so the Open VSX listing and Cursor verification point at the site, not GitHub. After publish, confirm the listing homepage is `https://mmt.dev`.

If the version is stale, re-publish the same VSIX. Do not create a second Open VSX namespace.

## Official MCP Registry (manual, stable only)

Do this after the **stable** tag is out and npm `mmt-mcp@X.Y.Z` is on `@latest`. PulseMCP, Glama, and other indexes ingest this record. **Skip pre-releases** — do not publish `X.Y.Z-pre` here.

`mmtmcp/server.json` is already synced to the MCP npm version. Publish that file:

```bash
# once per machine if needed
brew install mcp-publisher
mcp-publisher login github

# from repo root, after npm latest is live
cd mmtmcp
mcp-publisher publish
```

Then confirm the latest record is `X.Y.Z` (same as `mmtmcp/package.json` / `mmtmcp/server.json`):

https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.mshobeyri/multimeter

Namespace stays `io.github.mshobeyri/multimeter`. Do not create a second name.

## Other channels

- **Homebrew**: CI updates tap `mshobeyri/homebrew-multimeter` after a **stable** GitHub Release (`scripts/publish-homebrew.sh`).
- **Action**: `mmtaction/` ↔ `mshobeyri/testlight-action`. Default install is `mmt-testlight@latest`. This repo’s workflows do not consume that Action; customers do (`uses: mshobeyri/testlight-action@v1`).
- **Azure task**: `mmtazure/` packs an Azure Pipelines task (`Testlight@1`) with the same YAML inputs. Not published from CI yet.
- **MCP Registry**: `server.json` version tracks npm `mmt-mcp`. After a **stable** npm publish, run `mcp-publisher publish` from `mmtmcp/` (see above). Not published from CI.
- **Cursor plugin**: `.cursor-plugin/plugin.json` version tracks the extension (`X.Y.Z`, no hyphen). Pushes to `main` that change plugin files mirror to `mshobeyri/multimeter-plugin` (`.github/workflows/publish-cursor-plugin.yml`, `scripts/publish-cursor-plugin.sh`, secret `TESTLIGHT_ACTION_TOKEN`). Submit **that** repo to Cursor Marketplace (`cursor.com/marketplace/publish`), not this monorepo. Listing updates are still a manual re-submit after review.

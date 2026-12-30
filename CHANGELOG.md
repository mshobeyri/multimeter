# Change Log

All notable changes to the **Multimeter** extension will be documented in this file.

## [1.55.0-pre]

Pre-release. VS Code extension `1.55.0`; Testlight CLI and MCP `1.55.0-pre` on `@pre`.

### Editor / UI

- Replace the sandbox neon frame with an expanded SANDBOX control
- Make WebSocket Send connect, and move Connect to the more menu
- Refine mmtview motion with shared tokens and quiet reveals

### Release

- Publish npm with GitHub trusted publishing
- Publish Marketplace with GitHub trusted publishing
- Warn when publish keys are deprecated or being deprecated
- Fix the Cursor plugin version check and the plugin publish error

## [1.54.2]

Stable release of the 1.54.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.54.2` on `@latest`.

### Editor / History

- Run a Multimeter file from the Explorer context menu
- Replay a History request as a Temp File API, including HTTP, GraphQL, gRPC, WebSocket, and mock requests
- Keep History storage compact and cached, and write replayed API files in canonical key order
- Show selected environment presets in the status bar
- Use Unicode marks in the YAML and UI layout menu
- Use a themed popup for the suite item status filter so Windows matches other platforms
- Open suite and test boxes from the whole row, not only the filename
- Fix API Send hanging in debug hosts

### Environment / runs

- Load the nearest `env.mmt` in the editor
- Await environment saves before refresh, and keep cleared environment storage as an array
- Share one run setup across the editor, chat, and CLI
- Report missing run files as not found, and fail when an explicit env file is missing
- Validate suite, env, and other document types, and surface parse errors during import walks
- Isolate parallel suite children

### CLI / MCP

- Rename the CLI env file flag to `--environment-file`
- Add MCP run example and tag options, and report the MCP package version
- Accept the offline docs topic in MCP, and put MCP check failures in `failures`
- Write suite exports after an MCP run, and open gallery samples from validate and MCP tools
- Match MCP and chat runs to the CLI and editor

### Telemetry

- Always attach common properties, and record convert-to-Postman, MCP identity, parse, network, and editor errors

## [1.54.1-pre]

Pre-release. VS Code extension `1.54.1`; Testlight CLI and MCP `1.54.1-pre` on `@pre`.

### Editor / UI

- Use a themed popup for the suite item status filter so Windows matches other platforms
- Open suite and test boxes from the whole row, not only the filename

### Telemetry

- Always attach common properties, and record convert-to-Postman, MCP identity, parse, network, and editor errors

## [1.54.0-pre]

Pre-release. VS Code extension `1.54.0`; Testlight CLI and MCP `1.54.0-pre` on `@pre`.

### Editor / History

- Run a Multimeter file from the Explorer context menu
- Replay a History request as a Temp File API, including HTTP, GraphQL, gRPC, WebSocket, and mock requests
- Keep History storage compact and cached, and write replayed API files in canonical key order
- Show selected environment presets in the status bar
- Use Unicode marks in the YAML and UI layout menu
- Fix API Send hanging in debug hosts

### Environment / runs

- Load the nearest `env.mmt` in the editor
- Await environment saves before refresh, and keep cleared environment storage as an array
- Share one run setup across the editor, chat, and CLI
- Report missing run files as not found, and fail when an explicit env file is missing
- Validate suite, env, and other document types, and surface parse errors during import walks
- Isolate parallel suite children

### CLI / MCP

- Rename the CLI env file flag to `--environment-file`
- Add MCP run example and tag options, and report the MCP package version
- Accept the offline docs topic in MCP, and put MCP check failures in `failures`
- Write suite exports after an MCP run, and open gallery samples from validate and MCP tools
- Match MCP and chat runs to the CLI and editor

## [1.53.1]

Stable release of the 1.53.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.53.1` on `@latest`.

### Samples / gallery

- Ship runnable built-in samples, and let files, CLI, and MCP refer to them as `mmt-gallery:`
- Add GraphQL and SOAP routes on the Multimeter test server, and point those gallery samples at `https://test.mmt.dev`

### Suites / reports

- Add suite `mode: parallel` or `sequential`
- Suggest `sequential` first in suite `mode` autocomplete
- Show suite tree run, go-to-file, and first-fail actions on row hover
- Add hover copy on report steps
- Allow `title`, `details`, and `report` beside an inline `check` or `assert`

### Editor / environment

- Show the current YAML / UI layout in a title-bar menu, including global layout choices
- Add a title-bar button to open the project env file
- Use a file-and-globe icon for env files and variables

### API tester

- Polish the request mode control, and switch to Edit when editing in Telescope
- Limit Copy as to API files
- Fix GraphQL Send so the tester posts the operation body

### Test server

- Use Web Crypto for random bytes so the Cloudflare Worker can deploy

### README

- Tighten the README intro, add the Glama MCP score badge, and remove demo download links

## [1.53.0-pre]

Pre-release. VS Code extension `1.53.0`; Testlight CLI and MCP `1.53.0-pre` on `@pre`.

### Samples / gallery

- Ship runnable built-in samples, and let files, CLI, and MCP refer to them as `mmt-gallery:`
- Add GraphQL and SOAP routes on the Multimeter test server, and point those gallery samples at `https://test.mmt.dev`

### Suites / reports

- Add suite `mode: parallel` or `sequential`
- Show suite tree run, go-to-file, and first-fail actions on row hover
- Add hover copy on report steps
- Allow `title`, `details`, and `report` beside an inline `check` or `assert`

### Editor / environment

- Show the current YAML / UI layout in a title-bar menu, including global layout choices
- Add a title-bar button to open the project env file
- Use a file-and-globe icon for env files and variables

### API tester

- Polish the request mode control, and switch to Edit when editing in Telescope
- Limit Copy as to API files
- Fix GraphQL Send so the tester posts the operation body

### Test server

- Use Web Crypto for random bytes so the Cloudflare Worker can deploy

### README

- Tighten the README intro, add the Glama MCP score badge, and remove demo download links

## [1.52.2]

Stable release of the 1.52.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.52.2` on `@latest`.

### API tester

- Expand Sandbox / Telescope / Edit as inline icons when the request header has room; compact to a menu when tight
- Order mode icons Sandbox · Telescope · Edit; frame sandbox on the API tester without dimming
- Move environment globe into the editor title bar (next to YAML layout)
- Hide omit leaves in Telescope JSON/XML instead of showing null

### Suite / reports

- Warm a shared suite FileStore after open so Start can join the same hierarchy pipeline instead of cold-loading every nested file
- Prefer open editor buffers, reload on stamp change, clear FileStore when the suite tab closes, and drop import JS cache at suite run end
- Add root suite `params` for extra report overview fields (resolved at export across HTML / Markdown / MMT / JUnit)
- Allow dynamic suite `params` extras on `type: report` overview / summary in the YAML schema
- Report every `call` / `http` step even when it has no `expect` / `require` (`report:` still controls all / fails / none)
- Add suite autocomplete for environment and export

### Convert / export

- Fix curl and Postman export for XML and other non-JSON body formats
- Harden Windows curl quoting for cmd and Win32 argv

### Editor / docs

- Add Copy as section to the YAML context menu
- Remove emoji from README and marketplace readme

### Website (mmt.dev)

- Redesign with a shared night palette and Git CSS demo
- Tighten hero spacing; match roadmap check rings; tone marketing gradients to brand rules
- Match hero Send button proportions to the extension control

## [1.52.1-pre]

Pre-release. VS Code extension `1.52.1`; Testlight CLI and MCP `1.52.1-pre` on `@pre`.

### Suite performance

- Warm a shared suite FileStore (`path → content`) after open so Start can join the same hierarchy pipeline instead of cold-loading every nested file via `openTextDocument`
- Prefer open editor buffers, reload on stamp change, clear FileStore when the suite tab closes, and drop import JS cache at suite run end

### Reports

- Allow dynamic suite `params` extras on `type: report` overview / summary in the YAML schema (string | number | boolean)
- Refresh report-generation example outputs for suite params / tagged pre-release

## [1.52.0-pre]

Pre-release. VS Code extension `1.52.0`; Testlight CLI and MCP `1.52.0-pre` on `@pre`.

### Reports / tests

- Report every `call` / `http` step even when it has no `expect` / `require` (`report:` still controls all / fails / none)

### Suite

- Add root suite `params` for extra report overview fields (resolved at export; overrides defaults across HTML / Markdown / MMT / JUnit)
- Add suite autocomplete for environment and export

### Convert / export

- Fix curl and Postman export for XML and other non-JSON body formats

### API tester

- Hide omit leaves in Telescope JSON/XML instead of showing null

## [1.51.2]

Stable release of the 1.51.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.51.2` on `@latest`.

### API tester / examples

- Soft **Expect** checks live under **Outputs** (view + edit); show actual output values beside field keys
- For imported Postman / Bruno / OpenAPI example snapshots, replace the response Expect tab with a **map** icon that toggles live vs expected status / headers / body (expected values at 50% opacity)
- Fix multi-value Expect pass/fail icons; drop standalone Outputs ticks
- Align empty-state padding under Outputs (Expect / Setenv) with Doc description
- Add Open Food Facts, Shields.io, and PokéAPI real-project Multimeter example suites

### Suite

- Keep pending icons when starting a partial run; disable row Run while a run is active
- Refresh the suite tree on run so edited imported suites show up
- Roll up parent suite and group status after partial runs
- Settle pending items at run end; handle stop before a partial run starts
- Classify invalid suite status via typed validation errors; unify status rollup in core
- Mark leftover running suite nodes invalid instead of failed
- Click the fail icon on a suite tree row to open the boxes down to the first failed case
- Add a hover animation to the clickable fail icon
- Fix the passed count not resetting on a new run (sometimes seen on Windows) by ignoring stale async report-spill results

### Performance (large suites)

- Speed up the skipped count for suites with thousands of skipped items
- Cache report size estimates so spill checks no longer re-serialize every flush
- Batch hierarchy UI updates while loading so the tree is not rebuilt for every response
- Limit hierarchy requests to the extension host to 8 at a time, with first sections served before deep loads
- Write spilled reports to storage in batches instead of one node at a time

### Convert / export

- Harden **Convert to Postman** export fidelity and coverage

### Docs

- Document deep equality to lists vs expect multi-check (use check/assert object form for `== [1, 2]`)
- Restore the intro image on the Marketplace extension readme

## [1.51.1-pre]

Pre-release. VS Code extension `1.51.1`; Testlight CLI and MCP `1.51.1-pre` on `@pre`.

### API tester / examples

- Soft **Expect** checks live under **Outputs** (view + edit); show actual output values beside field keys
- For imported Postman / Bruno / OpenAPI example snapshots, replace the response Expect tab with a **map** icon that toggles live vs expected status / headers / body (expected values at 50% opacity)
- Fix multi-value Expect pass/fail icons; drop standalone Outputs ticks
- Align empty-state padding under Outputs (Expect / Setenv) with Doc description

### Suite

- Keep pending icons when starting a partial run; disable row Run while a run is active
- Refresh the suite tree on run so edited imported suites show up
- Roll up parent suite and group status after partial runs
- Settle pending items at run end; handle stop before a partial run starts
- Classify invalid suite status via typed validation errors; unify status rollup in core
- Mark leftover running suite nodes invalid instead of failed

## [1.51.0-pre]

Pre-release. VS Code extension `1.51.0`; Testlight CLI and MCP `1.51.0-pre` on `@pre`.

### Suite hierarchy

- Click the fail icon on a suite tree row to open the boxes down to the first failed case
- Add a hover animation to the clickable fail icon
- Fix the passed count not resetting on a new run (sometimes seen on Windows) by ignoring stale async report-spill results

### Performance (large suites)

- Speed up the skipped count for suites with thousands of skipped items
- Cache report size estimates so spill checks no longer re-serialize every flush
- Batch hierarchy UI updates while loading so the tree is not rebuilt for every response
- Limit hierarchy requests to the extension host to 8 at a time, with first sections served before deep loads
- Write spilled reports to storage in batches instead of one node at a time

### Convert / export

- Harden **Convert to Postman** export fidelity and coverage

### Website / docs

- Restore the intro image on the Marketplace extension readme

## [1.50.2]

Stable release of the 1.50.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.50.2` on `@latest`.

### Convert / export

- Add **Convert to Postman** exit export for `.mmt` files (api/test/suite → Collection v2.1; env → Postman environment JSON)

### API tester

- Add isolated **Sandbox** request mode beside Edit and Telescope (icon dropdown)
- Sandbox clones the current YAML for Send without writing the file; YAML edits and **Reset** re-clone from the file
- Soft sand-yellow frame (curved, 20% opacity) while Sandbox is active; slow dual neon border animation
- Fix sandbox body resolve lagging one keystroke behind live YAML edits
- Add YAML context menu to copy trimmed request YAML and a platform-appropriate curl command
- Document request modes (Edit / Telescope / Sandbox)

### Telemetry

- Add anonymous extension usage telemetry via App Insights (feature flags only; no API payloads)
- Document opt-out and privacy on docs, FAQ, roadmap, and privacy pages

### Website / docs

- Emphasize reviewable YAML and declarative test flows in hero and AI agent docs
- Add adoption AI docs for IDE, CI, and migration fit
- Show Multimeter demo as an inline README video; nudge hero test.mmt tab clicks
- Update roadmap

### Release

- Allow `chatProvider` proposed API when publishing to the VS Code Marketplace

## [1.50.1-pre]

Pre-release. VS Code extension `1.50.1`; Testlight CLI and MCP `1.50.1-pre` on `@pre`.

### Convert / export

- Add **Convert to Postman** exit export for `.mmt` files (api/test/suite → Collection v2.1; env → Postman environment JSON)

### API tester

- Add YAML context menu to copy trimmed request YAML and a platform-appropriate curl command
- Add a slow dual neon border animation for Sandbox mode

### Telemetry

- Add anonymous extension usage telemetry via App Insights (feature flags only; no API payloads)
- Document opt-out and privacy on docs, FAQ, roadmap, and privacy pages

### Website / docs

- Emphasize reviewable YAML and declarative test flows in hero and AI agent docs
- Add adoption AI docs for IDE, CI, and migration fit
- Show Multimeter demo as an inline README video; nudge hero test.mmt tab clicks
- Update roadmap

## [1.50.0-pre]

Pre-release. VS Code extension `1.50.0`; Testlight CLI and MCP `1.50.0-pre` on `@pre`.

### API tester

- Add isolated **Sandbox** request mode beside Edit and Telescope (icon dropdown)
- Sandbox clones the current YAML for Send without writing the file; YAML edits and **Reset** re-clone from the file
- Soft sand-yellow frame (curved, 20% opacity) while Sandbox is active
- Fix sandbox body resolve lagging one keystroke behind live YAML edits
- Document request modes (Edit / Telescope / Sandbox)

## [1.49.2]

Stable release of the 1.49.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.49.2` on `@latest`.

### Checks / expect

- Preserve types for whole-value `${…}` refs in expect, check, var/set, and templates (no longer string-wrapped)
- Only unwrap a single whole-value `${…}` as a typed ref; any second `${` (e.g. `${a}_${b}`, `${a}${b}`, `<<i:a>>_<<i:b>>`) stays a string template
- Mixed text like `${x}other` stays a string template; YAML numbers and bare text keep prior behavior

### Tokens / timing

- Fix `e:` / `i:` resolution on delay and repeat
- Fix list-item token highlight
- Fix `c:` future/past args leaking as a literal postfix

### Website

- Refresh comparison table with help tips and clearer rows

## [1.49.1-pre]

Pre-release. VS Code extension `1.49.1`; Testlight CLI and MCP `1.49.1-pre` on `@pre`.

- Only unwrap a single whole-value `${…}` as a typed ref; any second `${` (e.g. `${a}_${b}`, `${a}${b}`, `<<i:a>>_<<i:b>>`) stays a string template

## [1.49.0-pre]

Pre-release. VS Code extension `1.49.0`; Testlight CLI and MCP `1.49.0-pre` on `@pre`.

### Checks / expect

- Preserve types for whole-value `${…}` refs in expect, check, var/set, and templates (no longer string-wrapped)
- Mixed text like `${x}other` stays a string template; YAML numbers and bare text keep prior behavior

### Tokens / timing

- Fix `e:` / `i:` resolution on delay and repeat
- Fix list-item token highlight
- Fix `c:` future/past args leaking as a literal postfix

### Website

- Refresh comparison table with help tips and clearer rows

## [1.48.4]

Stable release. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.48.4` on `@latest`.

- Release CI: build macOS arm64 on `macos-15` ( `macos-14` jobs were cancelling with no runner, blocking GitHub Release / npm)

## [1.48.3]

Stable release. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.48.3` on `@latest`.

- Fix incomplete `package-lock.json` so `npm ci` works with workspaces (unblocks Release testlight / npm publish after 1.48.2)

*(1.48.3 tag builds passed `npm ci`, but the workflow was cancelled when the macOS arm64 job never got a runner; use 1.48.4.)*

## [1.48.2]

Stable release of the 1.48.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.48.2` on `@latest`.

*(GitHub Release / npm for 1.48.2 did not publish — CI `npm ci` failed on a broken lockfile; use 1.48.3.)*

### Panels

- Default Environment Variables and History to the bottom Multimeter panel with a single collapsed **Views** dock
- **Reset panels state** (Views list + command) restores sidebar vs bottom layout
- Remove the duplicate sidebar Views dock

### Editor / tokens

- YAML hover for `e:` / `r:` / `c:` shows resolved values with BodyView-style instant tips
- Reuse the field-preview cache for hover so samples match telescope / Send
- Ctrl+click `e:` tokens opens the Environment panel focused on that variable
- Fix live `e:` under API Tester Send for file-backed env targets and for XML, urlencoded, and text bodies

### Environment

- OS `$VAR` env refs; defer OS refs through API resolve like live `./` paths; docs and examples

### Website

- Home layout: speed section, 2×2 capabilities, clearer FAQ, compact CTA panel
- Why AI page with orbit graphic; Environment / History dock grouping
- Remove unused images; add demo screenshots

## [1.48.1-pre]

Pre-release. VS Code extension `1.48.1`; Testlight CLI and MCP `1.48.1-pre` on `@pre`.

- Fix live `e:` under API Tester Send for XML, urlencoded, and text bodies (bare, entity-escaped, and percent-encoded forms)

## [1.48.0-pre]

Pre-release. VS Code extension `1.48.0`; Testlight CLI and MCP `1.48.0-pre` on `@pre`.

### Editor / tokens

- YAML hover for `e:` / `r:` / `c:` shows resolved values with BodyView-style instant tips
- Reuse the field-preview cache for hover so samples match telescope / Send (including first type)
- Ctrl+click `e:` tokens opens the Environment panel focused on that variable
- Fix live `e:` under API Tester Send for file-backed env targets

### Website

- Home layout: speed section, 2×2 capabilities, clearer FAQ, compact CTA panel
- Why AI page with orbit graphic; Environment / History dock grouping

## [1.47.1]

Stable release of the 1.47.x line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.47.1` on `@latest`.

- Cache panel for in-run test-call and live-env `cache:` entries; docs nav and Cache panel docs
- Connections: close on row hover; WebSocket close fix; HTTP keep-alive tracking
- Environment: keep file/manual rows when `setenv` writes runtime; fix runtime value padding over type chip / remove
- API and Test Inputs: reset control to restore YAML defaults (hidden when an example is selected)
- Editor: hollow play (▷) for running-file explorer badges

## [1.47.0-pre]

Pre-release. VS Code extension `1.47.0`; Testlight CLI and MCP `1.47.0-pre` on `@pre`.

### Panels

- Add Cache panel for in-run test-call and live-env `cache:` entries (view-only, hover-free rows like Temp Files; click title to open source; expand in/out JSON)
- Connections: close button on row hover; fix WebSocket close; record HTTP keep-alive activity; document when HTTPS rows stay visible

### Environment

- Keep file/manual env rows when `setenv` writes runtime values (runtime coexists; resolve runtime-first)

### Editor

- Use hollow play (▷) for running-file explorer badges

## [1.46.5]

Stable release of the 1.46.x pre-release line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.46.5` on `@latest`.

- Reports: suite-like tree with portable `+/` paths; skipped results; omit passed expects; optional git commit/branch/tag; `c:report_folder` in export paths
- Git current tokens (`c:commit`, `c:branch`, …); short names with full SHA for commit; fetch snapshot for API UI only when needed
- API tester: remint `r:` / `c:` on Send; telescope tips from Send cache; sync telescope to wire values; circled pause glyph
- Suite: faster open (title → first section → deepen); spinning status while hierarchy loads; expand top-level suites by default; cap parallel runs at CPU × 4
- Editor: Run in testlight from More menu; yellow Resume when paused; fix Send/glyph drift
- Environment: nested env choice objects; separate API defaults from test fixtures
- Core / network: domain folders under `core/src`; split `networkCore`; in-process `local.mmt.dev` test server and e2e API tests
- Docs / samples: default multi-API project layout; open-meteo and CountryInfo SOAP real-project samples

## [1.46.4-pre]

Pre-release. VS Code extension `1.46.4`; Testlight CLI and MCP `1.46.4-pre` on `@pre`.

### Suite

- Show spinning status icon while suite hierarchy boxes load their first section

### API tester

- Fetch git current snapshot only when the API uses git `c:` tokens
- Prefer short git current-token names; `c:commit` resolves to the full SHA

### Editor

- Use circled pause status icon matching play/stop glyphs

### Docs / samples

- Add CountryInfo SOAP real-project sample for SoapUI migration

## [1.46.3-pre]

Pre-release. VS Code extension `1.46.3`; Testlight CLI and MCP `1.46.3-pre` on `@pre`.

### Environment

- Support nested env choice objects and separate API defaults from test fixtures

### Suite

- Cap suite parallel runs at CPU cores × 4

### Editor

- Add Run in testlight from the test and suite More menu
- Show yellow Resume on paused test/suite runs
- Fix Send/glyph drift on API run flows

### Core / network

- Organize `core/src` into domain folders; remove flat re-export stubs
- Split `networkCore` into focused HTTP, WS, and local transport modules
- Add in-process `local.mmt.dev` test server shared with the Cloudflare worker
- Add end-to-end API run and request-to-response unit tests via `local.mmt.dev`

### Docs / samples

- Document default multi-API project layout and where env vs JSON vs direct values live
- Add open-meteo real-project sample suites and Postman timing compare on the website

## [1.46.2-pre]

Pre-release. VS Code extension `1.46.2`; Testlight CLI and MCP `1.46.2-pre` on `@pre`.

### API tester Send

- Remint `r:` / `c:` on each Send and pass the snapshot so core does not remint again
- Tip token hover from the Send cache for body (JSON/XML/urlencoded), headers, params, cookies, and URL-bar query

### Suite

- Speed up suite open with title-only load then deepen

## [1.46.1-pre]

Pre-release. VS Code extension `1.46.1`; Testlight CLI and MCP `1.46.1-pre` on `@pre`.

### Suite

- Expand top-level suite items by default on open and request their hierarchy without blocking the panel

### API tester telescope

- Sync telescope UI to wire `r:` / `c:` values after Send

### Website

- Match hero test report to real overview and step boxes

## [1.46.0-pre]

Pre-release. VS Code extension `1.46.0`; Testlight CLI and MCP `1.46.0-pre` on `@pre`.

### Reports

- Redesign reports as a suite-like tree with portable `+/` paths
- Handle skipped results in MMT report parse, export, and schema
- Omit passed expects from MMT report storage
- Add optional git commit, branch, and tag to report overviews
- Add `c:report_folder` and expand `c:` tokens in export paths
- Add git-structured report exports to the report generation example

### Current / git tokens

- Add git current tokens (`c:git_*`) and update examples
- Inject git snapshot into the API tester webview so telescope can resolve `c:git_*`
- Stringify boolean and number HTTP header values before send (so `c:git_dirty` is not omitted)

### API tester telescope

- Resolve `c:` tokens in field preview (headers, params, cookies, URL)
- Freeze `r:` field-preview samples until Send or telescope toggle again
- Underline embedded `<<c:…>>` / `{{c:…}}` values inside mixed literal fields
- Fix sibling field highlight collisions (short slices vs longer values)

## [1.45.3]

Stable release of the 1.45.x pre-release line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.45.3` on `@latest`.

- API tester: custom cross-platform method menu; keep request/response tabs mounted after warm; fade-in editor shell; overlay empty and in-flight response states; hide omit headers/query/cookies in resolved view; auth secrets as plain token fields
- Expects: show resolved expected under got for token RHS; keep `>` / `>=` and other operators unquoted after format
- Environment: type-aware values with type chips; merge-safe Apply/Clear; live `(live)` file open; file-backed env resolves; setenv chaining across API, test, and suite
- Editor: YAML pane layout setting; schema validation diagnostics; running-file Explorer badges; Pause/Resume for test and suite; Run/Stop and cancel timing improvements
- Headers: block default headers with `omit`; preserve literal `omit` in XML and urlencoded bodies
- Temp files: rename from YAML `title` as snake_case; warn on invalid example ids
- Docs: restructure test step docs; input/output parameter docs; input options picker; XML format examples via `/echo/xml`
- Mock server: copy server address; Run in mock server panel
- Website: change intro image; match hero controls to current tester UI

## [1.45.2-pre]

Pre-release. VS Code extension `1.45.2`; Testlight CLI and MCP `1.45.2-pre` on `@pre`.

### Temp files

- Rename temp files from the YAML `title` as lowercase snake_case (`Echo Login` → `echo_login.mmt`), with numeric collision suffixes (`echo_login1.mmt`, …)

### Examples and validation

- Warn on invalid example ids; slug spaces when expanding deprecated `name`

### Mock server

- Add copy server address command to the Mock Server panel

### API Send and History

- Run API Send from YAML and record History from wire requests

### Test server / docs

- Add `/echo/xml` on the Cloudflare test server and point XML format examples at it

## [1.45.1-pre]

Pre-release. VS Code extension `1.45.1`; Testlight CLI and MCP `1.45.1-pre` on `@pre`.

### API tester

- Keep request and response data tabs mounted after a background warm so later switches skip remount cost (Doc / Auth / Settings stay on demand)
- Fade in the editor shell on open
- Overlay empty and in-flight states on the response pane; keep the previous response while a new Send is in flight
- Hide omit headers, query, and cookies in the resolved tester view
- Show auth secrets as plain token fields and fix token padding
- Keep KV draft order when numeric keys reorder Record echoes
- Use a tinted squircle for the active telescope tool

### Editor and layout

- Add a YAML pane layout setting for open and split
- Move layout title actions after Open Changes
- Forward schema validation errors to VS Code diagnostics
- Badge running files in Explorer via file decorations
- Dirty test and suite editors via insert-delete markModified; stop dirtying while tests or mocks run
- Block text selection on UI chrome except copy surfaces

### Expect operators and format

- Keep `>` and `>=` expect operators unquoted after format
- Unquote all expect operators after UI edits and format

### Environment

- Make Environment panel values type-aware with type chips
- Make env Apply/Clear merge-safe and open live files via `(live)`
- Use variable name as label for bare scalar env defs
- Allow selecting env names and history request metadata
- Document live environment variables and Apply / Clear

### Website

- Match hero API and run controls to the current tester UI
- Add Multimeter to the demo activity bar and tidy hero dividers

## [1.45.0-pre]

Pre-release. VS Code extension `1.45.0`; Testlight CLI and MCP `1.45.0-pre` on `@pre`.

### Headers and omit

- Block default headers with `omit` and stop axios from re-adding them
- Preserve literal `omit` in XML and urlencoded body editors

### Run controls

- Add Pause/Resume for test and suite runs
- Keep editors dirty while a run is active so close Cancel preserves the run
- Offer Stop/Open from the status bar for Run in Core only
- Open the running file from the status bar
- Keep Run/Stop active until the test finishes and join More beside Run
- Delay revealing cancel/stop on send and run buttons; match the load rotator to the codicon spin
- Stop Cancel from finishing as failed or leaking into the next run

### Mock server

- Add Run in the mock server panel and stop UI mocks on editor close
- Use SendButton for mock server run/stop control

### Environment

- Resolve `./…mmt` env values by running the file for the first output; allow `cache:` on API files so file-backed env works for all types
- Use a per-run process EnvStore instead of embedding env in generated JS
- Share in-flight file-backed env resolves; keep `./…mmt` tokens unresolved until runtime
- Soft-fail file-backed env resolves and fix convertor regressions
- Promote suite `setenv` into the Environment panel once per run
- Add scoped clear actions; rebuild `e:` autocomplete suggestions
- Put file-backed env open and remove controls inside value fields; show a file icon for env vars loaded from a file
- Fix Environment panel table column widths and tighten table chrome

### setenv and API

- Add `setenv` chaining across API, test, and suite runs
- Make API body optional and stop adding an empty body or default protocol
- Log API Response at info for direct runs
- Fix Auth tab layout and api-key placement
- Remove the unused `data` test step

### API tester and UI

- Add a sidebar Views dock for relocating Multimeter panels
- Add extract buttons on response header and cookie values
- Center method URL text including token previews; remove nested border from the method URL field
- Theme response duration, field icon buttons, YAML error panels, and token hover tips
- Improve YAML error overlay hover and step validation noise
- Style checkboxes like VS Code settings; restore dropdown chevrons; disable text selection on side panel chrome

### Docs

- Document status bar actions, Pause, and mock panel run options
- Document `setenv` as its own test step page
- Document 1.43–1.44 UI and env changes; refresh roadmap
- Add a file-backed env live-variables example

## [1.44.5]

Stable release of the 1.44.x pre-release line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.44.5` on `@latest`.

- API tester: request/response split with Settings, Doc, and inline edit; split layout toggle; global token mirror mode; reworked header and body controls
- Tokens: a bare token is a token only when it is the whole value; `{{ }}` accepted like `<< >>`; type-aware quoting in XML, urlencoded, and JSON bodies
- HTTP: keep-alive retry after resets; safer JSON encoding of number, boolean, and object inputs
- Fix the first sample or template pick on a new temp file not being saved
- Add a border around the New MMT file button

## [1.44.4-pre]

Pre-release. VS Code extension `1.44.4`; Testlight CLI and MCP `1.44.4-pre` on `@pre`.

### API tester

- Add a request/response split layout toggle
- Add global token mirror mode for request fields
- Improve header controls and dividers, and move body formatting actions into the body view
- Remove HTML from the available request body formats

### Examples

- Remove unintended title and description metadata from the Vault HTTP `setenv` example

## [1.44.3-pre]

Pre-release. VS Code extension `1.44.3`; Testlight CLI and MCP `1.44.3-pre` on `@pre`.

### API tester

- Rework the response header controls
- Improve switching between body formats

### YAML editor

- Show XML and urlencoded values without quotes in the editor
- Highlight `{{ }}` curly tokens

## [1.44.2-pre]

Pre-release. VS Code extension `1.44.2`; Testlight CLI and MCP `1.44.2-pre` on `@pre`.

### Tokens

- Keep quotes around numeric and boolean inputs in XML attributes and other text formats; only JSON drops them
- Show attribute values and numeric-looking strings such as `1.0` as plain text in XML and urlencoded bodies, and keep them strings
- Extend the token resolution example with attributes, decimals, and numeric strings

## [1.44.1-pre]

Pre-release. VS Code extension `1.44.1`; Testlight CLI and MCP `1.44.1-pre` on `@pre`.

### API tester

- Reshape the tester into a request/response split with Settings, Doc, and inline edit
- Move auth into its own tab; rename Tests to Examples; show Outputs before Send
- Split Send; run the open request, test, or suite with Cmd or Ctrl+Enter
- Keep the caret stable while YAML echoes, and tab through key and value fields

### Tokens and expects

- Treat a bare token as a token only when it is the whole value; quoted tokens stay literal text
- Accept `{{ }}` the same way as `<< >>`
- Keep authored expects when a file is opened
- Resolve example expects from live `e:`, `i:`, `c:`, and `r:` tokens
- Give each `r:` occurrence its own value
- Round-trip headers, multipart, GraphQL, gRPC, and text bodies without rewriting their spelling

### Run controls

- Open Run in Core and Run in Curl from More instead of a right-click
- Keep Run and Stop as one button, with Stop centered while a run is in progress

### Environment

- Keep number, boolean, object, and list values in JSON requests and the environment panel

## [1.44.0-pre]

Pre-release. VS Code extension `1.44.0`; Testlight CLI and MCP `1.44.0-pre` on `@pre`.

### HTTP

- Encode number, boolean, and object JSON inputs with `JSON.stringify` so a string override stays valid JSON
- Drop a keep-alive socket after an HTTP error and retry once on reset, so the next sequential call is not written onto a closed connection (Windows timeouts after a type mismatch)

### Docs and website

- Document parallel runs and call cache; move Testlight (Multimeter CLI) and MCP out of Features
- Mention the VS Code visual editor and parallel runs / call cache on compare pages
- Remove Open as Text from the editor title bar; document Open With
- Document Open VSX and MCP Registry publish for stable releases; list Open VSX on Downloads

## [1.43.3]

Stable release of the 1.43.x pre-release line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.43.3` on `@latest`.

- API tester: auto body format, pretty/raw/preview, multipart, image preview
- Suite tag filter (`filter.only` / `filter.skip`, CLI `--tag` / `--skip-tag`)
- Faster suite open and run; spill large reports; skipped items excluded from pass rate
- Dynamic `r:` / `c:` values; Azure Pipelines `Testlight@1`; `mmt-mcp` on Downloads

## [1.43.2-pre]

Pre-release.

### Suites and reports

- Spill large suite reports to IndexedDB when over the memory threshold
- Keep suite tree expansions stable during report spill runs
- Decouple suite report state from panel re-renders; lazy-render step details on expand
- Start suite and test runs without blocking on hierarchy or YAML serialize
- Improve suite open performance with lazy hierarchy loading
- Exclude skipped items from the suite overview pass rate
- Show skipped count under **Filter** as **Total: N skipped**; overview **Total** stays executed steps with a test-file subtitle
- Show YAML format warnings in the suite run bar; canonical `filter:` order is after `tags:`
- Show direct child range labels on suite group rows
- Make report step titles non-selectable

### Examples and docs

- Add nested suite memory stress example for report spill testing
- Update suite docs for overview totals, tag filter layout, and YAML key order

## [1.43.1-pre]

Pre-release.

### API tester

- Add **auto** as the default request/response body format; scalar format pins apply to the request only
- Add Postman-style body format bar with pretty/raw/preview modes
- Preserve binary response bytes and show image preview in the response panel
- Fix HTML pretty-print for real-world pages
- Fix URL bar paste/selection with a native input; disable GET request bodies in the tester
- Add unified method URL bar and shared VS Code control radius

### HTTP and multipart

- Add multipart parts editor and send multipart from the tester
- Allow list bodies in the tester

### Suites and performance

- Cache suite file reads and imported API JS; reuse keep-alive for converted runs
- Build suite report tree items once per hierarchy change
- Resolve `+/` suite item paths and show missing-file markers in the tree
- Flatten suite tree indent to a single 16px step; rename section header to **Items**

### Test flow editor

- Use one chevron for nested folders (`if`, `for`, `stage`, …); settings icon expands inline editors; kebab keeps duplicate/remove
- Fix multistage toggle flattening all stage steps; keep block YAML for step lists
- Fix drag/drop line alignment when boxes are expanded
- Pin run buttons and section headers (Overview, Report, Items) while lists scroll; reserve scrollbar gutter to avoid width jump

### UI and website

- Extract shared CSS into feature modules; shared report, tree, and menu components
- Fix mobile hamburger nav and gallery starter samples
- Update download page

## [1.43.0-pre]

Pre-release.

### Dynamic values

- Expand `r:` and `c:` generators: UTC date/time, signed offsets (`c:date(+7d)`), future/past aliases, and relative/absolute temporal ranges
- Refresh random and current tokens on every execution and each API tester Send
- Resolve `r:` and `c:` tokens in `print`, titles, and checks
- Split dynamic values docs into overview, syntax, random, and current

### HTTP and tests

- Add `format: multipart` for form-data file uploads
- Add `=5s~` / `!Ns~` time comparison (ISO, epoch, or clock times). Bare `=~` / `!~` stay as-string (`=S` / `!S`); the YAML editor strikes them through
- Fix omit and quote parsing in `expect` values

### Suites and mocks

- Add suite tag filter (`filter.only` / `filter.skip`; CLI `--tag` / `--skip-tag`)
- Run untagged children when a nested suite is selected by `only` tags
- Add `examples/intermediate/29_suite_tag_filter` for only/skip tags, nested suite subtree, and CLI `--tag`
- Start nested suite `servers:` when that nested suite runs
- Validate invalid suite `then` separators in the YAML editor

### Convertors

- Expose OpenAPI path parameters as URL `inputs` (`<<i:name>>`)
- Resolve Swagger 2 `host` / `basePath` / `schemes` into absolute OpenAPI server URLs
- Improve Postman conversion: structured JSON bodies, richer `{{$random*}}` mapping, and `pm.variables.replaceIn` pre-request scripts → `setenv`
- Show clickable import errors in the Code tab (keep generated JS and name the file that failed to parse)

### CI, MCP, and install

- Add Azure Pipelines task `Testlight@1` (Marketplace listing: Testlight - Multimeter CLI)
- Move the GitHub Action into `mmtaction/` and publish it on stable tags only
- Fix VS Code MCP server registration
- Add `mmt-mcp` to Downloads for Cursor, Copilot, and Claude

### Website

- Align the homepage with Git-native Show HN positioning and refresh marketing layout
- Feature the Git-native demo on the Demos page

## [1.42.4]

Stable release of the 1.42.x pre-release line. VS Code extension, Testlight CLI (`mmt-testlight`), and MCP (`mmt-mcp`) are all `1.42.4` on `@latest`.

- Share one Testlight CLI across npm, GitHub binaries, and MCP
- Keep Edit visible in the header when YAML has errors
- Website: docs gallery highlighting, Chrome-safe layout and scroll-in animations, September roadmap

## [1.42.3-pre]

Pre-release.

- Faster Windows Testlight binaries (Node 22 SEA package, single esbuild bundle)
- Apply the Multimeter icon to `testlight.exe` instead of the Node.js icon
- `testlight update` works on GitHub Release / portal standalone binaries

## [1.42.2-pre]

Pre-release.

- Publish `mmt-mcp` on npm (`@pre`) with MCP Registry `server.json` (`io.github.mshobeyri/multimeter`)
- Website GEO/SEO: prerendered docs, unique meta, `llms.txt`, schema, real 404s
- Position as an AI-powered REST Client (in-flow judges; Promptfoo alternative)

## [1.42.1-pre]

Pre-release.

- Marketplace version stays `major.minor.patch`; `-pre` is only the git/npm/Docker tag. `v1.42.1-pre` publishes Marketplace **1.42.1** with `--pre-release`.

## [1.42.0-pre]

Pre-release.

- Two release channels: `vX.Y.Z` is stable; `vX.Y.Z-pre` is pre-release (npm `@pre`, Docker `:pre`, Marketplace `X.Y.Z` pre-release)

## [1.41.0]

Skipped.

## [1.40.0]

Pre-release.

- One version for the VS Code extension, Testlight CLI, and GitHub Action (`1.40.0`)
- `X.Y.0` tags are pre-release automatically (npm `@beta`, Marketplace pre-release, Action prerelease)
- Push tag `vX.Y.Z` to publish Testlight, the GitHub Action, and the VS Code extension
- Publish `mshobeyri/testlight-action@v1.40.0` and install matching `mmt-testlight@1.40.0`
- Gemini judge example, unmatched `judge:` alias warnings, and `auth.type: api-key` file-type fix

## [1.39.0]

Pre-release.

### Environment panel

- Show variable source icons (runtime / env-file / manual) and replace legacy `isManual` with `source`
- Add scoped clear menu (runtime, manual, or all) beside **+**
- Derive preset selection from current variable values instead of sticky local selection

### Run UX and suites

- Show **Starting…** preparing state on test/suite Run before heavy work
- Cache suite hierarchy by mtime/open-doc stamp to speed nested suite refresh
- Add report filters **Running** and **Running | Failed** (pending is not treated as running)

### AI / MCP / testlight (low-token authoring)

- Scaffold-first generation: MCP `scaffold_test`, `testlight scaffold test --from`, short always-on authoring rule
- Compact `api_card`, min documentation packs (`read_documentation` defaults to min), offline `testlight docs` / `validate`
- `suggest_assertions` / `testlight suggest asserts` for patch-only expect/assert upgrades
- Golden smoke few-shot pair (`examples/ai/golden_smoke`) and require validate→format; modify = patch only
- Deterministic AI scaffold eval corpus (`npm run test:ai-eval`)

### CLI

- `testlight update` for standalone/portal binaries (GitHub Releases or `TESTLIGHT_RELEASE_BASE_URL` mirror); npm/Homebrew get upgrade advice
- Ship **testlight 0.4.5** (CLI version independent of the extension)

## [1.38.1]

Stable release of the 1.38.0 pre-release (no additional changes).

### Tests and dynamic values

- Add `o:` / `<<o:…>>` tokens for reading and writing test `outputs` (set keys like `o:session_token`)
- Hoist call/http step `id`s as high-scope `let`s so `${id.field}` works across steps, stages (with `after`), and nested `if` / `for` / `repeat`

### Behavior change — comparison typing

- `if`, `check`, `assert`, and `expect` comparison sides are typed like YAML values:
  - unquoted `200` / `true` / `null` → number / boolean / null
  - quoted `"200"` / `"omit"` / `"null"` → strings
  - `${…}` remains a live JS reference
- **Migration:** if you compare a string field to a number-looking value, quote it (`== "200"`). Unquoted `== 200` now means the number `200` (this can fail where both sides used to be stringified).

### Fixes

- Quote unsafe expect operators (`!=`, `>60%`, …) before the CLI summarizes YAML so files with `expect: token: != null` run under testlight
- Keep YAML-quoted `"omit"` / `"null"` as string expects (do not re-coerce them to the omit keyword / null)
- Preserve quoted string asserts from HTTP/Bruno convert (e.g. `=== "1"` → `== "1"`)

### Examples

- Update chained calls to use `o:` outputs; remove the broken Bruno delete sample; replace Postman `pm.*` js with a working Multimeter `js` check
- Add `examples/intermediate/26_yaml_expect_typing` and unit regressions for the scenarios above

## [1.38.0]

- Pre-release of the changes listed in 1.38.1

## [1.37.0]

- Infer HTTP method when omitted: `post` if a body is present, otherwise `get`; explicit `method` still wins
- Make API `method` optional in schema and show an auto default in API Edit (like protocol)
- Map OpenAPI server URL placeholders (`{host}`, `{base_url}`, …) to `<<e:…>>` tokens for Open as MMT and Convert to MMT
- Export `multimeter.mmt` from Convert to MMT when OpenAPI server variables are present (defaults and enums)
- Recover unquoted YAML `url: {base_url}` server entries as env tokens
- Clean up the API Body tab: remove Request/Response Body labels and equalize Send-button spacing
- Document the spec editor picker and Run directly for third-party imports

## [1.36.1]

- Resolve same-file OpenAPI `$ref` pointers for shared parameters, request bodies, and schemas during Convert to MMT

## [1.36.0]

- Open Bruno collections only via `bruno.json` (single `.bru` files stay request-only)
- Fix API Send for Bruno and HTTP source files
- Fix first-run UI reset when pinning preview tabs after Run
- Add view-only All / Passed / Failed filter for test and suite reports
- Raise the webview minimum width from 300px to 400px
- Point the professional OpenAPI convert example at test.mmt.dev and add convert samples for all test.mmt.dev endpoints
- Add a professional Vault HTTP + `setenv` example
- Add pinned OpenAPI fixture specs (JSON and YAML) and conversion unit tests

## [1.35.2]

- Stable release of Multimeter 1.35.1 for marketplace packaging

## [1.35.1]

- Keep `#` comments in YAML when you save from the UI (API, test, env, suite, mock, doc, load test)
- Support PKCS#12 / PFX client certificates (`pfx` or `cert`+`key`) with samples and a Certificates dropdown UI
- Pin **YAML ERROR** to the far right of the header and hide Flow chart, Edit, and Export while YAML is invalid
- Improve YAML autocomplete (shared ranges, call-step parent walks)
- Keep HTML response bodies from breaking the History panel

## [1.35.0]

- Treat the tester/runner UI as temporary: **UNSAVED CHANGES** replaces Edit until **Save to YAML** or **Discard**
- Simplify the YAML-vs-UI conflict dialog to **Unsaved changes in UI** with **Discard UI changes**
- Show YAML parse/schema errors on the right pane as **YAML ERROR** (jump to line, **Restore YAML** when the file is stale)
- Show API network errors immediately in the Response panel and keep them in History
- Save Temp Files drafts only when you choose Save, and show a dirty dot while YAML is unsaved
- Clear tester working-copy state after Save to YAML
- Update the empty-file gallery (fields, sample divider, type-icon rows that never wrap to a single leftover)
- Point Getting Started intro at the new demo video

## [1.34.2]

- Add a Temp Files sidebar panel for unsaved `.mmt` drafts (pin, archive, save as file); drafts persist across restarts and workspaces
- Move panel docs under a Panels topic (Temp Files, Get Started, Connections, History)
- Mark Get Started, Temp Files, Apache 2.0, remote editors, and cross-platform curl as shipped on the website roadmap

## [1.34.1]

- Relicense as Apache 2.0
- Marketplace listing: REST Client & API Testing; Git-native alternative to Postman, Bruno, and Thunder Client
- Point the listing screenshot at Get Started and a first POST
- Document the GitHub Action and `mmt-testlight` install in the Marketplace readme

## [testlight 0.4.4]

- Support multiple CLI presets (`-P` / `--preset`, repeatable or comma-separated) and add short flags (`-F`, `-x`, `-r`, `-R`, `-L`)
- Fix `setenv` so one object update applies all keys atomically
- Fix Windows pkg binary builds under PowerShell and make Windows icon apply optional in release CI

## [1.34.0]

- Add a Get Started sidebar that walks through a first POST, with a coach arrow on Send, YAML, and the gallery
- Finish onboarding with docs links, **Try again**, community links on every screen, and Storyset credit on Welcome
- Document the YAML/UI split editor and API tester temporary changes (Update YAML / Reset to YAML)
- Fix multi-key `setenv` so one object update applies all keys atomically

## [1.33.2]

- Support multiple CLI presets (`-P` / `--preset`, repeatable or comma-separated) and add short flags (`-F`, `-x`, `-r`, `-R`, `-L`) across CLI, binary, and assistant
- Generate cross-platform curl commands for Bash, PowerShell, and CMD; copy all variants to clipboard when using **Run in Curl**

## [1.33.1]

- Fix suite report clicks: expand/collapse and details no longer blocked by capture-phase handlers
- Click suite tree labels to expand; Ctrl/Cmd+click opens the file
- Reload suite hierarchy before Run and remap targets when node ids change
- Drop `respond` format alias from schema and autocomplete (keep `response`)
- Add regex output sample that captures text before a bracket

## [testlight 0.4.3]

- Improve CLI help: aligned commands/options, run options and examples on the main help screen
- Harden Windows/relative path resolution for `run` and `--env-file` (`../`, `../../`, mixed `/` and `\`)
- Prefer resolving `--env-file` from cwd, then fall back to the `.mmt` file directory
- Add unit tests for nested relative file + env layouts

## [1.33.0]

- Open `.mmt` files in Docker / remote workspaces with the MMT editor (`vscode-remote` / `vscode-vfs`); add **Open as Text** and **Open as MMT** commands
- Style dynamic `i:` / `e:` / `r:` / `c:` tokens with the theme YAML anchor color so they stay readable when selected
- Fix report body text selection and copy (selection no longer wiped by re-renders)
- Replace the marketplace demo GIF with a clickable intro screenshot that opens the YouTube walkthrough
- Tighten Getting Started and Testlight docs navigation
- Build pkg binaries into `bin/<platform>/` only; fix Docker CLI deps and use versionless GitHub release archive names for Testlight downloads

## [testlight 0.4.2]

- Share test call cache across an entire top-level run (suite siblings and nested suites) until TTL expires or the run finishes
- Use versionless GitHub release archive names (`testlight-<platform>.tar.gz|zip`) so `/releases/latest/download/` URLs stay stable
- Improve CLI version handling for packaged binaries

## [1.32.2]

- Stable release of the 1.32.1 suite-wide test call cache fixes

## [1.32.1]

- Share test call cache across an entire top-level run: suite siblings and nested suites reuse the same title + inputs until TTL expires or the run finishes
- Seed the in-run cache when a cached test runs as a suite item so later callers in the hierarchy can hit it

## [1.32.0]

- Add optional test call cache: declare `cache` on a test (duration, epoch, or date/time) so imported calls with the same title + inputs reuse outputs within one root run
- Show dedicated database pass/fail icons when a step is served from cache; add Cache field on the test Edit overview and docs/example
- Stringify objects and arrays for `=C` / `=@` / `=^` / `=$` / `=*` (and related) checks so JSON bodies work as text (e.g. `body =C POST`)
- Support interdependent input defaults across tests and APIs (`i:` / `${inputs…}` among defaults)

## [1.31.3]

- Fix `omit` input removal across request formats (JSON, XML, urlencoded, headers, cookies, query) and test `call` inputs
- Improve omit handling so unquoted `omit` drops fields instead of sending a literal value; quoted `"omit"` stays a string
- Add report integration tests for omit behavior and report levels

## [1.31.2]

- Keep the editor undo history when the UI rewrites YAML, so Ctrl+Z still works after Add example or any UI-driven update
- Fix the API tester auto-format toggle showing off on newly opened files
- Suggest every compare operator (including `=~` / `!~`) in check/assert autocomplete

## [1.31.1]

- Redefine `=~` / `!~` as type-unsafe (as-string) equality for XML/text values vs YAML bools/numbers; regex stays on `=*` / `!*`
- Fix XML output extraction: ignore the XML declaration and comments (no more `body..root`), keep repeated elements as arrays with working indices, and read attributes as plain keys
- Format `md-detailed` report body blocks from Content-Type (json/xml/urlencoded/text) instead of always `json`
- Fix Windows Monaco cursor jumps and undo emptying the editor
- Use the refresh icon for Reset to YAML

## [1.31.0]

- Unify panel UI chrome: shared `TabBar`, `PrimaryButton`, `RunStopToggle`, `PanelRunHeader`, `PanelEditHeader`, and suite `TreeRunButton`
- Harmonize method/semantic accent colors, theme checkboxes, and related button chrome across webviews
- Add string/length compare operators (`=i`/`!i`, `=X`/`!X`, `=iX`/`!iX`, `<#`/`<=#`/`>#`/`>=#`) and fix expect quoting (`"…"` / `'…'`) including bare `omit`
- Support `&&` and `||` in `if` conditions (second clause in the Flow UI)
- Add detailed Markdown report export (`md-detailed`) with Request/Response step details (UI Export + CLI `--report md-detailed`)
- Add YAML-encoded toggle for API edit bodies and pack structured bodies for YAML ↔ UI diffs
- Update flow and no-type step icons (including setenv, HTTP/call, and run→server labels)
- Support JS helper imports without a module binding; open a temporary API file from Ctrl/Cmd+click on HTTP test steps
- Align nested Doc view tabs with the header border; polish env remove icons and mock HTTPS cert file pickers
- Fix Windows CRLF glyph drift and cursor jumps; polish no-type picker labels and keep reports out of the type select list
- Update website roadmap through August 2026

## [1.30.4]

- Stable release of the 1.30.2/1.30.3 fixes (urlencoded token accessors, Windows CRLF body apply, example run glyph alignment, and theme polish)

## [1.30.3]

- Pre-release republish of the 1.30.2 fixes (urlencoded token accessors, Windows CRLF body apply, example run glyph alignment, theme polish)

## [1.30.2]

- Fix urlencoded bodies so `i:` slice accessors and `e:` / `r:` / `c:` tokens survive percent-encoding (including through multilevel imports)
- Fix Windows CRLF leaking into YAML when applying XML/text bodies from the right panel
- Align example run glyphs with the `name:` field (including description-before-name and CRLF layouts)
- Improve theme colors; harmonize accent chrome with theme button tokens
- Style method badges like VS Code buttons

## [1.30.1]

- Fix Windows CRLF breaking YAML `expect` operators (`!=`, etc.) and markdown heading navigation
- Fix urlencoded request bodies so `i:` / `${input}` tokens substitute in tests; keep `&` visible when pretty-printing history
- Fix history panel theme sync so JSON/body highlight colors update with the VS Code theme
- Align body highlight punctuation with theme delimiters (stop using regexp-red `=` / `&`)
- Theme the method selector and body boxes; indent report header/body content without shifting their titles
- Soften `<<i:…>>` token highlight and disable Monaco active-line chrome that showed as intermittent red bars

## [1.30.0]

- Add `urlencoded` and `binary` request body formats (including file picker for binary)
- Support split request/response body formats when they differ
- Highlight urlencoded and XML body values in Monaco
- Support `else` branches for `if` steps in tests
- Preserve `#` comments when formatting `.mmt` YAML (Format Document)
- Colorize history and report/test step bodies by type, with Format/Raw and copy
- Sync Monaco and history syntax colors with the active VS Code color theme
- Fix webview crash while typing incomplete URL schemes (e.g. `url: http:`)
- Isolate UI panel crashes so the YAML editor stays alive
- Stabilize Run/Stop button labels in test, suite, and mock UI

## [1.29.1]

- Stable release of the 1.29.0 features (no-type welcome icons, mock `e:` tokens, fuzzy `>%`/`<%` operators, suite pending/running icons, delay abort, YAML diff for temp UI changes)
- Fix oversized Git icon asset in the marketplace readme

## [1.29.0]

- Redesign the no-type welcome panel: colored type icon row (matching panel title icons), outline badges, and cleaner sample gallery
- Improve response body auto-format handling in the API tester and history panel
- Show a Monaco YAML diff for temporary UI changes (save/reset warning)
- Rename fuzzy percent check operators from `=%` / `!%` to `>%` / `<%` (and `>N%` / `<N%`)
- Support `e:` env tokens in mock servers (responses, match rules, paths, headers, and listen port)
- Fix crash on incomplete `e:` tokens and allow resolving `protocol` from env vars
- Restore suite pending icons for full and partial runs; use tiffany for the running state
- Interrupt long delay steps every 2s so Stop can abort without waiting out the full delay
- Fix Extension marketplace readme issues

## [1.28.4]

- Stable release of the 1.28.3 fixes (API/test temporary UI data for Send/Run, test input conflict dialog and env refresh)

## [1.28.3]

- Fix API Send / Run in Core ignoring temporary tester edits; right-panel runs always prefer UI data (glyphs still use the file)
- Align test panel temporary inputs with API behavior: keep edits across env refresh, gate YAML updates behind the conflict dialog, and show save/reset for dirty inputs

## [1.28.2]

- Fix YAML `!` / `>` expect and check operators (`!=`, `!*`, `operator: !=`, etc.) so they parse and round-trip correctly from code and edit form
- Preserve multi-check expect lists and plain vs explicit `==` values through form editing
- Emit unquoted bang-operators from form serialization (e.g. `!= 201`, `operator: !=`)
- Fix suite partial-run status handling and simplify own-id icons
- Bring back the add example button in the API UI
- Fix overview panel issues
- Stop opening an empty file when clicking the activity bar icon

## [1.28.1]

- Improve history panel icons: red reply for failed responses, mock-server `vm-compact` backdrop matching send/recv colors, and purple WS badge
- Move HTTP API send/response handling into core for shared run results and duration
- Distinguish suite invalid/runtime issues (warning icon) from failed checks; assert failures abort without error popups
- Fix failing tests and clear mmtview lint warnings
- Update agent workflow docs

## [1.28.0]

- Improve API `setenv`: values use the same extraction expressions as `outputs` (paths/regex); referencing an outputs key name remains supported but is deprecated with click-to-fix
- Fix Environment panel variable order (env-file order, then manual adds) and hide empty Presets / Variables titles
- Report missing suite files as `invalid` (warning icon) instead of leaving them pending
- Distinguish run outcomes in logs: check failures (`failed`) vs runtime exceptions (`has error`)
- Fix API `envVariables is not defined` when resolving `e:` tokens during API runs
- Improve suite run lifecycle, duplicate nested-suite handling, and webview report routing
- Log API example expects after Outputs and improve example check UX
- Improve API save/discard and YAML update behavior for request edits
- Fix protocol and method selectors in the API tester
- Show HTTP methods instead of logos in the history panel
- Improve CLI version handling for Testlight

## [1.27.4]

- Add community CTAs on the no-type welcome screen (star the repo, star the extension, send feedback)
- Add per-sample docs and demo links in the sample gallery
- Open an empty untitled `.mmt` (gallery view) from New Multimeter File / activity bar instead of a default API template
- Fix ESLint build warnings in the webview

## [1.27.3]

- Fix webview flash on initial load
- Keep Run, Export, Reload, and related action buttons fixed below panel headers across test, suite, load test, mock, environment, document, and report views
- Move report Export out of the title row into the shared action bar
- Align suite tree item rows and expand chevrons consistently
- Add a Show Preview icon and align document preview/export buttons

## [1.27.2]

- Fix YAML editor tokenizer issues in the `.mmt` editor
- Add sample gallery to the welcome panel for files without a `type`
- Improve history panel UI
- Restore `EXTENSION.md` as the marketplace readme and update the demo GIF
- Update extension display name to "Multimeter – API Testing platform"
- Fix deprecated VS Code chat instruction and prompt metadata
- Deprecate `.mmt` generation in `@multimeter` / `@mmt` chat participants; use Copilot agent mode or Cursor Agent with the Multimeter MCP server instead
- Add fallback model selection for assistant chat requests

## [1.27.1]

- Fix Ctrl+Click navigation for `call:` aliases on Windows (CRLF line endings broke import alias resolution in the editor)

## [1.27.0]

- Add bundled MCP server for GitHub Copilot and AI agents (`read_documentation`, `discover_api`, `validate`, `format`, `run`)
- Add `omit` keyword for removing request fields and expressing missing output values (distinct from `null` and quoted `"omit"`)
- Add suite `items` field as the canonical runner list (`tests` remains supported as a deprecated alias)
- Add click-to-fix compatibility warnings for deprecated suite `tests:` key
- Add combined duration parsing for `repeat` and `delay` (e.g. `1h5m`, `5m3s`)
- Add canonical `.mmt` formatting for env and suite files
- Format multiline `description` fields as `|-` literal blocks
- Improve Bruno, HTTP, Postman, OpenAPI, and import conversion reliability
- Add autocomplete for `+/` path navigation in imports
- Add API test scaffolding helpers for MCP `discover_api` workflows
- Update AI/agent workflow documentation and Copilot prompt instructions
- Fix root test function name collisions when a title matches an imported file basename
- Fix input accessor interpolation (`i:` slices) in imported API call bodies
- Fix check/assert access to default call outputs (`body`, `status`, etc.) without explicit output maps
- Fix omit handling in check/assert comparisons and report output display
- Fix crashes when typing partial `call:`/`http:` URLs in test steps
- Fix crashes on malformed test-step YAML during flowchart rendering
- Fix Ctrl+Click (Cmd+Click on macOS) navigation for call aliases in the editor
- Strip invalid characters from generated JS function names during conversion
- Improve JSer error handling and reporting
- Remove red highlight box from autocomplete suggestions

## [1.26.0]

- Add extension README/metadata support via `EXTENSION.md`
- Fix API response handling so response body is returned even when a request errors
- Fix status bar API test creation when `api-test.mmt` already exists by auto-incrementing duplicate filenames


## [1.25.1]
 - Fix bug
 - Add mmt fast mode in status bar 


## [1.25.0]

- Prepare pre-release packaging and metadata updates
- See commit history for full details


## [1.24.5]

- Add data imports from `.json`, `.yaml`, `.yml`, and `.csv` across all file types
- Resolve `${alias.path}` references in API runs, environment files, suites, and the UI
- Add autocomplete for data import paths and imported field references
- Move import editing into Overview tabs for suite and environment editors
- Refactor certificate handling

## [1.24.4]

- Fix mTLS certificate resolution for nested env files and VS Code runs
- Add a public external mTLS example and improve network handling
- Remove unused code

## [1.24.3]

- Add Cursor editor support files
- Add additional fix for the latest release

## [1.24.2]

- Show output only for glyph-triggered runs
- Add configuration and HTTP version support
- Add manual timeout support
- Improve curl command handling
- Fix reported error line handling
- Fix mTLS handling
- Fix star token handling

## [1.24.1]

- Refactor certificate flows and related handling
- Update documentation content
- Update website CSS animation behavior
- Remove UI testing content from the website

## [1.24.0]

- Add option-selection support in UI interactions and response/message body parsing updates
- Rename the default workspace environment file to `multimeter.mmt`
- Fix Windows path handling and packaging reliability issues
- Improve website slider active-state behavior
- Refresh project licensing metadata and clean up incorrectly committed assets

## [1.23.0]

- Export API outputs by default, including `body`, `headers`, `cookies`, `status`, and `duration`
- Improve certificate handling and examples, and refresh self-signed certificate documentation
- Refine mock server UX with a dedicated status bar entry and UI improvements
- Show reported count values for `=#` and `!#` comparisons alongside fuzzy similarity details
- Fix split panel sync and transient page jump issues, and refresh README and website content

## [1.22.1]

- Fix certificate matching and loading for mTLS, including wildcard and `host:port` host patterns plus file-run certificate toggle handling
- Fix array handling and preserve `null` placeholders for missing values
- Refresh README, contribution, and license/project metadata

## [1.22.0]

- Redefine the convertor as a VS Code native flow and add WSDL support
- Update the OpenAPI sample and refresh README content

## [1.21.1]

- Add support for `.bruno` files across parsing and editor flows
- Remove the red outline from auto-complete suggestions
- Update extension keywords for Bruno and `.http` discovery

## [1.21.0]

- Add Bruno file support, examples, and import flows
- Add `.http` file support, inline HTTP calls, and curl paste conversion
- Add fuzzy comparison support and report-all handling improvements
- Improve flowchart, demo/tutorial, and website navigation behavior
- Update docs, roadmap, and sample content for the new request-file workflows

## [1.20.0]

- Add flowchart views for tests and suites
- Render imported tests as nested test boxes inside flowcharts
- Improve flowchart layout, edge routing, refresh behavior, and click navigation
- Align flowchart step icons and names with the test editor
- Update flowchart design notes and website content

## [1.19.1]

- Fix documentation generation for current-folder sources
- Update Testlight release metadata and website download copy

## [1.19.0]

- Add `loadtest` file support with reporting and validation
- Add test UI plus suite and load test overview improvements
- Improve test execution by compiling tests once and updating worker execution
- Refine report, suite, and load test UI and report schema handling
- Fix load testing logs, report issues, full screen button behavior, and server-related issues
- Update docs and website

## [1.18.0]

- Add temporary API change warning with preview, save, and discard actions in the API tester UI
- Canonicalize API, suite, and mock YAML output to avoid unwanted empty `title` fields and preserve mock WebSocket messages
- Improve website community links and replace the demos page with a YouTube playlist-driven experience

## [1.17.1]

- Fix `contain` and `is in` operator issues
- Fix empty import issue
- Update website

## [1.17.0]

- Make API `format` field optional with default of `json`
- Add `xmle` format support (expanded XML with explicit closing tags)
- Fix auto complete and UI modify behavior of operators
- Fix `e:` token handling issue

## [1.16.2]

- Fix environment variable extraction issue
- Update website

## [1.16.1]

- Improve assistant behavior and prompt handling
- Add GraphQL and gRPC protocol support with dedicated UI tabs and sample assets
- Add auth support to API definitions
- Improve variable parsing and environment selection
- Fix multi-item run handling and file discard issues

## [1.16.0]

- Add debug mode
- Add progress of mmt test in task bar
- Add open in new tab mode
- Show error for inputs that are not valid
- Show error for invalid data in tests
- Show invalid tests as invalid in suite run
- Fix the selected space in imports issues
- Fix regex validation issue
- Fix report UI
- Add expect items to be shown in one item
- Update docs for preventing YAML comments

## [1.15.2]

- Stable release of 1.15.1 fixes

## [1.15.1]

- Fix stage issues
- Fix WebSocket type handling
- Fix environment example and other example updates

## [1.15.0]

- Show compile errors instead of running code
- Potential fix for parallel run
- Add unit tests
- Remove import of APIs
- Update examples

## [1.14.6]

- Finalize the 1.14.6 release metadata and changelog

## [1.14.5]

- Fix XML rendering and report box issues
- Add and refine the real example project
- Fix root path handling issues
- Add Playwright basics example

## [1.14.4]

- Refresh the website for the open source launch, including BSL licensing and updated messaging
- Improve the website hero, reports, comparison, FAQ, and release/download presentation
- Fix packaging/build issues and follow-up CLI issues after the last release
- Update release metadata and supporting docs

## [1.14.3]

- Add npm package distribution
- Expand docs and examples, including suite and mock server samples
- Add an open action for exported report types
- Fix suite parallel execution, panel sizing, imported item titles, and environment variable handling during tests

## [1.13.0]

- Add `environment` field for suite files to configure presets, env files, and inline variables
- Add `export` field for suite files to auto-generate reports (JUnit XML, HTML, Markdown, MMT) after suite completion
- Add overview section showing pass/fail/skip counts for tests and suites
- Add duration tracking in reports
- Add report format toggle (formatted/raw JSON)
- Add server type support in tests (`run` step can start mock servers)
- Improve suite UI with 4-tab edit panel (Tests, Servers, Environment, Exports)
- Improve report display and naming
- Fix suite hierarchy issues
- Fix mock server startup issues
- Various UI refinements

## [1.12.1]

- Fix custom editor not loading on Windows due to filenamePattern selector issue

## [1.12.0]

- Add inline check and assert fields on call steps
- Add structured report display for call check/assert results (status code, inputs, outputs, request, response)
- Add Format/Raw toggle button for JSON body fields in report details
- Add support of dot notation as default output extractor
- Parse object and array values in output extraction
- Handle empty values in check comparisons
- Fix duplicate call alias generating invalid code

## [1.11.0]

- Add test stop button
- Add warning for description fields missing block scalar indicator
- Add validation for inputs and environment variables in YAML
- Unify test and suite UI buttons
- Activate horizontal sliders for responsive UI
- Refine logs

## [1.10.0]

- Add support for markdown in descriptions
- Refine extract variable from output
- Add option to auto-collapse long description sections
- Make API outputs copyable
- Reorder sub items by format

## [1.9.4]

- Add copy button for API output values
- Reorder sub items by format in the editor

## [1.9.3]

- Add a button to temporarily modify HTTP method
- Website launch with interactive demos and comparisons

## [1.9.2]

- Add auto complete for call step inputs
- Add input and output documentation
- Fix doc edit mode issues
- Fix multistage execution issue
- Fix imported items input validation
- Refine check step and call UI

## [1.9.1]

- Add input and output support for tests
- Add try ability to API documentation
- Add CORS support for mock server
- Fix CSV import issues
- Fix environment variable handling
- Fix WebSocket related issues

## [1.8.1]

- Add and delete functionality for environment variables
- Add option to show a panel as default
- Move default location of environment panel to bottom

## [1.8.0]

- Enhance report functionality

## [1.7.4]

- Fix showing connect button issue
- Improve test report box layout

## [1.7.3]

- Add connection tracking panel
- Handle naming of setenv variables
- Update variable replacer to handle environment inputs
- Fix CSV file reading issue
- Fix close connection issue

## [1.7.2]

- Add ability to run external code in tests
- Add setenv step for tests
- Fix code view issue
- Fix environment variables issue

## [1.7.1]

- Add mock server history
- Improve mock server UI
- Add HTTPS certificate support
- Fix suite run issues

## [1.7.0]

- Redesigned API, test, suite, and environment panels
- Show WebSocket statuses and support arbitrary protocols
- Add `+/` feature for importing files from project root
- Make presets a table layout
- Move certificates to environment panel
- Support setting env file from configs

## [1.6.1]

- Fix issue with printing details
- Fix glyph send issue

## [1.6.0]

- Add `report_success` field to check and assert steps

## [1.5.3]

- Refactor suite internals
- Fix suite issues and stop icon

## [1.5.2]

- Add YAML font size as a setting parameter
- Fix issue with parallel run reports
- Fix issue with "add as output variable"

## [1.5.1]

- Use titles and icons for suite items
- Handle not showing groups that are single in the UI
- Rename expected/actual to left/right

## [1.5.0]

- Suite bundle runner: redesigned execution model with hierarchy and grouping
- Suite items run in parallel within groups
- Add cancel step and report section for suites
- Show test items as boxes in suite view
- Separate suite into two tabs
- Add input auto complete
- Rename check and assert elements
- Add check and assertion auto complete items

## [1.4.3]

- Fix Windows add-file issue
- Fix relative import of suite issue

## [1.4.2]

- Fix Windows path handling
- Fix glyph run issue
- Fix underscores as function postfix issue
- Separate log panel opening logic

## [1.4.1]

- Add suite to type options
- Remove imports prefix for imported items
- Fix assert and check message issues

## [1.4.0]

- Add "add item" to the suite panel
- Change check and assert format
- Add callback for reporting tests
- Handle Ctrl+Click navigation in a general way
- UI improvements for check and assert second mode
- Import tracker for better file resolution
- Break JSer into multiple modules
- Handle importing recursive files

## [1.3.0]

- Add suite type with autocomplete and live status
- Add OS file picker for suite items, imports, and doc elements
- Add file-missing warnings for doc and suite
- Load suite status live
- Refactor extension into separate modules (assistant, mmtAPI, panels)
- Add AI documentation

## [1.2.3]

- Fix build issue

## [1.2.2]

- Fix assistant issue
- Fix setting env file issue for CLI
- Fix CLI issues

## [1.2.1]

- Enable body for GET requests
- Fix send button busy position
- Improve UI of API tester
- Fix certificates UI
- Fix auto update issues with docs

## [1.2.0]

- Test certificates and handle self-signed certificates
- Improve UI
- Fix connect button issue
- Fix format issues with file elements

## [1.1.0]

- Add and remove parameters from UI
- Add input validator for YAML editor
- Handle passing example name or id to runner
- Update autocomplete
- Drag and drop improvements
- Refactor environment variables UI
- Improve API tester UI

## [1.0.3]

- Add presets to environment variable tab
- Show errors at file level and warnings for missing imports
- Handle passing query params
- Refine log levels of API test

## [1.0.2]

- Fix environment variable issue of tests
- Fix XML format issue
- Fix markdown preview size issue
- Update runner to support manual inputs

## [1.0.1]

- Add format document feature
- Fix issues with updating inputs and examples
- Handle showing choose-type page for invalid YAML
- Rename `expected` in examples to `outputs`
- Handle running API with environment variables

## [1.0.0]

- Handle showing errors in tests properly
- Proper HTTP error messages
- Run examples from the UI
- Run API tests from glyph
- Add "add as output variable" feature
- Full screen mode for body view
- Enable find for `.mmt` files
- Stages UI for test flow
- Curl support
- AI assistant for running tests and APIs
- Handle conditions in tests
- Markdown format for docs
- Improve docs UI and HTML export

## [0.29]

- Separate resources from code for panels

## [0.28]

- Disable `type: var`

## [0.27]

- Distinguish different HTTP response ranges (not only 200 as success)
- Merge extract and outputs
- Make overview page support input/output
- Fix issues with number and boolean in output
- Fix issues with objects in tests

## [0.26.1]

- Fix formatting issues

## [0.26]

- Improve UI and toolbar (always visible toolbar)
- Use VEditor for input/outputs
- Add auto format button in status bar
- Consider outputs for examples
- Add status code and response time in output
- AI agent basics (Multimeter assistant)
- Add AI test generation sample profile
- Add description field for tests

## [0.25]

- Postman converter: handle examples, random variables, environment variables
- Add random generator functions
- Add current variables support
- Make headers blockable
- Move converter logic to core

## [0.24]

- Support WebSocket in tests
- Add try button for mock server
- Mock server improvements
- Add demos and README updates

## [0.23]

- Refactor TestFlow UI
- Fix issues with packaging imported APIs

## [0.22]

- Add Markdown support in docs
- Testlight CLI version 0.3
- Fix issues with variables in URL

## [0.21]

- Add doc type with expandable API docs and HTML export
- Add search box for document
- CLI support exporting document
- Add test auto complete
- Improve doc view and UI
- Testlight CLI version 0.2

## [0.20]

- Add testlight documentation
- Add history panel, converter, and mock server documentation
- Rename CLI binary to `testlight`
- Add delay step for tests
- Add environment variable replacer with `<e:VAR>` syntax
- CLI: add `-i`/`-e` pair parsing with type coercion
- Pass env variables from storage to code

## [0.19]

- Introduce test flow visual editor with drag and drop
- Add tree view for test items (call, check, assert, set, let, var, const, print, js)
- Introduce CLI app (`multimeter-cli` / `testlight`)
- Support CSV file data for tests
- Move core logic to `mmt-core` package
- Separate network layer and refactor
- Add cookies support
- Introduce stages and steps
- Add JSer (`.mmt` to JavaScript compiler)
- Ctrl+Click to open files
- Extensive unit tests for core modules

## [0.18]

- Implement reflect HTTP in mock server
- Fix duration display issue
- Refresh API page when environment variables change from panel

## [0.17]

- Update README with GIF demos

## [0.16.1]

- Fix refresh API issue
- Refactor network layer
- Make import, input, and output objects
- Add ability to modify env vars from panel

## [0.16]

- Add field extract and keep output for API signature
- Update auto complete

## [0.15]

- Add environment variable suggestions in auto complete

## [0.14]

- Light theme support
- OpenAPI converter
- UI theme improvements

## [0.13]

- Add auto format setting
- Fix env editor UI issue

## [0.12]

- Add show history command
- Update variable highlighter
- Save environment variables with their types

## [0.11]

- Update API schema and UI
- Add view mode persistence
- Postman converter updates
- Handle random variables
- Validate YAML schemas and environment files
- Add type suggestions and autocomplete for API

## [0.10]

- Add request timeout setting
- Add request cancel button
- Show request duration
- Refactor variable replacer

## [0.9]

- Define `mmt` language
- Add view mode buttons (text editor / visual editor)
- Handle certificates
- Add environment variable panel

## [0.8]

- Add certificate panel
- Add setenv type for setting environment variables from response
- Extract outputs from API responses
- Add filter view in API tester
- Improve history panel (compare mode, clear/reset env)
- Use codicons throughout the UI
- Fix XML regex extraction

## [0.7]

- Add mock server (HTTP and WebSocket)
- Support XML path extraction
- Support output variables
- Add Postman converter
- Variable highlighting with `<>` syntax
- Add history panel
- Add converter panel

## [0.5]

- Initial release
- YAML-based API editor
- HTTP and WebSocket request support
- Environment variables and presets
- Body view with syntax highlighting
- Split panel editor
- Examples support

# SDD: CLI, MCP, and editor fixes

Date: 2026-12-25

## Goal

Close the remaining gaps between `testlight`, MCP, and the VS Code editor, then clean up the shared run path. Each item below is one reviewable change and one commit. Work proceeds in the order listed. The next item starts after the previous commit is ready for review.

## Review rule

- One fix, one commit.
- Keep behavior that already works. Change only the item under review.
- After a code change, run the focused tests for that item and `npm run compile`.
- Do not change `CHANGELOG.md` in these commits.

## Status

- [ ] Not started
- [x] Done

## Items

### 1. Open `mmt-gallery:` samples outside `testlight run`

**Status:** [x]  
**Problem:** `testlight run mmt-gallery:simple_get_test.mmt` reads the built-in sample. `testlight validate` and MCP `run`, `validate`, `format`, `api_card`, and `scaffold_test` resolve that name as a disk path and return file not found.  
**Fix:** Treat a known `mmt-gallery:` name as a readable sample in those entry points. Keep the canonical sample path in results. For a gallery run, look up the nearest env file from the workspace root or the current directory.  
**Done when:** CLI validate and the MCP tools above accept `mmt-gallery:simple_get_test.mmt` and `mmt-gallery:simple_get_api.mmt`. An unknown sample name still returns file not found.

### 2. Write suite and load-test exports from MCP

**Status:** [x]
**Problem:** Core returns `suiteExports`. The CLI and the editor write those files. MCP `run` drops them, so a suite with `export:` succeeds and writes nothing.  
**Fix:** After an MCP suite or load-test run, write the same export files the CLI writes, resolved from the suite file.  
**Done when:** MCP `run` of the report-generation suite writes `reports/results.xml`, `reports/results.html`, and `reports/results.mmt`.

### 3. Put MCP check failures in `failures`

**Status:** [x]
**Problem:** MCP splits run errors with a pattern that requires both `×` and the word `failed` on the same line. Check lines such as `× Check "result.status_code == 999"` land in `errors`, and `failures` stays empty.  
**Fix:** Classify check, assert, and test-failure lines as `failures`. Keep setup and runtime errors in `errors`.  
**Done when:** A failing check appears in `failures`, and a missing-file or setup error stays in `errors`.

### 4. Accept the `offline` docs topic in MCP

**Status:** [x]
**Problem:** `testlight docs offline` returns `offline-agent.md`. MCP `read_documentation` rejects `topic: "offline"`, although the file is bundled and exposed as the `offline-agent` resource.  
**Fix:** Add `offline` to the MCP documentation topic list and to the handler that already knows that guide. Update the test that currently expects MCP to omit `offline`.  
**Done when:** `read_documentation({ topic: "offline", pack: "min" })` returns the same guide body as `testlight docs offline --pack min`.

### 5. Report the MCP package version

**Status:** [x]
**Problem:** `mmt-mcp` is `1.53.1`. The MCP server handshake still advertises `0.3.0`.  
**Fix:** Read the server version from `mmtmcp/package.json`, the same way the CLI version is injected at build time if the bundle cannot import that file directly.  
**Done when:** The MCP `initialize` result reports the package version.

### 6. Add CLI example and tag options to MCP `run`

**Status:** [x]
**Problem:** `testlight run` accepts `-x/--example`, `-t/--tag`, and `--skip-tag`. MCP `run` accepts file, env, preset, inputs, and quiet.  
**Fix:** Add `example`, `tag`, and `skipTag` to the MCP `run` schema and pass them through to `runner.runFile`.  
**Done when:** MCP can select an API example and filter suite items by tag the same way the CLI does.

### 7. Fail when an explicit env file is missing

**Status:** [x]
**Problem:** CLI `-F` and MCP `envFile` catch a missing or unreadable env file and continue with `{}`. A test that needs `e:base_url` then fails later with a check error.  
**Fix:** When the caller names an env file, stop with a clear error if that file cannot be read or is not an env document. Keep the quiet fallback only for the automatic nearest-file lookup if that lookup is already optional.  
**Done when:** A missing `-F` or `envFile` path fails immediately and names the path.

### 8. Let `--env-file` reach `testlight`

**Status:** [x]
**Problem:** On Node, `--env-file` is a Node flag. `node dist/cli.js run … --env-file …` never enters the CLI. `-F` works. Help and docs still advertise `--env-file`.  
**Fix:** Keep `-F` as the supported long option if Commander cannot receive `--env-file`, or document and parse a form Node leaves alone. Help, docs, and error text must name the option that actually works.  
**Done when:** The documented long option is `--environment-file`, it reaches the CLI, and `-F` still loads the file. `--env-file` stays a Node flag and is no longer advertised.

### 9. Validate suite, env, server, doc, and loadtest files

**Status:** [ ]  
**Problem:** `validateMmtContent` accepts `api` and `test`. Every other detected type returns `Validation for type "…" is not implemented yet`. MCP advertises those types and then fails them.  
**Fix:** Validate each shipped document type with the existing strict parsers. CLI `--type` should accept the same set.  
**Done when:** A valid suite and a valid env file validate, and a broken suite returns the parser error.

### 10. Report a missing file as missing

**Status:** [ ]  
**Problem:** `prepareRunFromOptions` turns a file-loader error into empty text. The coverage test requires that empty string. A missing suite entry is labeled missing, and a direct run ends with a generic unsupported-document error.  
**Fix:** Let a missing path fail with the path in the error. Keep empty-file handling separate from a read failure. Update the coverage test.  
**Done when:** Running a missing path says the file was not found.

### 11. Make chat `/run` use the editor run setup

**Status:** [ ]  
**Problem:** Chat `/run` calls `runner.runFile` with no `serverRunner`, skips suite `environment`, and does not set `envvarFilePath`. A missing `-F` path is swallowed.  
**Fix:** Build the chat run with the same env, certificate, import, and mock-server setup the editor run uses.  
**Done when:** `/run` can start a suite mock server and apply suite environment and `-F`.

### 12. Load nearest `env.mmt` in the editor

**Status:** [ ]  
**Problem:** The Environment panel reads the workspace-root `multimeter.mmt`. CLI and MCP walk up for `multimeter.mmt` or `env.mmt`. Project-root lookup for `+/` also stops at `multimeter.mmt`.  
**Fix:** Use the same nearest-env walk for editor env loading and `+/` project-root resolution, while still honoring the workspace `workspaceEnvFile` setting when that file exists.  
**Done when:** A project whose only env file is `env.mmt` loads those variables in the editor and resolves `+/` from that project.

### 13. Keep environment storage as an array

**Status:** [ ]  
**Problem:** Clear All writes `{}` to `multimeter.environment.storage`. Load paths default a missing key to `{}`. The webview treats that object as a value, and later merges expect an array.  
**Fix:** Write and read an empty array for cleared or missing environment storage.  
**Done when:** After Clear All, the editor receives `[]` and a later Apply keeps the new variables.

### 14. Await the environment save before refresh

**Status:** [ ]  
**Problem:** `handleUpdateWorkspaceState` starts `workspaceState.update` and refreshes the Environment panel before that write finishes.  
**Fix:** Await the update, then refresh.  
**Done when:** The refresh reads the values that were just saved.

### 15. Use the core suite splitter in the import tree

**Status:** [ ]  
**Problem:** Core `splitSuiteGroups` rejects `then` in sequential mode and empty groups. The suite import tree uses a second splitter that drops those lines.  
**Fix:** Call the core splitter from the import tree and show the validation error when the suite is invalid.  
**Done when:** The import tree groups match a suite run, and an invalid `then` is visible instead of ignored.

### 16. Mention gRPC in the API `protocol` help

**Status:** [ ]  
**Problem:** The API `protocol` property help lists `http`, `ws`, and `graphql`. Value completion already includes `grpc`.  
**Fix:** Add `grpc` to that property detail and documentation.  
**Done when:** Protocol help names gRPC.

### 17. Isolate parallel suite children

**Status:** [ ]  
**Problem:** A suite group with more than one child runs those children together. They share one `EnvStore`, and JS generation sets a process-wide file loader.  
**Fix:** Give each parallel child its own env store, merged back only where suite semantics require a later item to see `setenv`. Pass the file loader through generation instead of a process global.  
**Done when:** Two parallel tests that call `setenv` with the same name keep their own values, and overlapping generation reads each test's own imports.

### 18. Surface parse errors during import walks

**Status:** [ ]  
**Problem:** `yamlToTest` returns `{}` when YAML is invalid. Import extraction uses that parser, so a broken nested test can drop its `import:` map and continue.  
**Fix:** Use the strict parser for import extraction, and report the parse error. Leave the lenient parser only where the editor must still show a partial document.  
**Done when:** A nested test with invalid YAML fails the import walk with that parse error.

### 19. Run tests in CI

**Status:** [ ]  
**Problem:** Pull requests and pushes to `dev` and `main` only check package versions. No GitHub workflow runs `npm test`. The CLI package script says `(no tests yet)`.  
**Fix:** Add a CI job that installs dependencies, compiles, and runs `npm test`. Point the CLI package test script at that Jest suite, or remove the placeholder if the root suite already covers `mmtcli`.  
**Done when:** A push or pull request runs the test suite, and a failing test fails CI.

### 20. Share one run setup

**Status:** [ ]  
**Problem:** CLI `runArgs.ts` hand-merges suite env, nearest files, and certificates. MCP and the editor already call core `resolveDocumentEnvVars`. The CLI preset path requires `projectRoot`, while core falls back to `multimeter.mmt` beside the suite.  
**Fix:** Move the shared env, preset, certificate, and file-loader setup into one module used by the CLI, MCP, and the editor. Keep host-specific path and UI code outside it.  
**Done when:** The three hosts resolve the same env file, preset, and suite environment for the same project.

### 21. Remove the unused suite runner

**Status:** [ ]  
**Problem:** Production suite runs use `executeSuiteBundle`. `executeSuite` in `runSuite.ts` remains, and cancel tests still call it.  
**Fix:** Point cancel coverage at `executeSuiteBundle`, then remove `executeSuite` if nothing else imports it.  
**Done when:** Suite cancel tests exercise the runner that ships, and the old entry point is gone.

### 22. Package files that bundled examples import

**Status:** [ ]  
**Problem:** The MCP example copy keeps `.mmt` and `.md` only. `echo_csv_test.mmt` is bundled, and `messages.csv` is left out.  
**Fix:** Copy the companion files those examples import, including CSV and JS, and keep certificate directories out as they are today.  
**Done when:** The packaged CSV example can be read together with `messages.csv`.

### 23. Split the largest modules

**Status:** [ ]  
**Problem:** `validator.ts`, `APITester.tsx`, `AutoComplete.tsx`, `bodyRuntimeTokens.ts`, `testHelper.ts`, and `JSerTestFlow.ts` each hold several unrelated jobs.  
**Fix:** Split one module per commit, moving code without changing behavior. Start only after items 1 through 22.  
**Done when:** Each split keeps the existing tests green and leaves the public behavior unchanged.

## Out of scope

Release publishing leftovers stay outside this list: Marketplace token, Open VSX, MCP Registry, and the Docker image rebuild.

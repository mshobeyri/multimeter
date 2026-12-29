# MMT Files

Multimeter projects are folders of YAML `.mmt` files. The top-level `type` field decides how a file behaves. Most runs share [Environment](./files/env/index.md) variables (`<<e:>>` tokens) and can produce [Report](./files/report/index.md) output after completion.

## Built-in samples

Multimeter ships a small set of sample files. Any `.mmt` file can refer to them with `mmt-gallery:`, for example `mmt-gallery:simple_get_api.mmt`. `testlight run mmt-gallery:simple_get_test.mmt` runs a sample from the command line. The new-file gallery uses these samples so suite, documentation, and load test cards run as soon as they are created.

## File types

| | Type | Purpose | Guide |
|---|---|---|---|
| $(symbol-method) | `api` | Single HTTP / WebSocket / GraphQL / gRPC request | [API](./files/api/index.md) |
| $(beaker) | `test` | Executable flow with steps and assertions | [Test](./files/test/index.md) |
| $(file-globe) | `env` | Variables, presets, certificates | [Environment](./files/env/index.md) |
| $(layers) | `suite` | Group and run tests or other suites | [Suite](./files/suite/index.md) |
| $(book) | `doc` | Generate API documentation | [Doc](./files/doc/index.md) |
| $(server) | `server` | Mock server endpoints | [Mock Server](./files/server/index.md) |
| $(law) | `judge` | AI judge resource (BYO model / Ollama) | [Judge](./files/judge/index.md) |
| $(dashboard) | `loadtest` | Concurrency / ramp-up load scenario (beta) | [Load Test](./files/loadtest/index.md) |
| $(file-text) | `report` | Structured results (usually generated) | [Report](./files/report/index.md) |

## Shared metadata

Most authored file types share the same documentation fields:

| Field | Purpose |
|---|---|
| `title` | Display name in the UI, docs, and reports |
| `description` | Longer explanation (Markdown supported on APIs) |
| `tags` | Labels for search and filtering |

They appear on **API**, **Test**, **Suite**, **Load Test**, and **Mock Server** files.

On **API** and **Test** files, `description` can also document inputs/outputs with `<<i:>>` / `<<o:>>` annotations (allowed values, ranges, Doc tables, Inputs ⋯ picker) — see [Input and output documentation](./files/input-output-docs.md).

**Doc** files use `title` and `description` (no `tags`). **Environment** and **Report** files do not use this trio.

```yaml
type: api   # or test | suite | loadtest | server
title: Login
description: Authenticate and return a token
tags:
  - smoke
  - auth
```

## YAML and UI

Every `.mmt` file opens as a **split editor**:

- **Left** — YAML. This is the file on disk. Commit it, review it in pull requests, and run it from the CLI.
- **Right** — a UI for that file type: API tester, test runner, environment editor, and so on.

![YAML on the left and API tester UI on the right](./screenshots/yaml-ui-split.png)

The **YAML** on the left is the file. The **Edit** page on the right writes to that YAML. The normal tester / runner UI is **temporary**: Send and Run use it, but it is not in the file until you **Save to YAML**.

Click {{btn:edit:Edit}} on the right to switch that pane into **edit mode** (forms and tabs instead of the run / preview view). Use the back control on the edit header to return.

You can always edit the YAML directly. If the tester already has unsaved UI edits, you are asked whether to discard them — see [API](./files/api/index.md#unsaved-changes).

If the YAML has errors, the right pane keeps the last valid UI and shows a red {{btn:error:YAML ERROR}} button (same layout as unsaved changes). Open it to read the error, click a line to jump there, or **Restore YAML** to revert to the last valid version.

### Show YAML, UI, or both

The editor title bar (top right of the `.mmt` tab) shows the current layout. Click that icon to open the layout menu:

| Control | What it does |
|---|---|
| {{btn:layout-split:YAML and UI}} | Current layout is YAML and UI side by side. The menu can switch to YAML only or UI only |
| {{btn:layout-yaml:YAML only}} | Current layout is the YAML pane only |
| {{btn:layout-ui:UI only}} | Current layout is the UI pane only |
| {{btn:globe:Show Environment Variables}} | Open the Environment Variables panel |
| {{btn:file-globe:Open Project Environment File}} | Open the project env file that `+/` imports resolve from for the current file |

The layout menu lists each mode with a mark on the left: `◫` for YAML and UI, `◧` for YAML only, and `◨` for UI only. The first three items change the current file. Below the separator, **◫ Global YAML and UI**, **◧ Global YAML only**, and **◨ Global UI only** update the global `multimeter.editor.yamlPaneSize` setting and apply it to every open editor. **Global YAML and UI** restores the last split from that setting, or `50%-50%` when the last setting was YAML only or UI only. **Settings** at the end of the menu opens that setting. The default is both at 50%/50%.

**Open Project Environment File** walks up from the current file the same way `+/` imports do, then opens that `multimeter.mmt` (or the configured workspace env file when that is the fallback root). See [Project root](./files/env/project-root.md).

To open the file in the default text editor, use the **MMT Editor** dropdown on the tab, **Open With...**, or **MMT: Open as Text** from the Command Palette.

## Next steps

- [Getting Started](./quick-start.md)
- [Start with a task](./tasks/index.md)
- [Browse examples](/docs/examples)

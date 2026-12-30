# API

Write request definitions in `.mmt` files with `type: api`. Open an API file in VS Code to get the **API tester** on the right (YAML stays on the left).

![API tester — method, URL, and Body tab](../../screenshots/api-tester.png)

## YAML editor

Run glyphs appear in the left margin of the YAML pane:

| Control | What it does |
|---|---|
| {{btn:run}} on `type:` | Run the API with default inputs through core (opens log output) |
| {{btn:run}} on an example's `id:` line | Run that example through core (opens log output) |

Example run glyphs appear only when the example has a non-empty `id` (or deprecated `name`).

## API tester UI

### Top bar

| Control | What it does |
|---|---|
| **Method / protocol** | Colored dropdown left of the URL (e.g. {{btn:method:POST}}). Pick an HTTP method, or switch protocol to WebSocket / GraphQL / gRPC |
| **URL** | Editable request URL. Edits in the Params tab stay synced with the query string |

Edits in the tester (including Doc pencils, Settings, and In/Out declarations) write to the YAML — except in **Sandbox**, which never writes the file. See [Edit API fields](./edit.md) and [Request modes](./request-modes.md).

### YAML errors

When the YAML on the left has errors, the tester keeps the last valid UI. The top bar shows {{btn:error:YAML ERROR}}. Open it to read the errors. Click an error to jump to that line. If the YAML is broken, **Restore YAML** reverts it to the last valid version.

### Tabs

**Request** and **Response** each have their own tabs. By default they stack (request above response). Use the split toggle on the response toolbar to switch to side-by-side. Drag the sash between them to resize.

| Request tab | What you see |
|---|---|
| {{btn:settings-gear}} | `timeout`, `import` |
| **Auth** | `auth` (none, bearer, basic, API key, OAuth2) |
| **Params** | Query parameters |
| **Headers** | Request headers |
| **Body** | Request body (format bar, pretty/raw). Token vs resolved display follows the [request mode](./request-modes.md) |
| **Cookies** | Request cookies |
| **Inputs** | **Example** dropdown (**Select...** or `id - title`) + **+**; declared/runtime **Inputs**. Pencil edits declarations. Fields with `<<i:name>> [options]` in `description` show a ⋯ value picker. Badge shows input count |
| **Doc** | **Title**, **tags**, and **description** (Markdown). Pencil per section to edit |
| **GraphQL** / **gRPC** | Only when that protocol is selected (Body / Params / Cookies are hidden then) |

| Response tab | What you see |
|---|---|
| **Body** | Response body (pretty / raw / preview, including images). {{btn:sign-out}} extracts the value under the cursor into `outputs:` |
| **Headers** | Response headers. {{btn:sign-out}} on a value adds that header to `outputs:` |
| **Cookies** | Response cookies. {{btn:sign-out}} on a value adds that cookie to `outputs:` |
| **Outputs** | Extracted **Outputs** values after Send, soft **Expect** checks for the selected example, and **Setenv**. Pencil edits extraction / setenv expressions. Badge shows outputs + setenv count |

Send sits on the URL row (next to the method+URL control). Duration, status, history, clear-response, and the request/response layout toggle sit at the right of the response tab bar. For examples imported from Postman / Bruno / OpenAPI that include a response snapshot, a **map** icon toggles Body / Headers / status between the live response and the expected snapshot. See [Outputs](./outputs.md).

### Request toolbar

| Control | What it does |
|---|---|
| {{btn:discard}} | **Sandbox only** — circular reset of the sandbox from the current YAML (same as a YAML edit). Beside the expanded Sandbox control |
| Mode ({{btn:edit-code}} / {{btn:telescope}} / Sandbox) | Icon control; Sandbox expands to show its title while active. Open the dropdown to pick **Edit**, **Telescope**, or **Sandbox**. Full behavior: [Request modes](./request-modes.md) |
| {{btn:globe}} | Open the [Environment Variables](../env/ui.md) panel |

### Send

| Control | What it does |
|---|---|
| {{btn:send:Send}} | Circular send button beside the URL — runs the current request (HTTP / GraphQL / gRPC). For WebSocket, Send connects first when the session is closed, then sends. After ~1.5s while in flight it turns into **Cancel**. Shortcut: **⌘Enter** (macOS) / **Ctrl+Enter** |
| **More** (chevron next to Send) | **Run in Core**, and **Run in Curl** for HTTP ([Curl](../../integration/curl.md)). WebSocket also lists **Connect** and **Disconnect** |

While a request is in flight, the status-bar badge opens the file on click for a normal Send; **Run in Core** uses the status-bar menu for **Stop** or **Open file**. Closing the tab during a UI send prompts to save — see [Panels — Status bar](../../panels/index.md#status-bar).

See also: [History](../../panels/history.md) · [Connections](../../panels/connections.md)

## Supported

- Protocols: [HTTP](./protocols/http.md), [WebSocket](./protocols/websocket.md), [GraphQL](./protocols/graphql.md), [gRPC](./protocols/grpc.md)
- Formats: `none`, `json`, `xml`, `xmle`, `text`, `html`, `urlencoded`, `binary`, `multipart`
- Methods: `get`, `post`, `put`, `delete`, `patch`, `head`, `options`, `trace`

## Request

Preferred field order in YAML: `url`, then `query`, then `method`, then `format` / `headers` / `cookies` / `body` (protocol-specific fields follow the same idea — put addressing before the verb).

- `protocol:` `http` or `ws` (optional — inferred from URL if not specified)
  - URLs starting with `ws://` or `wss://` default to `ws`
  - All other URLs default to `http`
- `url:` server URL
- `query:` query parameters for HTTP requests
- `method:` HTTP method `get`, `post`, `put`, `delete`, `patch`, `head`, `options`, `trace` (optional — defaults to `post` when `body` is set, otherwise `get`)
- `timeout:` per-request timeout in milliseconds (optional; overrides the default network timeout)
- `headers:` HTTP headers
- `cookies:` HTTP cookies

`body` and `format`: [Body](./body/index.md) — [format](./body/format.md), [request body](./body/body.md), [HTTP body examples](./protocols/http-bodies.md).

Sample:

```yaml
protocol: http
url: x.com/blog
query:
  limit: "20"
  page: "1"
  # will be converted to x.com/blog?limit=20&page=1
method: get
timeout: 5000
headers:
  Authorization: Bearer <<e:token>>
  Accept: application/json
cookies:
  session: e:session_id
```

## API elements

- [Quick start](./quick-start.md) · [Edit API fields](./edit.md) · [Request modes](./request-modes.md)
- [Protocols](./protocols/index.md) — HTTP, WebSocket, GraphQL, gRPC
- [Body](./body/index.md) — [format](./body/format.md), [request body](./body/body.md), [HTTP examples](./protocols/http-bodies.md)
- [Headers](./headers.md) · [Auth](./auth.md)
- [Inputs](./inputs.md) · [Outputs](./outputs.md)
- [Documentation](./documentation.md) — `title`, `tags`, `description`
- [Input and output documentation](../input-output-docs.md) — `<<i:>>` / `<<o:>>` annotations, allowed values, ranges, Doc tables, and Inputs ⋯ picker
- [setenv](./setenv.md) · [Examples](./examples.md) · [Dynamic values](../../features/dynamic-values/index.md)
- [Complete examples](./complete-examples.md) · [CLI](./cli.md) · [Reference](./reference.md)

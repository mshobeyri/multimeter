This file tells the AI how to generate **`type: suite`** `.mmt` files.

Always follow these rules:
- Output must be valid YAML.
- The first non-comment line must be `type: suite`.
- Suites should primarily **list other mmt files** (tests, APIs, or other suites) to be executed.

---

## Schema (mental model for the AI)

These fields match `SuiteData` in `core/src/SuiteData.ts` and the public docs in `docs/files/suite/index.md`.

Top-level keys and types:

```yaml
type: suite                      # REQUIRED, must be exactly "suite"

title: string                    # optional, human-readable suite name
tags:                            # optional, for grouping
  - string

mode: parallel                   # optional: parallel (default) or sequential

description: string              # optional, short explanation

servers:                         # optional: mock servers started before items
  - path/to/server.mmt           # type: server files; kept running for the entire suite

items:                           # REQUIRED, array of files to run
  - path/to/file1.mmt
  - path/to/file2.mmt
  - then
  - path/to/file3.mmt

environment:                     # optional, root-only: configure env for suite runs
  preset?: string                # preset name from multimeter.mmt (or from file)
  file?: string                  # path to an env file to load
  variables?:                    # inline key-value environment variables
    <name>: <value>

export:                          # optional, root-only: generate reports after completion
  - path/to/report.xml           # supported: .xml (JUnit), .html, .md, .mmt

params:                          # optional, root-only: extra / override report overview fields
  <name>: <string|number|boolean>  # strings may use e: env tokens
```

> **Root-only fields**: `environment`, `export`, and `params` only take effect when the suite is run directly. When imported by another suite, these fields are ignored. `servers:` on a nested suite start when that nested suite runs (as if those files were at the start of its `items`).

> **Legacy alias**: `tests` is still accepted as an alias for `items`, but new suites should use `items`.

---

## Execution Flow (`items` array)

The `items` array defines the execution flow.
- `mode` is `parallel` when omitted. All files listed between `then` separators (or before the first one) are run in parallel.
- The groups of files separated by `then` are run sequentially.
- `mode: sequential` runs each item one after another, as if `then` sat between every item. Do not use `then` in a sequential suite.
- Nested suites keep their own `mode`.
- **Server files** (`type: server`) can be included — they start before items in the same stage and stop when the suite completes.

Example: `[a, b, then, c]` will run `a` and `b` in parallel, and once both are finished, it will run `c`.
Example: `mode: sequential` with `[a, b, c]` runs `a`, then `b`, then `c`.

---

## Common patterns the AI should generate

### 1. Simple suite running all items in parallel

User asks: "Create a suite to run smoke tests `test1.mmt` and `test2.mmt`."

```yaml
type: suite
title: Smoke Tests
tags: [smoke]
items:
  - ./tests/test1.mmt
  - ./tests/test2.mmt
```

### 2. Sequential execution of items

User asks: "Create a suite that first runs `login.mmt`, and then `get_user.mmt`."

```yaml
type: suite
title: Login and Get User
tags: [smoke, auth]
mode: sequential
items:
  - ./tests/login.mmt
  - ./tests/get_user.mmt
```

### 3. Mixed parallel and sequential execution

User asks: "Create a suite that runs `test1.mmt` and `test2.mmt` in parallel, and after they are done, runs `test3.mmt`."

```yaml
type: suite
title: Mixed Execution Suite
tags: [regression]
items:
  - ./tests/test1.mmt
  - ./tests/test2.mmt
  - then
  - ./tests/test3.mmt
```

### 4. Suite with mock servers

User asks: "Create a suite that starts a mock server before running integration tests."

```yaml
type: suite
title: Integration with Mock Server
tags: [integration]
items:
  - ./mocks/user-service.mmt    # type: server — starts first
  - then
  - ./tests/user_crud.mmt
  - ./tests/user_auth.mmt
```

Servers start before items in the same stage and stop when the suite finishes.

### 5. Suite with top-level servers and environment

User asks: "Create an integration suite with a mock server, using the staging preset."

```yaml
type: suite
title: Integration Suite
tags: [integration]
servers:
  - ./mocks/user-service.mmt
  - ./mocks/auth-service.mmt
environment:
  preset: staging
items:
  - ./tests/login.mmt
  - ./tests/profile.mmt
```

Using the `servers` field is recommended over placing servers in `items` — it keeps them running for the entire suite and avoids ordering issues.

### 6. Suite with report exports

User asks: "Create a CI suite that exports JUnit XML and HTML reports."

```yaml
type: suite
title: CI Suite
export:
  - ./reports/results.xml
  - ./reports/results.html
params:
  version: e:version
items:
  - ./tests/login.mmt
  - ./tests/profile.mmt
```

`params` adds overview fields (or overrides `commit` / `branch` / `tag`) in HTML, Markdown, MMT, and JUnit. Use the field name `params` — not `export_params`.

### 7. Suite with tag filter

User asks: "Create a suite that only runs smoke tests and skips flaky ones."

```yaml
type: suite
title: Smoke
filter:
  only:
    - smoke
  skip:
    - flaky
items:
  - ./tests/login.mmt
  - ./tests/checkout.mmt
```

`only` is OR (empty = all). `skip` is OR (empty = none). Nested running suites AND `only` lists and OR `skip` lists.

---

## Style rules for the AI

- Use 2-space indentation.
- Prefer clear and descriptive titles.
- Always include a `title`.
- Use `tags` to categorize suites where appropriate.
- Ensure file paths in the `items` array are plausible.

When unsure, generate a **minimal valid suite** that includes the requested files.

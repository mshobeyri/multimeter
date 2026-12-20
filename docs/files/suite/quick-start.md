# Suite quick start

Minimal suite that runs two tests in sequence:

```yaml
type: suite
title: Simple Suite
items:
  - test/echo_test.mmt
  - then
  - test/status_test.mmt
```

Open the file in VS Code to get the **suite panel** on the right. Click {{btn:play:Run suite}} to run all items. By default items run in parallel. Items between `then` separators run in parallel; stages run sequentially. `mode: sequential` runs every item one after another and does not use `then`.

More: [Edit Suite](./edit.md) · [items](./items.md) · [Reports](./reports.md) · [Exports](./exports.md) · [Execution](./execution.md) · [CLI](./cli.md)

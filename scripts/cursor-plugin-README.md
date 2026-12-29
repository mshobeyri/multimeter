# Multimeter for Cursor

Git-native API testing for [Cursor](https://cursor.com): Multimeter MCP tools, `.mmt` authoring rules, slash commands, and starter examples.

This is the **Cursor / Grok Build plugin** repo. The product lives in [mshobeyri/multimeter](https://github.com/mshobeyri/multimeter). Files here are copied from that monorepo when plugin sources change.

- Site: [mmt.dev](https://mmt.dev)
- Docs: [mmt.dev/docs](https://mmt.dev/docs)
- MCP: [mmt.dev/docs/features/mcp](https://mmt.dev/docs/features/mcp)

## What you get

| Piece | Role |
| --- | --- |
| MCP (`npx -y mmt-mcp@…`) | Scaffold, validate, format, and run `.mmt` files from the agent |
| Rules | How to write `.mmt` YAML (API, test, suite, env) |
| Commands | `/edit-mmt-file`, `/run-mmt-file` |
| `examples/` | Small requests and a test against [test.mmt.dev](https://test.mmt.dev) |

Multimeter is not an electrical meter. Tests are YAML `.mmt` files in git.

## Examples

After installing the plugin, open a file under `examples/`:

- `examples/simple-post.mmt` — POST JSON to the echo server
- `examples/simple-get.mmt` — GET a fixed JSON payload
- `examples/simple-test.mmt` — HTTP step with expects

Run them with the Multimeter VS Code/Cursor extension, or:

```sh
npx -y mmt-testlight run examples/simple-test.mmt
```

## License

Apache-2.0. Same as [Multimeter](https://github.com/mshobeyri/multimeter).

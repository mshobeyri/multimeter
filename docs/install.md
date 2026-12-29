# Install

Get Multimeter on your machine, then optionally add the CLI for terminals and CI.

## VS Code and Cursor

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter) or [Open VSX](https://open-vsx.org/extension/mshobeyri/multimeter) (Cursor and other Open VSX editors), or search for **Multimeter** in the Extensions view.

After install:

1. Open any folder (or clone an example).
2. Create a file ending in `.mmt`.
3. The Multimeter editor opens — use **Send** / **Run** in the toolbar.

The extension includes the custom editor, [panels](./panels/index.md) (Temp Files, Get Started, mock server, connections, environment, history), convertor, and AI assistant.

## MCP for agents

Point Cursor, Claude, Copilot, and other MCP clients at `npx -y mmt-mcp@1.53.1`. Copilot also gets the same server from the VS Code extension — enable **Multimeter** in agent tools.

See [MCP](./features/mcp/index.md) and [Downloads](/downloads).

## CLI (Testlight)

Install Testlight for terminal and CI runs — see [Testlight — Install](./features/testlight/install.md).

## Telemetry

The extension may send anonymous usage counts (feature flags only — not your APIs). See [Telemetry](./features/telemetry.md) to opt out.

## Next steps

- [Getting Started](./quick-start.md) — run your first request
- [Panels](./panels/index.md) — Temp Files, Get Started, and the other sidebar views
- [Testlight](./features/testlight/index.md) — CLI commands and options
- [Start with a task](./tasks/index.md) — pick a goal
- [Downloads](/downloads) — full install options and versions

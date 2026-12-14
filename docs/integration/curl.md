# Curl

Import and run HTTP requests with curl in VS Code.

## Paste to convert

Paste a `curl ...` command into an API editor (YAML side). Multimeter detects it and converts the paste into `type: api` YAML you can edit and send.

## Copy as / Run in Curl

For HTTP APIs:

- Right-click the YAML editor for a **Copy as** section (above Command Palette): **Copy as Trimmed**, **Copy as Curl (Bash)**, **Copy as Curl (PowerShell)**, **Copy as Curl (CMD)** — all shells are listed on every OS
- In the API tester, click **More** next to {{btn:send:Send}} and choose **Run in Curl** to run the variant that matches your default terminal and copy a reference block with all three shells

Shared flags are the same across shells (`-X`, `-H`, `--data-raw`, certificate options). Only quoting differs:

| Shell | Executable | Quoting |
|-------|------------|---------|
| Bash / macOS / Linux / Git Bash / WSL | `curl` | Single quotes (`'…'`) |
| PowerShell (Windows) | `curl.exe --% …` | Win32 argv quoting after stop-parsing (avoids the `Invoke-WebRequest` alias) |
| CMD (Windows) | `curl` | Chrome-style `^"` wrapping with caret escapes (paste into Command Prompt) |

Available for HTTP only — not GraphQL, gRPC, or WebSocket.

## See also

- [HTTP protocol](../files/api/protocols/http.md) · [API tester](../files/api/index.md)

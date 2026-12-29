<div align="center">
  <a href="https://mmt.dev">
    <img src="res/logo.png" alt="Logo" width="115" height="115">
  </a>
  <h4>Git-native REST client and API tests in VS Code. YAML .mmt files in Git.</h4>

  <p>
    <a href="https://mmt.dev/demos">Demo</a>
    &middot;
    <a href="https://mmt.dev">Website</a>
    &middot;
    <a href="https://github.com/mshobeyri/multimeter/issues/new?labels=enhancement&template=feature_request.yml">Request Feature</a>
    &middot;
    <a href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter">VS Code</a>
    &middot;
    <a href="https://www.npmjs.com/package/mmt-testlight">CLI</a>
    &middot;
    <a href="https://github.com/mshobeyri/testlight-action">GitHub Action</a>
    &middot;
    <a href="https://mmt.dev/docs/quick-start">Docs</a>
    &middot;
    <a href="https://mmt.dev/llms.txt">llms.txt</a>
  </p>
    <p>
    <a href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter">
      <img src="https://vsmarketplacebadges.dev/installs-short/mshobeyri.multimeter.svg" alt="VS Code Installs"/>
    </a>
    <a href="https://www.npmjs.com/package/mmt-testlight">
      <img src="https://img.shields.io/npm/dt/mmt-testlight.svg" alt="npm downloads"/>
    </a>
    <a href="https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter">
      <img src="https://vsmarketplacebadges.dev/version-short/mshobeyri.multimeter.svg" alt="Version"/>
    </a>
    <a href="https://github.com/mshobeyri/multimeter/blob/main/LICENSE.md">
      <img src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" alt="License"/>
    </a>
    <a href="https://glama.ai/mcp/servers/mshobeyri/multimeter">
      <img src="https://glama.ai/mcp/servers/mshobeyri/multimeter/badges/score.svg" alt="mshobeyri/multimeter MCP server"/>
    </a>
  </p>
</div>

<div align="center">
  <video src="https://github.com/user-attachments/assets/d7311538-5db2-4c86-87cd-abcac7a4cfc7" width="1270" height="720" controls>
    <a href="https://github.com/user-attachments/assets/d7311538-5db2-4c86-87cd-abcac7a4cfc7">Watch the Multimeter demo</a>
  </video>
</div>

## What is Multimeter

**Multimeter** brings your API tests into the repo as a set of YAML `.mmt` files. That can be as simple as one HTTP request — and the same files can grow into multi-step tests, suites, mocks, generated docs, reports, and AI judges when you need them.

You can write the YAML yourself, ask an AI to draft it, or build it in the UI without writing a line of code. Run the files and inspect results in VS Code — then run those same files in CI pipelines, or from AI agents over MCP.

It supports the common protocols — HTTP, WebSocket, GraphQL, and gRPC. It is free: no account, no cloud lock-in.

[See all features →](https://mmt.dev/#features)

## Start simple

Multimeter is a VS Code-native extension. All you need:
- Click Install button in [Multimeter VS Code Extension](https://marketplace.visualstudio.com/items?itemName=mshobeyri.multimeter)
- Open **Get Started** from the `Activity bar` and follow the instructions

There you run a POST request as follows:

```yaml
type: api
title: Simple POST
url: https://test.mmt.dev/echo
method: post
format: json
body:
  message: hello
```

That's enough.

- No suites.
- No mocks.
- No workflows.
- No complexity.


## Need tests?

```yaml
type: test
steps:
  - http: https://test.mmt.dev/echo
    method: get
    expect:
      status: 200
```

- Still simple.
- Still Git-native.
- Still easy to review.


## Scale without switching tools

As your project grows, Multimeter grows with it.

Add:

- Test suites
- Mock servers
- Documentation
- Workflow execution
- Structured reporting
- CI artifacts

**Only when you need them.**

Everything stays in the same ecosystem.

[See all examples →](./examples)


## MCP, AI generation, and AI judges

Cursor, Copilot, and Claude write and run the same `.mmt` files you edit in VS Code. MCP (`mmt-mcp`) gives them `scaffold_test`, `validate`, `format`, and `run` — generate tests from an API or a description, then keep them in Git.

The Grok Build / Cursor plugin is published from [`mshobeyri/multimeter-plugin`](https://github.com/mshobeyri/multimeter-plugin) (MCP, rules, commands, starter examples). Sources live here (`.cursor-plugin/plugin.json`, `mcp.json`, `commands/`, authoring rules) and sync on `main`. It runs `npx -y mmt-mcp@1.53.1`. Logotype: [`res/plugin-logo.png`](https://raw.githubusercontent.com/mshobeyri/multimeter/main/res/plugin-logo.png).

**Judge** an API answer in the same test. Compare semantic similarity to an expected reply, or check something open-ended — for example, how funny the response is. Bring your own model (Ollama or cloud). An alternative to a separate Promptfoo eval stack.

See [MCP docs](https://mmt.dev/docs/features/mcp) · [Judge docs](https://mmt.dev/docs/files/judge)


## Built for reliable CI

Multimeter validates test definitions before execution.

That means:

- Earlier feedback
- More deterministic execution
- Fewer surprises in CI
- Easier debugging
- Reproducible results

GitHub Actions:

```yaml
- uses: actions/checkout@v6
- uses: mshobeyri/testlight-action@v1
  with:
    file: tests/suite.mmt
    report: junit
    report-file: results/junit.xml
```

Or from a terminal using the Multimeter CLI called `testlight`. 

```sh
npm install -g mmt-testlight
testlight run tests/suite.mmt
```

See the [GitHub Action](https://github.com/mshobeyri/testlight-action) and [Testlight install](https://mmt.dev/docs/features/testlight/install).


## Everything stays in Git

Your code, tests, mocks, documentation, reports, and environment settings live in the same repository.

- Version controlled
- Code and tests evolve together
- Reviewable through pull requests
- Easy to move and share
- No platform lock-in — YAML in Git, plus Convert to Postman as an exit path
- AI can update code and tests together
- Environment variables never go missing
- Historical test results stay with the project


## Philosophy

Most API tools focus on requests.

Multimeter focuses on behavior.

Instead of asking:

> "Did this request return the expected response?"

Multimeter helps you answer:

> "Does this system still behave correctly?"

---

## License

Multimeter is licensed under the [Apache License 2.0](LICENSE.md).

[Demos](https://mmt.dev/demos) · [Documentation](./docs/toc.md) · [Website](https://mmt.dev) · [GitHub](https://github.com/mshobeyri/multimeter)

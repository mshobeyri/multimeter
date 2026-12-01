# Multimeter Examples

The examples are grouped by complexity so new users can start simple and add power only when they need it.

## Real projects

Suites against well-known **public** APIs (no Multimeter echo server). See [`real-projects/`](./real-projects/).

- `real-projects/open-meteo-mmt` — Open-Meteo public APIs ([`multimeter/`](./real-projects/open-meteo-mmt/multimeter/); optional Postman compare beside it)
- `real-projects/open-food-facts-mmt` — Open Food Facts public APIs ([`multimeter/`](./real-projects/open-food-facts-mmt/multimeter/))
- `real-projects/shields-io-mmt` — Shields.io badge JSON APIs ([`multimeter/`](./real-projects/shields-io-mmt/multimeter/))
- `real-projects/pokeapi-mmt` — PokéAPI v2 ([`multimeter/`](./real-projects/pokeapi-mmt/multimeter/))

## Basic

- `basic/01_simple_api` - run one simple GET API and simple POST APIs.
- `basic/02_simple_test` - write a direct HTTP test without inputs, outputs, imports, or API abstraction.
- `basic/03_environment_variables` - use a plain environment variable without presets.
- `basic/04_basic_suite` - run a small suite of simple HTTP tests.
- `basic/05_basic_documentation` - render simple input/output parameter documentation.

## Intermediate

Use these when you are ready for reusable APIs, authentication, mock servers, richer environment variables (presets, OS `$VAR`, live `./….mmt` — see `intermediate/10_environment_variables`), inputs and outputs, suites, tag filters (`filter.only` / `filter.skip`), imports, data-driven tests, documentation options/ranges, control flow, comparison operators (`expect` / `check` / `assert`), helper JavaScript, additional protocol or file formats, converting a small OpenAPI / Postman / WSDL / HTTP / Bruno file to `.mmt`, and the `omit` keyword.

## Professional

Use these for higher-complexity workflows such as reports, CI pipelines (GitHub, GitLab, Azure), TLS/mTLS certificates, load testing, external mTLS smoke tests, converting a full OpenAPI spec (operations, examples, auth, schemas) into `.mmt` files, token type resolution on the echo server (`11_token_resolution`), and advanced JavaScript helper imports.

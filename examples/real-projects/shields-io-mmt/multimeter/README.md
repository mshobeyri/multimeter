# Shields.io Multimeter project

Executable [Multimeter](https://mmt.dev) / `testlight` suites for [Shields.io](https://shields.io/) badge JSON endpoints.

**No API key.** Requests hit `img.shields.io` with `.json` for structured asserts.

## Run

```sh
npx testlight run suite.mmt --environment-file multimeter.mmt
```

## What’s covered

| Area suite | APIs |
|---|---|
| `test/static/suite.mmt` | Static badges (label / message / color) |
| `test/github/suite.mmt` | GitHub license + stars |
| `test/npm/suite.mmt` | npm package version |

## Layout

```
multimeter.mmt   # env (base_url, Send defaults)
fixtures.json    # repos / labels for tests
suite.mmt
api/
test/<area>/
```

## Upstream

- https://shields.io/
- https://github.com/badges/shields

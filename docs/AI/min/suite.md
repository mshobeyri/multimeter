# Generate `type: suite` (min)

```yaml
type: suite
title: Smoke suite
items:
  - ./tests/login-smoke.mmt
  - ./tests/echo-smoke.mmt
```

## Essentials

- First line: `type: suite`
- `items` lists `.mmt` paths (tests, apis, suites)
- Default `mode` is `parallel`. Use `then` between groups for sequencing; the same group runs in parallel
- `mode: sequential` runs each item one after another; do not use `then`. Nested suites keep their own `mode`
- Optional: `filter` (`only` / `skip` tags), `servers` (starts with that suite, including nested). Root-only: `environment`, `export`

Request `pack: full` for nested suites, env export, and report options.

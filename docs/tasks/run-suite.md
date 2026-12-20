# Run a suite

Use `type: suite` to group tests (and other suites) into a runnable tree. Run the whole suite or a single node from the Suite view.

## Minimal example

```yaml
type: suite
title: Smoke
items:
  - ./tests/echo_test.mmt
  - ./tests/get_json_test.mmt
```

Open the suite file and click **Run Suite**, or run with the CLI:

```sh
npx mmt-testlight run suite.mmt
```

## Tips

- Nest suites for smoke vs regression.
- Suites run items in parallel by default. Use `mode: sequential` to run every item one after another, or `then` to sequence parallel groups. Nested suites keep their own `mode`.
- Target a subtree from the Suite UI when debugging one area.
- Restrict a run with `filter.only` / `filter.skip` (or CLI `--tag` / `--skip-tag`).

## Learn more

- [Suite files](../files/suite/index.md)
- [Tag filter](../files/suite/execution.md#tag-filter)
- Example: [Basic Suite](/docs/examples/basic/04_basic_suite)
- Example: [Suite tag filter](/docs/examples/intermediate/29_suite_tag_filter)

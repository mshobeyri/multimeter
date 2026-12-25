# Open Food Facts Multimeter project

Executable [Multimeter](https://mmt.dev) / `testlight` suites for the public [Open Food Facts](https://world.openfoodfacts.org/) product API.

Read endpoints need **no API key**. A custom `User-Agent` is set (required by OFF). Suites use `then` so requests stay under OFF rate limits (~15 product reads/min, ~10 searches/min).

## Run

From this folder:

```sh
npx testlight run suite.mmt --environment-file multimeter.mmt
```

From the parent folder (`open-food-facts-mmt/`):

```sh
npx testlight run multimeter/suite.mmt --environment-file multimeter/multimeter.mmt
```

Or open `multimeter.mmt` in the Multimeter extension (project root marker), then open `suite.mmt` and Run.

One area only:

```sh
npx testlight run test/product/suite.mmt --environment-file multimeter.mmt
```

## What’s covered

Each area folder under `test/` has its own `suite.mmt`. Root `suite.mmt` runs those area suites **sequentially**.

| Area suite | APIs |
|---|---|
| `test/taxonomy/suite.mmt` | Taxonomy autocomplete suggestions |
| `test/attributes/suite.mmt` | Attribute groups (`en` / `fr`) |
| `test/product/suite.mmt` | v2 barcode lookup (Nutella, Coca-Cola, invalid code) |
| `test/product_v3/suite.mmt` | v3 barcode lookup (Nutella, Coca-Cola) |

`api/search_v2.mmt` + `test/search/` are included for reference, but **not** in the root suite — production `/api/v2/search` often returns **503** under load.

APIs declare **inputs** and **outputs**; tests pass varied inputs and assert field-level expects (`report: all`) — not only HTTP 200.

## Environment

| Variables | Use |
|---|---|
| `base_url` | Default `https://world.openfoodfacts.org` |
| `user_agent` | Sent on every request |
| `product` | Choice map for **API Send** defaults (barcode). Tests use `products.json`, not `e:product`. |

| Place | In this project |
|---|---|
| **Env** | Host, User-Agent, `product` for Send defaults |
| **JSON** | `products.json` — barcode catalog for tests |
| **Direct in the test** | Search filters, taxonomy prefix, locale |

## Layout

```
multimeter.mmt          # project root marker + env
products.json           # barcode catalog for tests
suite.mmt               # root — sequential area suites
api/                    # API definitions (inputs + outputs)
test/<area>/
  suite.mmt             # sequential tests in that folder
  test_*.mmt
```

## Upstream

- https://openfoodfacts.github.io/openfoodfacts-server/api/
- Use a custom User-Agent; keep volume low; prefer `fields=` on product/search calls.
- Data is community-contributed (ODbL) — names and scores can drift; expects favor stable identifiers and soft contains/ranges.
- Prefer `/api/v*/product/{code}` for demos. Production `/api/v2/search` often returns **503**; optional search samples live under `test/search/` but are excluded from the root suite.

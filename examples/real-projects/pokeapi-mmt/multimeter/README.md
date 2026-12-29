# PokéAPI Multimeter project

Executable [Multimeter](https://mmt.dev) / `testlight` suites for [PokéAPI](https://pokeapi.co/) v2.

**No API key.** Fair-use public API — keep volume modest (`then` between area suites).

## Run

```sh
npx testlight run suite.mmt --environment-file multimeter.mmt
```

## What’s covered

| Area suite | APIs |
|---|---|
| `test/list/suite.mmt` | Paginated Pokémon list |
| `test/pokemon/suite.mmt` | Pokémon by id / name (Pikachu, Bulbasaur) |
| `test/type/suite.mmt` | Type + damage relations (electric) |
| `test/berry/suite.mmt` | Berry (Cheri) |
| `test/ability/suite.mmt` | Ability (static) |

## Layout

```
multimeter.mmt   # env (base_url, Send defaults)
fixtures.json    # ids / names for tests
suite.mmt
api/
test/<area>/
```

## Upstream

- https://pokeapi.co/docs/v2
- https://github.com/PokeAPI/pokeapi

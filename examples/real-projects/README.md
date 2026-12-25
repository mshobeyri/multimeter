# Real projects

Sample Multimeter suites that hit **real public APIs** (not the Multimeter echo server). Each folder is meant to stand alone as a `{product}-mmt` test project.

| Project | API | Notes |
|---|---|---|
| [open-meteo-mmt](./open-meteo-mmt/) | [Open-Meteo](https://open-meteo.com/) | Weather, air quality, marine, climate, models, … — no API key |
| [open-food-facts-mmt](./open-food-facts-mmt/) | [Open Food Facts](https://world.openfoodfacts.org/) | Product barcode, search, taxonomy, attributes — no API key |
| [shields-io-mmt](./shields-io-mmt/) | [Shields.io](https://shields.io/) | Badge JSON (static, GitHub, npm) — no API key |
| [pokeapi-mmt](./pokeapi-mmt/) | [PokéAPI](https://pokeapi.co/) | Pokémon, types, berries, abilities — no API key |
| [countryinfo-soap-mmt](./countryinfo-soap-mmt/) | [CountryInfo SOAP](http://webservices.oorsprong.org/websamples.countryinfo/CountryInfoService.wso) | Classic SoapUI WSDL demo — XML SOAP envelopes, no API key |

Pedagogical Multimeter tutorials stay under `basic/`, `intermediate/`, and `professional/`.

## Run

```sh
npx testlight run examples/real-projects/open-meteo-mmt/multimeter/suite.mmt \
  --environment-file examples/real-projects/open-meteo-mmt/multimeter/multimeter.mmt

npx testlight run examples/real-projects/open-food-facts-mmt/multimeter/suite.mmt \
  --environment-file examples/real-projects/open-food-facts-mmt/multimeter/multimeter.mmt

npx testlight run examples/real-projects/shields-io-mmt/multimeter/suite.mmt \
  --environment-file examples/real-projects/shields-io-mmt/multimeter/multimeter.mmt

npx testlight run examples/real-projects/pokeapi-mmt/multimeter/suite.mmt \
  --environment-file examples/real-projects/pokeapi-mmt/multimeter/multimeter.mmt

npx testlight run examples/real-projects/countryinfo-soap-mmt/multimeter/suite.mmt \
  --environment-file examples/real-projects/countryinfo-soap-mmt/multimeter/multimeter.mmt
```

Or open that project’s `suite.mmt` in the Multimeter extension after applying its `multimeter.mmt`.

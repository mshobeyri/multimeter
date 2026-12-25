# Open Food Facts — Multimeter sample

[Multimeter](https://mmt.dev) / `testlight` suites for the public [Open Food Facts](https://world.openfoodfacts.org/) API live in [`multimeter/`](./multimeter/).

No API key. Custom User-Agent. See [`multimeter/README.md`](./multimeter/README.md) for run instructions, coverage, and layout.

```sh
npx testlight run multimeter/suite.mmt --environment-file multimeter/multimeter.mmt
```

## License

MIT (this sample). Open Food Facts data is under ODbL — see https://world.openfoodfacts.org/data

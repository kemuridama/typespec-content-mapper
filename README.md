# typespec-content-mapper

Import [TypeSpec](https://typespec.io) types directly from TypeScript, without a code generation step.
It uses the content mapper API of TypeScript 7.1.

```ts
import type { Pet } from "./api/pet.tsp";
```

> [!NOTE]
> This package is under development and not published yet.

## Setup

```jsonc
// tsconfig.json
{
  "contentMappers": [
    {
      "package": "typespec-content-mapper",
      // Root of the TypeSpec program. Defaults to main.tsp next to tsconfig.json.
      "options": { "entrypoint": "src/api/main.tsp" },
    },
  ],
  "include": ["src"],
}
```

Content mappers run code during compilation, so `tsc` needs the `--runExternalCode` flag.

## Development

```sh
npm ci
npm run format      # oxfmt
npm run lint        # oxlint
npm run typecheck
npm test
```

## License

[MIT](./LICENSE)

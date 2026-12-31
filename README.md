# typespec-content-mapper

Import [TypeSpec](https://typespec.io) types directly from TypeScript, without a code generation step.
It uses the [content mapper API](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html) of TypeScript 7.1.

```typespec
// src/api/pet.tsp
model Pet {
  name: string;
  bornAt?: utcDateTime;
}
```

```ts
import type { Pet } from "./api/pet.tsp";

const pet: Pet = { name: "Tama" };
```

> [!NOTE]
> This is an alpha version. Anything can change between releases, so pin the exact version.

## Setup

You need Node.js 22.18, TypeScript 7.1 and `@typespec/compiler` 1.19, or newer versions of them.

```sh
npm install --save-dev --save-exact typespec-content-mapper
```

```jsonc
// tsconfig.json
{
  "contentMappers": [
    {
      "package": "typespec-content-mapper",
      "options": { "entrypoint": "src/api/main.tsp" },
    },
  ],
  "include": ["src"],
}
```

`entrypoint` is the root of your TypeSpec program, relative to `tsconfig.json`. It defaults to
`main.tsp` in the same directory. The entry point has to import every `.tsp` file that you use,
directly or indirectly. TypeScript reports an error for files that it does not reach.

Content mappers run code during compilation, so TypeScript only starts them when you allow it: pass
`--runExternalCode` to `tsc`, or trust the workspace in VS Code.

See [examples/basic](./examples/basic) for a complete project.

## Documentation

Read the documentation at **<https://typespec-content-mapper.kemuridama.jp/>**.

- [Getting started](https://typespec-content-mapper.kemuridama.jp/getting-started/)
- [Operations](https://typespec-content-mapper.kemuridama.jp/guides/operations/): the method, path, input and output of your API as types
- [GraphQL](https://typespec-content-mapper.kemuridama.jp/guides/graphql/) and [gRPC](https://typespec-content-mapper.kemuridama.jp/guides/grpc/): the operations of `@typespec/graphql` and `@typespec/protobuf`
- [Custom types](https://typespec-content-mapper.kemuridama.jp/guides/custom-types/): `@tsType`, branded types and constants
- [Zod and Valibot](https://typespec-content-mapper.kemuridama.jp/guides/schemas/): check that your schemas match the types
- [tsdown and Rolldown](https://typespec-content-mapper.kemuridama.jp/guides/bundlers/)
- [Type mapping](https://typespec-content-mapper.kemuridama.jp/reference/types/), [options](https://typespec-content-mapper.kemuridama.jp/reference/options/) and [limitations](https://typespec-content-mapper.kemuridama.jp/reference/limitations/)

## Development

```sh
npm ci
npm run format      # oxfmt
npm run lint        # oxlint
npm run typecheck
npm test
```

### Documentation

The site is in [docs](./docs), made with [Starlight](https://starlight.astro.build). It has its own dependencies.

```sh
cd docs
npm ci
npm run dev
```

Changes are published when they are merged to `main`. All colors are in
[docs/src/styles/theme.css](./docs/src/styles/theme.css).

### Release

1. Run the [Prepare release](https://github.com/kemuridama/typespec-content-mapper/actions/workflows/prepare-release.yml)
   workflow and choose how to raise the version. It opens a pull request.
2. Merge the pull request. This stages the version on npm, and creates the tag and the GitHub release.
3. Approve the staged version on npmjs.com with two-factor authentication. It is public from then on.

Versions get the dist-tag `latest`. Once there is a stable version, prereleases such as `1.1.0-alpha.0`
get `alpha` instead.

## License

[MIT](./LICENSE)

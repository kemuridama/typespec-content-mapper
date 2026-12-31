---
title: Getting started
description: Install the package and import your first TypeSpec type.
---

You need Node.js 22.18, TypeScript 7.1 and `@typespec/compiler` 1.19, or newer versions of them.

:::note
This is an alpha version. Anything can change between releases, so pin the exact version.
:::

## Install

```sh
npm install --save-dev --save-exact typespec-content-mapper
```

## Configure TypeScript

Add the package to `contentMappers`, with the root of your TypeSpec program as the
[`entrypoint`](/typespec-content-mapper/reference/options/#entrypoint):

```jsonc title="tsconfig.json"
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

The entry point has to import every `.tsp` file that you use, directly or indirectly:

```typespec title="src/api/main.tsp"
import "./pet.tsp";
```

## Import a type

```typespec title="src/api/pet.tsp"
model Pet {
  name: string;
  bornAt?: utcDateTime;
}
```

```ts title="src/index.ts"
import type { Pet } from "./api/pet.tsp";

const pet: Pet = { name: "Tama" };
```

## Allow it to run

Content mappers run code during compilation, so TypeScript only starts them when you allow it:

- On the command line, pass `--runExternalCode` to `tsc`:

  ```sh
  npx tsc --noEmit --runExternalCode
  ```

- In VS Code, trust the workspace.

## Next steps

- See [examples/basic](https://github.com/kemuridama/typespec-content-mapper/tree/main/examples/basic) for a complete project.
- Look up what each part of TypeSpec becomes in the [type mapping](/typespec-content-mapper/reference/types/).
- Use the types of your API's [operations](/typespec-content-mapper/guides/operations/).
- Map scalars and enums to [your own types](/typespec-content-mapper/guides/custom-types/).

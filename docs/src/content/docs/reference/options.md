---
title: Options
description: All options of the content mapper in tsconfig.json.
---

Set the options in `tsconfig.json`, next to the name of the package. All of them are optional.

```jsonc title="tsconfig.json"
{
  "contentMappers": [
    {
      "package": "typespec-content-mapper",
      "options": { "entrypoint": "src/api/main.tsp", "declarationKind": "type" },
    },
  ],
}
```

| Option                                      | Values                    | Default       |
| ------------------------------------------- | ------------------------- | ------------- |
| [`entrypoint`](#entrypoint)                 | a path                    | `"main.tsp"`  |
| [`declarationKind`](#declarationkind)       | `"interface"` or `"type"` | `"interface"` |
| [`readonlyProperties`](#readonlyproperties) | `true` or `false`         | `false`       |
| [`readonlyArrays`](#readonlyarrays)         | `true` or `false`         | `false`       |
| [`pathStyle`](#pathstyle)                   | `"braces"` or `"colon"`   | `"braces"`    |

## `entrypoint`

The root of your TypeSpec program, relative to `tsconfig.json`. It has to import every `.tsp` file that
you use, directly or indirectly. TypeScript reports an error for files that it does not reach.

## `declarationKind`

Models and operations are an `interface` by default. With `"type"`, all of them are type aliases.

```ts
// model Dog extends Pet { barks: boolean; }
export interface Dog extends Pet {
  barks: boolean;
} // "interface"
export type Dog = Pet & { barks: boolean }; // "type"
```

Unlike an `interface`, a type alias can be passed to a parameter such as `Record<string, unknown>`.
In both cases, a property that does not fit the one that it overrides is an error.

## `readonlyProperties`

Makes all properties `readonly`, also those of the input and output of operations.

```ts
// model Pet { name: string; }
export interface Pet {
  readonly name: string;
}
```

Types that you set with [`@tsType`](/typespec-content-mapper/guides/custom-types/) stay as they are.

## `readonlyArrays`

Makes all arrays and tuples `readonly`. It is independent of `readonlyProperties`.

```ts
// model Pet { tags: string[]; }
export interface Pet {
  tags: readonly string[];
}
```

Types that you set with [`@tsType`](/typespec-content-mapper/guides/custom-types/) stay as they are.

## `pathStyle`

How the `path` of an [operation](/typespec-content-mapper/guides/operations/) shows its parameters: `"braces"` for `/groups/{id}`,
like the paths of OpenAPI, or `"colon"` for `/groups/:id`, like the routes of Hono and Express.

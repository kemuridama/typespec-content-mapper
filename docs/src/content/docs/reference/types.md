---
title: Type mapping
description: The TypeScript type that each part of TypeSpec becomes.
---

Types describe the JSON representation of your API, so you can use them for the result of `fetch`.
Change some of this with [options](/typespec-content-mapper/reference/options/), and the type of a single scalar,
model, enum, union or property with [`@tsType`](/typespec-content-mapper/guides/custom-types/).

| TypeSpec                                       | TypeScript                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| `model`                                        | `interface`, with `extends` and optional properties                           |
| `...Spread`, `model A is B`                    | the resulting properties                                                      |
| `T[]`, `Record<T>`                             | `T[]`, `{ [key: string]: T }`                                                 |
| `enum`, `union`                                | a union type                                                                  |
| `@discriminated union`                         | a union of `{ kind, value }` envelopes, or as configured                      |
| `scalar`, `alias`                              | a type alias                                                                  |
| numeric types, including `int64` and `decimal` | `number`                                                                      |
| dates, times, `duration`, `bytes`, `url`       | `string`                                                                      |
| a template instance, such as `Page<Pet>`       | written out in place                                                          |
| `op`, `interface`                              | an `interface`, see [Operations](/typespec-content-mapper/guides/operations/) |
| `namespace A { }`                              | `namespace A { }`                                                             |
| `/** */`, `@doc`                               | JSDoc                                                                         |

## Details

- `HttpPart<T>` of `@typespec/http` is the type of its content. `HttpPart<File>` is the global `File`,
  which needs `"dom"` in `lib` or a package such as `@types/node`.
- `@encode` and `@encodedName("application/json", …)` are applied.
- Each `.tsp` file exports the types that it declares. A `namespace X;` at the top of a file is not
  part of the names.
- Templates are not exported, and neither is an `alias` of an operation, an interface or a namespace.
- Where an `alias` is used, the type that it stands for is written instead of its name.
- Types of libraries such as `@typespec/http` are written out where they are used.
- `@visibility` is ignored: all properties are included.

## Import

Only `import type` works. There are no values to import at run time, not even for an `enum`.

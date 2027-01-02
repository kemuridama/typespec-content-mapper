---
title: Type mapping
description: The TypeScript type that each part of TypeSpec becomes.
---

Types describe the JSON representation of your API, so you can use them for the result of `fetch`.
Change some of this with [options](/reference/options/), and the type of a single scalar,
model, enum, union or property with [`@tsType`](/guides/custom-types/).

| TypeSpec                                       | TypeScript                                               |
| ---------------------------------------------- | -------------------------------------------------------- |
| `model`                                        | `interface`, with `extends` and optional properties      |
| `...Spread`, `model A is B`                    | the resulting properties                                 |
| `T[]`, `Record<T>`                             | `T[]`, `{ [key: string]: T }`                            |
| `enum`, `union`                                | a union type                                             |
| `@discriminated union`                         | a union of `{ kind, value }` envelopes, or as configured |
| `@discriminator model`                         | a union, see [Discriminators](#discriminators)           |
| `scalar`, `alias`                              | a type alias                                             |
| numeric types, including `int64` and `decimal` | `number`                                                 |
| dates, times, `duration`, `bytes`, `url`       | `string`                                                 |
| a template instance, such as `Page<Pet>`       | written out in place                                     |
| `op`, `interface`                              | an `interface`, see [Operations](/guides/operations/)    |
| `namespace A { }`                              | `namespace A { }`                                        |
| `/** */`, `@doc`                               | JSDoc                                                    |
| `#deprecated`                                  | `@deprecated` in JSDoc, but not for members of an `enum` |

## Details

- `HttpPart<T>` of `@typespec/http` is the type of its content. `HttpPart<File>` is the global `File`,
  which needs `"dom"` in `lib` or a package such as `@types/node`.
- `@encode` and `@encodedName("application/json", …)` are applied.
- Each `.tsp` file exports the types that it declares. A `namespace X;` at the top of a file is not
  part of the names.
- `int64`, `uint64` and `decimal` are a `number`, as in the JSON that most APIs send. `JSON.parse` rounds integers
  beyond `Number.MAX_SAFE_INTEGER`. If yours can be that large, send them as a string with
  `@encode(string)`, which makes the type a `string` too.
- Characters that TypeScript does not allow in a name become `_`, so `` `a-b` `` is `a_b`. If the file also
  declares `a_b`, that one keeps its name and the other one is `a_b_`.
- Templates are not exported, and neither is an `alias` of an operation, an interface or a namespace.
- Where an `alias` is used, the type that it stands for is written instead of its name.
- Types of libraries such as `@typespec/http` are written out where they are used.
- `@visibility` applies to operations, see [Visibility](/guides/operations/#visibility). The model itself has all
  properties.

## Discriminators

A model with `@discriminator` is a union of the models that extend it, so checking the discriminator
narrows the type:

```typespec
@discriminator("kind")
model Pet {
  kind: string;
  name: string;
}

model Cat extends Pet {
  kind: "cat";
  meow: string;
}

model Dog extends Pet {
  kind: "dog";
  bark: string;
}
```

```ts
export interface PetBase {
  kind: string;
  name: string;
}
export type Pet = Cat | Dog;
export interface Cat extends PetBase {
  kind: "cat";
  meow: string;
}
export interface Dog extends PetBase {
  kind: "dog";
  bark: string;
}
```

- `PetBase` has the properties of the model itself. Extend it when you write an `interface` of your own.
  If the `.tsp` file already declares something with that name, it is `PetBase_`.
- The union only has the models that your program knows. An API that adds one can send a `kind` that is not
  in the type yet.
- A model that no other model extends stays an object type.
- `@tsType` on the model takes precedence.

## Import

Only `import type` works. There are no values to import at run time, not even for an `enum`.

---
title: Zod and Valibot
description: Check that a Zod or Valibot schema matches a type of your .tsp files.
---

This package only gives you types, so it does not validate anything at run time. When you write a
schema for that yourself, TypeScript can check that it matches the type of your `.tsp` file.

This works with every library that implements [Standard Schema](https://standardschema.dev), such as
Zod and Valibot. Install its types:

```sh
npm install --save-dev @standard-schema/spec
```

Then add `satisfies StandardSchemaV1<…>` to the schema:

```typespec
// src/api/main.tsp
model Pet {
  name: string;
  age?: int32;
}
```

```ts
// Zod
import type { StandardSchemaV1 } from "@standard-schema/spec";
import * as z from "zod";
import type { Pet } from "./api/main.tsp";

export const petSchema = z.object({
  name: z.string().min(1),
  age: z.int().optional(),
}) satisfies StandardSchemaV1<Pet>;
```

```ts
// Valibot
import type { StandardSchemaV1 } from "@standard-schema/spec";
import * as v from "valibot";
import type { Pet } from "./api/main.tsp";

export const petSchema = v.object({
  name: v.string(),
  age: v.optional(v.number()),
}) satisfies StandardSchemaV1<Pet>;
```

A property with the wrong type and a missing required property are errors. `satisfies` keeps the type
of the schema, so methods such as `petSchema.extend()` still work.

:::caution[Only types are compared]
Constraints such as `@minLength` are not part of the types. Repeat them in the schema, as `min(1)`
does above.
:::

## Find every missing property

A schema without the optional `age`, or with a property that `Pet` does not have, still fits the type.
To get an error for those too, also check the names of the properties:

```ts
// Zod
export const petSchema = z.object({
  name: z.string().min(1),
  age: z.int().optional(),
} satisfies Record<keyof Pet, z.ZodType>) satisfies StandardSchemaV1<Pet>;
```

With Valibot, use `v.GenericSchema` instead of `z.ZodType`. This only looks at the properties of `Pet`
itself, not at those of objects inside of it.

## Schemas that convert values

`StandardSchemaV1<Pet>` compares both what the schema accepts and what it returns. When the schema
converts its input, such as a query parameter from a string to a number, only compare the result:

```ts
export const petSchema = z.object({
  name: z.string(),
  age: z.coerce.number().optional(),
}) satisfies StandardSchemaV1<unknown, Pet>;
```

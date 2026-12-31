---
title: Custom types
description: Replace the type of a scalar, model, enum, union or property with your own.
---

`@tsType` replaces the type of a scalar, model, enum, union or property.

```typespec
import "typespec-content-mapper";
using TypeScript;

// A type of a package
@tsType("Decimal", "decimal.js")
scalar Money extends decimal;

// A type of your own code, relative to this file
@tsType("Brand<string, 'PetId'>", "../lib/brand.ts")
scalar PetId extends string;

// A global type, for a built-in scalar in the whole program
@@tsType(TypeSpec.utcDateTime, "Date");
```

With a second argument, the first name in the type is imported from that module.

:::caution[This only changes the type, not the value]
With the last line above, the result of `fetch` still
contains strings until you convert them to `Date` yourself.
:::

## Branded types

A template saves you from repeating the decorator for every branded type:

```typespec
@tsType("Brand<string, '${Name}'>", "../lib/brand.ts")
scalar Branded<Name extends valueof string> extends string;

scalar PetId extends Branded<"PetId">; // export type PetId = Brand<string, 'PetId'>
scalar UserId extends Branded<"UserId">;
```

An `alias` works too, but it cannot have decorators such as `@format`, and its name is not used in
the types that refer to it.

## Constants

You can map an `enum` to a type that you derive from a constant, and keep using the constant for its values.

```ts
// src/lib/kind.ts
export const Kind = { MEMBER: "member", ADMIN: "admin" } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
```

```typespec
// src/api/user.tsp
@tsType("Kind", "../lib/kind.ts")
enum Kind {
  MEMBER: "member",
  ADMIN: "admin",
}
```

When a value exists on only one side, type checking fails and points at the `enum`. This also works
for a `union` of literals, but not for one that includes `string`, because it accepts any value.

## Missing types

`tsp compile` and the TypeSpec extension of your editor also report a type or module that does not
exist, at the decorator:

```
src/api/user.tsp:5:9 - error typespec-content-mapper/unresolved-ts-type: '"../lib/kind.ts"' has no exported member named 'Kinds'. Did you mean 'Kind'? (TS2724)
```

When the decorator is on a template, they also show the line that uses the template.

They use the closest `tsconfig.json` above your entry point that has this package in `contentMappers`,
or one that it references. Without such a file, only `tsc` checks the types. In an editor, a change to
a TypeScript file shows up after the next change to a `.tsp` file.

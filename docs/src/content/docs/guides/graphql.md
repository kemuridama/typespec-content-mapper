---
title: GraphQL
description: Types for the queries, mutations and subscriptions of @typespec/graphql.
---

An operation with `@query`, `@mutation` or `@subscription` of `@typespec/graphql` has that as its `kind`,
and its `output` is the type of the field:

```typespec
@query op user(id: string): User | null;
```

```ts
import type { UserInput, UserKind, UserOutput } from "./api/main.tsp";

type Kind = UserKind; // "query"
type Arguments = UserInput; // { id: string }
type Result = UserOutput; // User | null
```

- `output` has all fields, so it fits a resolver. What a client gets depends on the fields that it selects.
- `@visibility` applies as in the schema: input is `Create` and `Update` for mutations, or else `Read` and
  `Query`. Output is `Read`.
- Operations that are only in `@operationFields` have no `kind`, and `@visibility` does not apply to them.
  They are not part of the type of the model either.
- Names and values are those of TypeSpec, although the schema can have others, such as `ADMIN` for an
  `enum` member `admin: "admin"`. An optional property is not `null`, unless you add `| null`.

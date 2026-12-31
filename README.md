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

Set `declarationKind` to `"type"` to get a `type` instead of an `interface`, see
[Interfaces or type aliases](#interfaces-or-type-aliases).

Content mappers run code during compilation, so TypeScript only starts them when you allow it:

- On the command line, pass `--runExternalCode` to `tsc`.
- In VS Code, trust the workspace.

See [examples/basic](./examples/basic) for a complete project.

## Types

Types describe the JSON representation of your API, so you can use them for the result of `fetch`.

| TypeSpec                                       | TypeScript                                               |
| ---------------------------------------------- | -------------------------------------------------------- |
| `model`                                        | `interface`, with `extends` and optional properties      |
| `...Spread`, `model A is B`                    | the resulting properties                                 |
| `T[]`, `Record<T>`                             | `T[]`, `{ [key: string]: T }`                            |
| `enum`, `union`                                | a union type                                             |
| `@discriminated union`                         | a union of `{ kind, value }` envelopes, or as configured |
| `scalar`, `alias`                              | a type alias                                             |
| numeric types, including `int64` and `decimal` | `number`                                                 |
| dates, times, `duration`, `bytes`, `url`       | `string`                                                 |
| a template instance, such as `Page<Pet>`       | written out in place                                     |
| `op`, `interface`                              | an `interface`, see [Operations](#operations)            |
| `namespace A { }`                              | `namespace A { }`                                        |
| `/** */`, `@doc`                               | JSDoc                                                    |
| `#deprecated`                                  | `@deprecated` in JSDoc, but not for members of an `enum` |

- `HttpPart<T>` of `@typespec/http` is the type of its content. `HttpPart<File>` is the global `File`,
  which needs `"dom"` in `lib` or a package such as `@types/node`.
- `@encode` and `@encodedName("application/json", …)` are applied.
- Each `.tsp` file exports the types that it declares. A `namespace X;` at the top of a file is not
  part of the names.
- Templates are not exported, and neither is an `alias` of an operation, an interface or a namespace.
- Where an `alias` is used, the type that it stands for is written instead of its name.
- Types of libraries such as `@typespec/http` are written out where they are used.
- `@visibility` applies to operations, see [Visibility](#visibility). The model itself has all properties.

Only `import type` works. There are no values to import at run time, not even for an `enum`.

### Interfaces or type aliases

Models and operations are an `interface` by default. The `declarationKind` option turns all of them
into type aliases:

```jsonc
"options": { "entrypoint": "src/api/main.tsp", "declarationKind": "type" }
```

```ts
// model Dog extends Pet { barks: boolean; }
export interface Dog extends Pet {
  barks: boolean;
} // "interface"
export type Dog = Pet & { barks: boolean }; // "type"
```

Unlike an `interface`, a type alias can be passed to a parameter such as `Record<string, unknown>`.
In both cases, a property that does not fit the one that it overrides is an error.

### Read-only types

Two options add `readonly`. They are independent of each other, and both are off by default:

```jsonc
"options": { "entrypoint": "src/api/main.tsp", "readonlyProperties": true, "readonlyArrays": true }
```

```ts
// model Pet { name: string; tags: string[]; }
export interface Pet {
  readonly name: string; // "readonlyProperties"
  readonly tags: readonly string[]; // the second one is "readonlyArrays"
}
```

`readonlyProperties` also applies to the input and output of operations, and `readonlyArrays` to
tuples. Types that you set with `@tsType` stay as they are.

### Operations

An `op` has the types of its method, path, input and output, and an `interface` has a member for each of its operations.

```typespec
@route("/pets") op listPets(@query limit?: integer = 20): Pet[];

@route("/groups")
interface Groups {
  @delete delete(@path id: string): void;
}
```

```ts
import type {
  GroupsDeleteInput,
  GroupsDeleteMethod,
  GroupsDeletePath,
  ListPetsInput,
  ListPetsOutput,
  ListPetsParsedInput,
} from "./api/main.tsp";

type Sent = ListPetsInput; // { limit?: number }
type Received = ListPetsParsedInput; // { limit: number }
type GroupId = GroupsDeleteInput["id"];
type Method = GroupsDeleteMethod; // "delete"
type Path = GroupsDeletePath; // "/groups/{id}"
type Result = ListPetsOutput; // { status: 200; body: Pet[] }
```

These names are the interface, the operation and the member in PascalCase. The same types are also
members of `listPets` and `Groups`, as in `Groups["delete"]["input"]`. When a namespace already has a
type with such a name, that type is kept and the member is the only way to get the other one.

- `method` is in lower case. `path` is the whole route with its parameters as in `{id}`, like the paths
  of OpenAPI. It has no query, and nothing of `@server`. Set the option `pathStyle` to `"colon"` to get
  `:id` instead, like the routes of Hono and Express. The default is `"braces"`.
- `input` is what a client sends. It has all parameters together, whether they are in the path, the
  query, a header or the body. The `Content-Type` header is left out.
- `parsedInput` is what a server has once it filled in the default values. This does not reach into nested models.
- A `@body` parameter keeps its name. Spread it, as in `...Pet`, to put its properties next to the others.
- `output` is a union of the responses, each with its `status` and `body`. Responses with a type that is
  marked with `@error` are in `error` instead. The `status` is `number` for a range of status codes and
  for errors without one.
- Responses that declare headers also have `headers`, such as `{ location: string; "x-total"?: number }`,
  with the names in lower case. The values have the type from TypeSpec, although a client receives strings.
- Responses that are a stream also have `stream`, see [Streams](#streams).
- A `null` in the return type, as in `Pet | null`, is a `body` with the status 200.
- `method`, `path` and `error` only exist in programs that import `@typespec/http`. Without it, `output`
  is what the operation returns, as in `Pet[]`. See also [GraphQL](#graphql).
- A `@body` that is a `File` of `@typespec/http` is a `Blob`.

#### Visibility

In programs that import `@typespec/http`, operations only have the properties that `@visibility` allows:

```typespec
model Pet {
  @visibility(Lifecycle.Read) id: string;
  @visibility(Lifecycle.Create) password: string;
  name: string;
}

@post op createPet(@body pet: Pet): void;
@get op listPets(): Pet[];
```

```ts
import type { Pet, PetCreate, PetRead } from "./api/main.tsp";

type All = Pet; // { id: string; password: string; name: string }
type Sent = PetCreate; // { password: string; name: string }, in the input of createPet
type Received = PetRead; // { id: string; name: string }, in the output of listPets
```

- Output is `Read`. Input depends on the method, as in `@typespec/http`: `Create` for POST, `CreateOrUpdate`
  for PUT, `Update` for PATCH, `Delete` for DELETE and `Query` for GET and HEAD. `@parameterVisibility` changes it.
- A model or union only has such a type when an operation uses it that way and it loses a property,
  itself or in a type inside of it. Otherwise operations use `Pet`.
- When the `.tsp` file declares a type with the same name, that type is kept and the properties are
  written out in place.
- They are always a type alias, whatever `declarationKind` is.

#### Streams

Responses that stream their body, such as `SSEStream` of `@typespec/sse` and `JsonlStream` of
`@typespec/http/streams`, have the type of what arrives in `stream`:

```typespec
@events union ChatEvents {
  joined: { name: string },
  message: { text: string },
  @contentType("text/plain") @terminalEvent "[done]",
}

@route("/chat") op chat(): SSEStream<ChatEvents>;
@route("/logs") op logs(): JsonlStream<Log>;
```

```ts
import type { ChatOutput, LogsOutput } from "./api/main.tsp";

type ChatEvent = ChatOutput["stream"];
// | { event: "joined"; data: { name: string } }
// | { event: "message"; data: { text: string } }
// | { event: "message"; data: "[done]" }
type Line = LogsOutput["stream"]; // Log
```

- `stream` is the type of one event or value, not of all of them. `body` is still the `string` that is sent.
- `data` is what you get after parsing it. The events of a union member without a name are `"message"`,
  like in `EventSource`. With `@data` on a property, `data` only has the value of that property.
- Streams in requests only have their `body`.

#### GraphQL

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

#### gRPC

The operations of an interface with `@service` of `@typespec/protobuf` have a `kind`, which is `"unary"`,
`"server_streaming"`, `"client_streaming"` or `"bidi_streaming"`. When they stream, `input` and `output` are
the type of one message:

```typespec
@package({ name: "chat" }) namespace Chat;

model Message { @field(1) id: int64; @field(2) sent_at: WellKnown.Timestamp; }

@Protobuf.service interface Messages {
  @stream(StreamMode.Out) watch(@field(1) room: string): Message;
}
```

```ts
import type { Message, MessagesWatchKind, MessagesWatchOutput } from "./api/main.tsp";

type Kind = MessagesWatchKind; // "server_streaming"
type Event = MessagesWatchOutput; // Message, which is { id: string; sentAt: string }
```

Everything in a namespace with `@package` has the types of the
[JSON representation](https://protobuf.dev/programming-guides/json/) of Protobuf. They are not those of
the classes that a generator such as `protoc-gen-es` creates.

- Names are in lowerCamelCase, and the values of an `enum` are the names of its members. The option
  `enum-value-prefix` of the emitter has no effect on them.
- 64-bit integers, `WellKnown.Timestamp` and `bytes` are a `string`. An `Extern` message of your own is `unknown`.
- Each field of a `oneof` is an optional property.
- By default, Protobuf leaves out fields that have their default value, such as `false`. The types expect
  that the sender includes them, as with `alwaysEmitImplicit` of `@bufbuild/protobuf`.

#### All operations

The entry point also exports all operations of the program as `Operations`, no matter which file they
are in. With it, you can check that an application implements every one of them:

```ts
import type { Operations } from "./api/main.tsp"; // { Groups: Groups; listPets: listPets }
```

- What is in a `namespace` block has a name such as `Operations["Admin.Users"]`. If files that start with
  a `namespace X;` have the same name in them, both get their full name, such as `"X.Users"`.
- Templates and operations of libraries are left out.
- If the entry point declares something called `Operations` itself, it only exports that.

## Use your own TypeScript types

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

**This only changes the type, not the value.** With the last line above, the result of `fetch` still
contains strings until you convert them to `Date` yourself.

### Missing types

`tsp compile` and the TypeSpec extension of your editor also report a type or module that does not
exist, at the decorator:

```
src/api/user.tsp:5:9 - error typespec-content-mapper/unresolved-ts-type: '"../lib/kind.ts"' has no exported member named 'Kinds'. Did you mean 'Kind'? (TS2724)
```

When the decorator is on a template, they also show the line that uses the template.

They use the closest `tsconfig.json` above your entry point that has this package in `contentMappers`,
or one that it references. Without such a file, only `tsc` checks the types. In an editor, a change to
a TypeScript file shows up after the next change to a `.tsp` file.

### Branded types

A template saves you from repeating the decorator for every branded type:

```typespec
@tsType("Brand<string, '${Name}'>", "../lib/brand.ts")
scalar Branded<Name extends valueof string> extends string;

scalar PetId extends Branded<"PetId">; // export type PetId = Brand<string, 'PetId'>
scalar UserId extends Branded<"UserId">;
```

An `alias` works too, but it cannot have decorators such as `@format`, and its name is not used in
the types that refer to it.

### Constants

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

## Bundle with tsdown or Rolldown

To build JavaScript and declaration files together, add the plugin of this package. Without it, the
bundler reads `.tsp` files as JavaScript and fails.

```ts
// tsdown.config.ts
import { defineConfig } from "tsdown";
import { typespec } from "typespec-content-mapper/rolldown";

export default defineConfig({
  entry: "./src/index.ts",
  dts: { tsgo: { runExternalCode: true } },
  plugins: [typespec()],
});
```

## Limitations

- While a `.tsp` file has an error, `tsc` does not report the type errors of your other files, as with
  a syntax error in a `.ts` file. More errors can show up once you fix it.
- Unsaved changes to a `.tsp` file only affect the types of that file. Save it to update the files
  that depend on it.
- Go to definition on a property that is spread from another file leads to the spread.
- Tools that run the type checker themselves without `--runExternalCode` cannot load `.tsp` files.

## Development

```sh
npm ci
npm run format      # oxfmt
npm run lint        # oxlint
npm run typecheck
npm test
```

### Release

1. Run the [Prepare release](https://github.com/kemuridama/typespec-content-mapper/actions/workflows/prepare-release.yml)
   workflow and choose how to raise the version. It opens a pull request.
2. Merge the pull request. This stages the version on npm, and creates the tag and the GitHub release.
3. Approve the staged version on npmjs.com with two-factor authentication. It is public from then on.

Versions get the dist-tag `latest`. Once there is a stable version, prereleases such as `1.1.0-alpha.0`
get `alpha` instead.

## License

[MIT](./LICENSE)

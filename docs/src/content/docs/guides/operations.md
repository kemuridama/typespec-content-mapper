---
title: Operations
description: Use the method, path, input and output of your API operations as types.
---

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
  GroupsDeletePathname,
  ListPetsInput,
  ListPetsOutput,
  ListPetsParsedInput,
} from "./api/main.tsp";

type Sent = ListPetsInput; // { limit?: number }
type Received = ListPetsParsedInput; // { limit: number }
type GroupId = GroupsDeleteInput["id"];
type Method = GroupsDeleteMethod; // "delete"
type Path = GroupsDeletePath; // "/groups/{id}"
type Pathname = GroupsDeletePathname; // `/groups/${string}`
type Result = ListPetsOutput; // { status: 200; body: Pet[] }
```

## Names

These names are the interface, the operation and the member in PascalCase. The same types are also
members of `listPets` and `Groups`, as in `Groups["delete"]["input"]`. When a namespace already has a
type with such a name, that type is kept and the member is the only way to get the other one.

## Members

- `method` is in lower case. `path` is the whole route with its parameters as in `{id}`, like the paths
  of OpenAPI. It has no query, and nothing of `@server`. Set the option [`pathStyle`](/reference/options/#pathstyle) to `"colon"` to get
  `:id` instead, like the routes of Hono and Express. The default is `"braces"`.
- `pathname` is the path of actual requests, see [Pathnames](#pathnames).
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
- `method`, `path`, `pathname` and `error` only exist in programs that import `@typespec/http`. Without it, `output`
  is what the operation returns, as in `Pet[]`. See also [GraphQL](/guides/graphql/) and [gRPC](/guides/grpc/).
- A `@body` that is a `File` of `@typespec/http` is a `Blob`.

## Pathnames

`pathname` is a template literal type with the types of the path parameters. Use it to check the paths
that you pass to the likes of `fetch`:

```typespec
@route("/pets") interface Pets {
  @get read(@path id: int32): Pet;
}
```

```ts
import type { PetsReadPathname } from "./api/main.tsp";

const request = (pathname: PetsReadPathname) => fetch(`https://example.com${pathname}`);

request("/pets/1");
request("/pets/tama"); // error
```

| Parameter                                            | `pathname`                         |
| ---------------------------------------------------- | ---------------------------------- |
| `id: int32`                                          | `` `/pets/${number}` ``            |
| `id: string`                                         | `` `/pets/${string}` ``            |
| `format: "json" \| "xml"`, or an enum                | `"/pets/json" \| "/pets/xml"`      |
| `id?: int32`                                         | `` "/pets" \| `/pets/${number}` `` |
| `id: PetId`, a [branded type](/guides/custom-types/) | `` `/pets/${PetId}` ``             |
| an array, or a type such as `Date` of `@tsType`      | `` `/pets/${string}` ``            |

`${string}` also accepts a `/`, so `"/pets/1/toys"` is a valid `` `/pets/${string}` ``. The values of
enums and literals are written as they are, without percent-encoding.

## Visibility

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
- They are always a type alias, whatever [`declarationKind`](/reference/options/#declarationkind) is.

## Merge patches

`MergePatchUpdate<T>` of `@typespec/http` only has the properties to change, so all of them are optional.
Those that are optional in `T` can also be `null`, which removes them:

```typespec
model Pet {
  @visibility(Lifecycle.Read) id: string;
  name: string;
  tag?: string;
  owner: Owner;
}

@patch op updatePet(@body pet: MergePatchUpdate<Pet>): Pet;
```

```ts
import type { UpdatePetInput } from "./api/main.tsp";

const pet: UpdatePetInput["pet"] = { tag: null, owner: { phone: "123" } };
```

- This also applies to the models inside of it, but not to those in arrays, which are replaced as a whole.
- A model with `@discriminator` only has its own properties, and not those of the models that extend it.
- For a name of its own, declare `alias PetPatch = MergePatchUpdate<Pet>;`.
- With `@patch(#{ implicitOptionality: true })`, which TypeSpec deprecated, everything in the body is
  optional as well, but not `null`.

## Streams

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

## All operations

The entry point also exports all operations of the program as `Operations`, no matter which file they
are in. With it, you can check that an application implements every one of them:

```ts
import type { Operations } from "./api/main.tsp"; // { Groups: Groups; listPets: listPets }
```

- What is in a `namespace` block has a name such as `Operations["Admin.Users"]`. If files that start with
  a `namespace X;` have the same name in them, both get their full name, such as `"X.Users"`.
- Templates and operations of libraries are left out.
- If the entry point declares something called `Operations` itself, it only exports that.

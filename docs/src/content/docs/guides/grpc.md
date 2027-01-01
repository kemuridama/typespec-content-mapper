---
title: gRPC
description: Types for the services and messages of @typespec/protobuf.
---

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

## JSON types

Everything in a namespace with `@package` has the types of the
[JSON representation](https://protobuf.dev/programming-guides/json/) of Protobuf. They are not those of
the classes that a generator such as `protoc-gen-es` creates.

- Names are in lowerCamelCase, and the values of an `enum` are the names of its members. The option
  `enum-value-prefix` of the emitter has no effect on them.
- 64-bit integers, `WellKnown.Timestamp` and `bytes` are a `string`. An `Extern` message of your own is `unknown`.
- Each field of a `oneof` is an optional property.
- By default, Protobuf leaves out fields that have their default value, such as `false`. The types expect
  that the sender includes them, as with `alwaysEmitImplicit` of `@bufbuild/protobuf`.

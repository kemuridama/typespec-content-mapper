import type {
  Model,
  ModelProperty,
  Namespace,
  Operation,
  Type,
  Union,
  UnionVariant,
} from "@typespec/compiler";
import { libraryDecorator } from "./library.ts";

const PROTOBUF = "TypeSpec.Protobuf";

const ANY = `{ "@type": string; [key: string]: unknown }`;

/** Messages that have a JSON representation of their own, or that Google declares. */
const MESSAGES = new Map([
  ["google.protobuf.Any", ANY],
  ["google.protobuf.Duration", "string"],
  ["google.protobuf.Empty", "{}"],
  ["google.protobuf.FieldMask", "string"],
  ["google.protobuf.Struct", "{ [key: string]: unknown }"],
  ["google.protobuf.Timestamp", "string"],
  ["google.type.LatLng", "{ latitude: number; longitude: number }"],
]);

/** The names that `@connectrpc/connect` and `@bufbuild/protobuf` also use, by `StreamMode`. */
const METHOD_KINDS = new Map([
  ["Duplex", "bidi_streaming"],
  ["In", "client_streaming"],
  ["Out", "server_streaming"],
]);

/** Integers that JSON has as strings, because a JavaScript number cannot hold all of them. */
export const LONG_INTEGERS: ReadonlySet<string> = new Set(["int64", "uint64"]);

/** Whether `namespace` is in a `@package`, so that its types are Protobuf messages. */
export const isInPackage = (namespace: Namespace | undefined): boolean => {
  for (let current = namespace; current; current = current.namespace) {
    if (libraryDecorator(current, PROTOBUF, ["package"])) return true;
  }
  return false;
};

/** What streams in a method of a Protobuf service, or `undefined` for any other operation. */
export const methodKind = (operation: Operation): string | undefined => {
  const service = operation.interface;
  if (!service || !libraryDecorator(service, PROTOBUF, ["service"])) return undefined;
  const mode = libraryDecorator(operation, PROTOBUF, ["stream"])?.args[0]?.value;
  const name = mode && "kind" in mode && mode.kind === "EnumMember" ? mode.name : "None";
  return METHOD_KINDS.get(name) ?? "unary";
};

/** The type of a message that a `.proto` file declares, if `model` stands for one. */
export const externalMessage = (model: Model): string | undefined => {
  const extern = libraryDecorator(model, `${PROTOBUF}.Private`, ["externRef"]);
  if (!extern) return undefined;
  const name = extern.args[1]?.value;
  const text = name && "kind" in name && name.kind === "String" && MESSAGES.get(name.value);
  return text || "unknown";
};

const isField = (type: ModelProperty | UnionVariant): boolean =>
  libraryDecorator(type, PROTOBUF, ["field"]) !== undefined;

/** Whether `type` is a `oneof`, which has a field for each of its variants. */
export const isOneof = (type: Type): type is Union =>
  type.kind === "Union" && type.variants.size > 0 && [...type.variants.values()].every(isField);

/** The variants that are fields of the message itself, instead of `property`. */
export const inlineOneof = (property: ModelProperty): UnionVariant[] | undefined =>
  isOneof(property.type) && !isField(property) ? [...property.type.variants.values()] : undefined;

/** The JSON name of a field, like `protoc` makes it: `userId` for `user_id`. */
export const jsonName = (field: string): string =>
  field.replaceAll(/_+(.?)/g, (_, next: string) => next.toUpperCase());

export type Role = "ROLE_UNSPECIFIED" | "ADMIN";
export type RoomId = string;
export type Big = string;
/** One of them. */
export type Content = { plainText?: string; image?: string };
/**
 * A model that represents an external Protobuf reference. This type can be used to import and utilize Protobuf
 * declarations that are not declared in TypeSpec within TypeSpec sources. When the emitter encounters an `Extern`, it
 * will insert an `import` statement for the corresponding `Path` and refer to the type by `Name`.
 *
 * #### Usage
 *
 * If you have a file called `test.proto` that declares a package named `test` and a message named `Widget`, you can
 * use the `Extern` type to declare a model in TypeSpec that refers to your external definition of `test.Widget`. See
 * the example below.
 *
 * When the TypeSpec definition of `Widget` is encountered, the Protobuf emitter will represent it as a reference to
 * `test.Widget` and insert an import for it, rather than attempt to convert the model to an equivalent message.
 */
export type Widget = unknown;
export interface Message {
  id: string;
  sentAt: string;
  role: Role;
  /** Plain. */
  plainText?: string;
  image?: string;
  wrapped: Content;
  counts: { [key: string]: string };
  rooms: RoomId[];
  small: number;
  any: { "@type": string; [key: string]: unknown };
  reply?: Message;
  widget: Widget;
}

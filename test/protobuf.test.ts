import { expect, test } from "vitest";
import { renderFiles } from "./render.ts";

const imports = `
  import "@typespec/protobuf";
  import "typespec-content-mapper";
  using Protobuf;
  using TypeScript;
`;

const render = async (text: string, files: Record<string, string> = {}) =>
  (await renderFiles({ "main.tsp": `${imports}${text}`, ...files }))
    .replace(/\/\*\* All operations of the program[^]*?\n\}\n/, "")
    .split("\n")
    .filter((line) => !/^export type .*\["/.test(line))
    .join("\n");

test("messages have their JSON representation", async () => {
  expect(
    await render(`
      @package({ name: "chat" }) namespace Chat;
      enum Role { ROLE_UNSPECIFIED: 0, ADMIN: 1 }
      scalar RoomId extends fixed64;
      alias Big = uint64;
      /** One of them. */
      union Content {
        /** Plain. */ @field(4) plain_text: string,
        @field(5) image: bytes,
      }
      model Widget is Extern<"widget.proto", "test.Widget">;
      model Message {
        @field(1) id: int64;
        @field(2) sent_at: WellKnown.Timestamp;
        @field(3) role: Role;
        content?: Content;
        @field(6) wrapped: Content;
        @field(7) counts: Map<string, sint64>;
        @field(8) rooms: RoomId[];
        @field(9) small: int32;
        @field(10) any: WellKnown.Any;
        @field(11) reply?: Message;
        @field(12) widget: Widget;
      }
    `),
  ).toMatchInlineSnapshot(`
    "export type Role = "ROLE_UNSPECIFIED" | "ADMIN";
    export type RoomId = string;
    export type Big = string;
    /** One of them. */
    export type Content = { plainText?: string; image?: string };
    /**
     * A model that represents an external Protobuf reference. This type can be used to import and utilize Protobuf
     * declarations that are not declared in TypeSpec within TypeSpec sources. When the emitter encounters an \`Extern\`, it
     * will insert an \`import\` statement for the corresponding \`Path\` and refer to the type by \`Name\`.
     *
     * #### Usage
     *
     * If you have a file called \`test.proto\` that declares a package named \`test\` and a message named \`Widget\`, you can
     * use the \`Extern\` type to declare a model in TypeSpec that refers to your external definition of \`test.Widget\`. See
     * the example below.
     *
     * When the TypeSpec definition of \`Widget\` is encountered, the Protobuf emitter will represent it as a reference to
     * \`test.Widget\` and insert an import for it, rather than attempt to convert the model to an equivalent message.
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
    "
  `);
});

test("methods have a kind and the type of one message", async () => {
  expect(
    await render(`
      @package namespace Chat {
        model Request { @field(1) user_id: int64; }
        model Response { @field(1) ok: boolean; }
        @Protobuf.service interface Messages {
          get(...Request): Response;
          @stream(StreamMode.Out) watch(...Request): Response;
          @stream(StreamMode.In) upload(@field(1) part_name: string): void;
          @stream(StreamMode.Duplex) talk(...Request): WellKnown.Empty;
        }
      }
    `),
  ).toMatchInlineSnapshot(`
    "export namespace Chat {
      export interface Request {
        userId: string;
      }
      export interface Response {
        ok: boolean;
      }
      export interface Messages {
        get: {
          kind: "unary";
          input: {
            userId: string;
          };
          parsedInput: Messages["get"]["input"];
          output: Response;
        };
        watch: {
          kind: "server_streaming";
          input: {
            userId: string;
          };
          parsedInput: Messages["watch"]["input"];
          output: Response;
        };
        upload: {
          kind: "client_streaming";
          input: {
            partName: string;
          };
          parsedInput: Messages["upload"]["input"];
          output: {};
        };
        talk: {
          kind: "bidi_streaming";
          input: {
            userId: string;
          };
          parsedInput: Messages["talk"]["input"];
          output: {};
        };
      }
      export type MessagesGetKind = Messages["get"]["kind"];
      export type MessagesGetInput = Messages["get"]["input"];
      export type MessagesGetParsedInput = Messages["get"]["parsedInput"];
      export type MessagesGetOutput = Messages["get"]["output"];
      export type MessagesWatchKind = Messages["watch"]["kind"];
      export type MessagesWatchInput = Messages["watch"]["input"];
      export type MessagesWatchParsedInput = Messages["watch"]["parsedInput"];
      export type MessagesWatchOutput = Messages["watch"]["output"];
      export type MessagesUploadKind = Messages["upload"]["kind"];
      export type MessagesUploadInput = Messages["upload"]["input"];
      export type MessagesUploadParsedInput = Messages["upload"]["parsedInput"];
      export type MessagesUploadOutput = Messages["upload"]["output"];
      export type MessagesTalkKind = Messages["talk"]["kind"];
      export type MessagesTalkInput = Messages["talk"]["input"];
      export type MessagesTalkParsedInput = Messages["talk"]["parsedInput"];
      export type MessagesTalkOutput = Messages["talk"]["output"];
    }
    "
  `);
});

test("types outside of a package do not change", async () => {
  expect(
    await render(`
      model Page { next_id: int64; at: WellKnown.Timestamp; }
      @package namespace Chat.V1 {
        namespace Inner { model Message { @field(1) next_id: int64; } }
      }
      @package namespace Mapped {
        @tsType("Role", "./role.ts") enum Role { ADMIN: 0 }
      }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Page {
      next_id: number;
      at: string;
    }
    export namespace Chat {
      export namespace V1 {
        export namespace Inner {
          export interface Message {
            nextId: string;
          }
        }
      }
    }
    export namespace Mapped {
      export type Role = Role$1;
    }
    type Subset<A extends B, B> = A;
    type Check = Subset<"ADMIN", \`\${Role$1}\`>;
    type Check$1 = Subset<\`\${Role$1}\`, "ADMIN">;
    import type { Role as Role$1 } from "./role.ts";
    "
  `);
});

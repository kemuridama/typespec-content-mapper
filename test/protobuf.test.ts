import { expect, test } from "vitest";
import { renderFixture, renderText, withoutOperationAliases } from "./render.ts";

test("messages have their JSON representation", async () => {
  await expect(
    withoutOperationAliases(await renderFixture("protobuf-messages")),
  ).toMatchFileSnapshot("fixtures/protobuf-messages/main.output.ts");
});

test("methods have a kind and the type of one message", async () => {
  await expect(
    withoutOperationAliases(await renderFixture("protobuf-methods")),
  ).toMatchFileSnapshot("fixtures/protobuf-methods/main.output.ts");
});

test("types outside of a package do not change", async () => {
  expect(
    withoutOperationAliases(
      await renderText(`
      import "@typespec/protobuf";
      import "typespec-content-mapper";
      using Protobuf;
      using TypeScript;
      model Page { next_id: int64; at: WellKnown.Timestamp; }
      @package namespace Chat.V1 {
        namespace Inner { model Message { @field(1) next_id: int64; } }
      }
      @package namespace Mapped {
        @tsType("Role", "./role.ts") enum Role { ADMIN: 0 }
      }
    `),
    ),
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

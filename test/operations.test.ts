import { expect, test } from "vitest";
import { createFixture } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";
import { renderFiles, renderText } from "./render.ts";

test("operations have the type of their input", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      using Http;
      scalar PetId extends string;
      model Pet { name: string; }
      /** Changes a pet. */
      @route("/a") @put op updatePet(
        /** Which one. */
        @path id: PetId,
        @query dryRun?: boolean = false,
        @query(#{ name: "page-size" }) pageSize?: int32,
        @header ifMatch?: string,
        @header contentType: "application/json",
        ...Pet,
      ): void;
      @route("/b/{id}") @post op whole(@path id: PetId, @body pet: Pet): void;
      @route("/c") @put op uploadFile(@body file: File): void;
      @route("/d") @get op delete(): void;
    `),
  ).toMatchInlineSnapshot(`
    "export type PetId = string;
    export interface Pet {
      name: string;
    }
    /** Changes a pet. */
    export interface updatePet {
      input: {
        /** Which one. */
        id: PetId;
        dryRun?: boolean;
        pageSize?: number;
        ifMatch?: string;
        name: string;
      };
      parsed: updatePet["input"] & {
        dryRun: boolean;
      };
    }
    export interface whole {
      input: {
        id: PetId;
        pet: Pet;
      };
      parsed: whole["input"];
    }
    export interface uploadFile {
      input: {
        file: Blob;
      };
      parsed: uploadFile["input"];
    }
    export interface delete_ {
      input: {};
      parsed: delete_["input"];
    }
    "
  `);
});

test("interfaces have a member for each operation", async () => {
  expect(
    await renderFiles({
      "main.tsp": `
        import "./base.tsp";
        op template<T>(value: T): void;
        interface Template<T> { get(value: T): void; }
        namespace Admin {
          model User { id: string; }
          /** All about users. */
          interface Users extends Base, Template<User> {
            /** Removes a user. */
            delete(id: string): void;
            \`with-dash\`(...Record<int32>): void;
            generic<T>(value: T): void;
          }
          op ping is template<User>;
        }
      `,
      "base.tsp": `interface Base { list(limit?: int32 = 10): void; }`,
    }),
  ).toMatchInlineSnapshot(`
    "export namespace Admin {
      export interface User {
        id: string;
      }
      /** All about users. */
      export interface Users {
        list: {
          input: {
            limit?: number;
          };
          parsed: Users["list"]["input"] & {
            limit: number;
          };
        };
        get: {
          input: {
            value: User;
          };
          parsed: Users["get"]["input"];
        };
        /** Removes a user. */
        delete: {
          input: {
            id: string;
          };
          parsed: Users["delete"]["input"];
        };
        "with-dash": {
          input: {
            [key: string]: number;
          };
          parsed: Users["with-dash"]["input"];
        };
      }
      export interface ping {
        input: {
          value: User;
        };
        parsed: ping["input"];
      }
    }
    "
  `);
});

test("types of operations are checked", async () => {
  const project = createFixture({
    "src/main.tsp": `op listPets(limit?: int32 = 20): void;`,
    "src/index.ts": `
      import type { listPets } from "./main.tsp";
      export const sent: listPets["input"] = {};
      export const parsed: listPets["parsed"] = {};
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

const editorFiles = {
  "src/main.tsp": `
    interface Pets {
      list(limit?: int32 = 20): void;
    }
  `,
  "src/index.ts": `
    import type { Pets } from "./main.tsp";
    export const sent = (input: Pets["list"]["input"]) => input.limit;
    export const parsed = (value: Pets["list"]["parsed"]) => value.limit;
  `,
};

test("editors find operations and their parameters", async () => {
  const server = await LanguageServer.start(createFixture(editorFiles).dir);
  for (const file of Object.keys(editorFiles)) server.open(file);
  const definition = (text: string) => server.definition("src/index.ts", text);
  expect(await definition('Pets["|list"]["input"]')).toEqual(["src/main.tsp:3: list"]);
  expect(await definition("input.|limit")).toEqual(["src/main.tsp:3: limit"]);
  expect(await definition("value.|limit")).toEqual(["src/main.tsp:3: limit"]);
  const renamed = Object.fromEntries(
    Object.entries(editorFiles).map(([name, text]) => [name, text.replaceAll("limit", "count")]),
  );
  expect(await server.rename("src/index.ts", "input.|limit", "count")).toEqual(renamed);
  expect(await server.rename("src/index.ts", "value.|limit", "count")).toEqual(renamed);
  expect(await server.rename("src/main.tsp", "|limit", "count")).toEqual(renamed);
});

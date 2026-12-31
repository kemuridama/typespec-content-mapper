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
      output: { status: 204; body: undefined };
      error: never;
    }
    export interface whole {
      input: {
        id: PetId;
        pet: Pet;
      };
      parsed: whole["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export interface uploadFile {
      input: {
        file: Blob;
      };
      parsed: uploadFile["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export interface delete_ {
      input: {};
      parsed: delete_["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    "
  `);
});

test("operations have the types of their responses", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      using Http;
      model Pet { name: string; }
      @error model NotFound { @statusCode _: 404; message: string; }
      @error model Failure { code: int32; }
      @route("/a") @post op create(): { @statusCode _: 201; @header etag: string; @body pet: Pet } | NotFound | Failure;
      @route("/b") op either(): { @statusCode _: 200 | 202; @body pet: Pet } | NoContentResponse;
      @route("/c") op wrapped(): Pet | { @statusCode _: 409; @body error: Failure };
      @route("/d") op ranged(): { @minValue(500) @maxValue(599) @statusCode _: int32; note: string };
      @route("/e") op list(): Pet[];
      @route("/f") op download(): File;
      @route("/g") op unmarked(): { @statusCode _: 400; reason: string };
      @route("/h") interface Pets { remove(): void; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      name: string;
    }
    export interface NotFound {
      _: 404;
      message: string;
    }
    export interface Failure {
      code: number;
    }
    export interface create {
      input: {};
      parsed: create["input"];
      output: { status: 201; body: Pet };
      error: { status: 404; body: { message: string } } | { status: number; body: Failure };
    }
    export interface either {
      input: {};
      parsed: either["input"];
      output: { status: 200; body: Pet } | { status: 202; body: Pet } | { status: 204; body: undefined };
      error: never;
    }
    export interface wrapped {
      input: {};
      parsed: wrapped["input"];
      output: { status: 200; body: Pet };
      error: { status: 409; body: Failure };
    }
    export interface ranged {
      input: {};
      parsed: ranged["input"];
      output: { status: number; body: { note: string } };
      error: never;
    }
    export interface list {
      input: {};
      parsed: list["input"];
      output: { status: 200; body: Pet[] };
      error: never;
    }
    export interface download {
      input: {};
      parsed: download["input"];
      output: { status: 200; body: Blob };
      error: never;
    }
    export interface unmarked {
      input: {};
      parsed: unmarked["input"];
      output: { status: 400; body: { reason: string } };
      error: never;
    }
    export interface Pets {
      remove: {
        input: {};
        parsed: Pets["remove"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
    }
    "
  `);
});

test("responses keep null", async () => {
  const text = await renderText(`
    import "@typespec/http";
    using Http;
    model Pet { name: string; }
    @error model Failure { code: int32; }
    union MaybePet { Pet, null }
    @route("/a") op one(): Pet | null;
    @route("/b") op named(): MaybePet | Failure;
    @route("/c") op several(): Pet | string | null;
    @route("/d") op explicit(): { @body pet: Pet | null } | null;
    @route("/e") op created(): { @statusCode _: 201; @body pet: Pet } | null;
    @route("/f") op file(): File | null;
    @route("/g") op only(): null;
    @route("/h") op list(): (Pet | null)[];
  `);
  expect(
    text.match(/(?<=interface )[a-z]\w*|(?<=output: ).*|(?<=error: ).*/g),
  ).toMatchInlineSnapshot(`
    [
      "one",
      "{ status: 200; body: Pet | null };",
      "never;",
      "named",
      "{ status: 200; body: Pet | null };",
      "{ status: number; body: Failure };",
      "several",
      "{ status: 200; body: Pet | string | null };",
      "never;",
      "explicit",
      "{ status: 200; body: Pet | null };",
      "never;",
      "created",
      "{ status: 201; body: Pet } | { status: 200; body: null };",
      "never;",
      "file",
      "{ status: 200; body: Blob | null };",
      "never;",
      "only",
      "{ status: 200; body: null };",
      "never;",
      "list",
      "{ status: 200; body: (Pet | null)[] };",
      "never;",
    ]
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

test("a route that returns another status is an error", async () => {
  const project = createFixture({
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      model Pet { name: string; }
      op createPet(name: string): { @statusCode _: 201; @body pet: Pet };
    `,
    "src/index.ts": `
      import type { createPet } from "./main.tsp";
      export const right = (): createPet["output"] => ({ status: 201, body: { name: "" } });
      export const wrong = (): createPet["output"] => ({ status: 200, body: { name: "" } });
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

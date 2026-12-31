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
      parsedInput: updatePet["input"] & {
        dryRun: boolean;
      };
      output: { status: 204; body: undefined };
      error: never;
    }
    export type UpdatePetInput = updatePet["input"];
    export type UpdatePetParsedInput = updatePet["parsedInput"];
    export type UpdatePetOutput = updatePet["output"];
    export type UpdatePetError = updatePet["error"];
    export interface whole {
      input: {
        id: PetId;
        pet: Pet;
      };
      parsedInput: whole["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type WholeInput = whole["input"];
    export type WholeParsedInput = whole["parsedInput"];
    export type WholeOutput = whole["output"];
    export type WholeError = whole["error"];
    export interface uploadFile {
      input: {
        file: Blob;
      };
      parsedInput: uploadFile["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type UploadFileInput = uploadFile["input"];
    export type UploadFileParsedInput = uploadFile["parsedInput"];
    export type UploadFileOutput = uploadFile["output"];
    export type UploadFileError = uploadFile["error"];
    export interface delete_ {
      input: {};
      parsedInput: delete_["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type DeleteInput = delete_["input"];
    export type DeleteParsedInput = delete_["parsedInput"];
    export type DeleteOutput = delete_["output"];
    export type DeleteError = delete_["error"];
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
      parsedInput: create["input"];
      output: { status: 201; body: Pet };
      error: { status: 404; body: { message: string } } | { status: number; body: Failure };
    }
    export type CreateInput = create["input"];
    export type CreateParsedInput = create["parsedInput"];
    export type CreateOutput = create["output"];
    export type CreateError = create["error"];
    export interface either {
      input: {};
      parsedInput: either["input"];
      output: { status: 200; body: Pet } | { status: 202; body: Pet } | { status: 204; body: undefined };
      error: never;
    }
    export type EitherInput = either["input"];
    export type EitherParsedInput = either["parsedInput"];
    export type EitherOutput = either["output"];
    export type EitherError = either["error"];
    export interface wrapped {
      input: {};
      parsedInput: wrapped["input"];
      output: { status: 200; body: Pet };
      error: { status: 409; body: Failure };
    }
    export type WrappedInput = wrapped["input"];
    export type WrappedParsedInput = wrapped["parsedInput"];
    export type WrappedOutput = wrapped["output"];
    export type WrappedError = wrapped["error"];
    export interface ranged {
      input: {};
      parsedInput: ranged["input"];
      output: { status: number; body: { note: string } };
      error: never;
    }
    export type RangedInput = ranged["input"];
    export type RangedParsedInput = ranged["parsedInput"];
    export type RangedOutput = ranged["output"];
    export type RangedError = ranged["error"];
    export interface list {
      input: {};
      parsedInput: list["input"];
      output: { status: 200; body: Pet[] };
      error: never;
    }
    export type ListInput = list["input"];
    export type ListParsedInput = list["parsedInput"];
    export type ListOutput = list["output"];
    export type ListError = list["error"];
    export interface download {
      input: {};
      parsedInput: download["input"];
      output: { status: 200; body: Blob };
      error: never;
    }
    export type DownloadInput = download["input"];
    export type DownloadParsedInput = download["parsedInput"];
    export type DownloadOutput = download["output"];
    export type DownloadError = download["error"];
    export interface unmarked {
      input: {};
      parsedInput: unmarked["input"];
      output: { status: 400; body: { reason: string } };
      error: never;
    }
    export type UnmarkedInput = unmarked["input"];
    export type UnmarkedParsedInput = unmarked["parsedInput"];
    export type UnmarkedOutput = unmarked["output"];
    export type UnmarkedError = unmarked["error"];
    export interface Pets {
      remove: {
        input: {};
        parsedInput: Pets["remove"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
    }
    export type PetsRemoveInput = Pets["remove"]["input"];
    export type PetsRemoveParsedInput = Pets["remove"]["parsedInput"];
    export type PetsRemoveOutput = Pets["remove"]["output"];
    export type PetsRemoveError = Pets["remove"]["error"];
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
  expect(text.match(/(?<=interface )[a-z]\w*|(?<=output: ).*|(?<=error: ).*/g))
    .toMatchInlineSnapshot(`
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
          parsedInput: Users["list"]["input"] & {
            limit: number;
          };
        };
        get: {
          input: {
            value: User;
          };
          parsedInput: Users["get"]["input"];
        };
        /** Removes a user. */
        delete: {
          input: {
            id: string;
          };
          parsedInput: Users["delete"]["input"];
        };
        "with-dash": {
          input: {
            [key: string]: number;
          };
          parsedInput: Users["with-dash"]["input"];
        };
      }
      export type UsersListInput = Users["list"]["input"];
      export type UsersListParsedInput = Users["list"]["parsedInput"];
      export type UsersGetInput = Users["get"]["input"];
      export type UsersGetParsedInput = Users["get"]["parsedInput"];
      export type UsersDeleteInput = Users["delete"]["input"];
      export type UsersDeleteParsedInput = Users["delete"]["parsedInput"];
      export type UsersWithDashInput = Users["with-dash"]["input"];
      export type UsersWithDashParsedInput = Users["with-dash"]["parsedInput"];
      export interface ping {
        input: {
          value: User;
        };
        parsedInput: ping["input"];
      }
      export type PingInput = ping["input"];
      export type PingParsedInput = ping["parsedInput"];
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
      export const parsed: listPets["parsedInput"] = {};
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
    export const parsed = (value: Pets["list"]["parsedInput"]) => value.limit;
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

test("the types of operations have names of their own", async () => {
  expect(
    await renderFiles({
      "main.tsp": `
        import "@typespec/http"; import "./base.tsp";
        using Http;
        model ListPetsInput { mine: true; }
        model GetInput { outer: true; }
        op listPets(limit?: int32 = 20): void;
        @route("/b") interface \`pet-groups\` extends Base { \`with-dash\`(): void; }
        @route("/c") namespace Admin {
          model User { input: GetInput; other: SaveInput; }
          @route("/d") op get(): void;
          @route("/e") @post op listPets(): void;
        }
        @route("/f") op save(): void;
      `,
      "base.tsp": `
        model SaveInput { id: string; }
        interface Base { @TypeSpec.Http.route("/x") delete(): void; }
      `,
    }),
  ).toMatchInlineSnapshot(`
    "export interface ListPetsInput {
      mine: true;
    }
    export interface GetInput {
      outer: true;
    }
    export interface listPets {
      input: {
        limit?: number;
      };
      parsedInput: listPets["input"] & {
        limit: number;
      };
      output: { status: 204; body: undefined };
      error: never;
    }
    export type ListPetsParsedInput = listPets["parsedInput"];
    export type ListPetsOutput = listPets["output"];
    export type ListPetsError = listPets["error"];
    export interface pet_groups {
      delete: {
        input: {};
        parsedInput: pet_groups["delete"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
      "with-dash": {
        input: {};
        parsedInput: pet_groups["with-dash"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
    }
    export type PetGroupsDeleteInput = pet_groups["delete"]["input"];
    export type PetGroupsDeleteParsedInput = pet_groups["delete"]["parsedInput"];
    export type PetGroupsDeleteOutput = pet_groups["delete"]["output"];
    export type PetGroupsDeleteError = pet_groups["delete"]["error"];
    export type PetGroupsWithDashInput = pet_groups["with-dash"]["input"];
    export type PetGroupsWithDashParsedInput = pet_groups["with-dash"]["parsedInput"];
    export type PetGroupsWithDashOutput = pet_groups["with-dash"]["output"];
    export type PetGroupsWithDashError = pet_groups["with-dash"]["error"];
    export namespace Admin {
      export interface User {
        input: GetInput$1;
        other: SaveInput$1;
      }
      export interface get {
        input: {};
        parsedInput: get["input"];
        output: { status: 204; body: undefined };
        error: never;
      }
      export type GetInput = get["input"];
      export type GetParsedInput = get["parsedInput"];
      export type GetOutput = get["output"];
      export type GetError = get["error"];
      export interface listPets {
        input: {};
        parsedInput: listPets["input"];
        output: { status: 204; body: undefined };
        error: never;
      }
      export type ListPetsInput = listPets["input"];
      export type ListPetsParsedInput = listPets["parsedInput"];
      export type ListPetsOutput = listPets["output"];
      export type ListPetsError = listPets["error"];
    }
    export interface save {
      input: {};
      parsedInput: save["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type SaveInput = save["input"];
    export type SaveParsedInput = save["parsedInput"];
    export type SaveOutput = save["output"];
    export type SaveError = save["error"];
    type GetInput$1 = GetInput;
    import type { SaveInput as SaveInput$1 } from "./base.tsp";
    "
  `);
});

test("names of the types of operations can be imported", async () => {
  const project = createFixture({
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      @error model Failure { code: int32; }
      interface Pets { @post create(@query limit?: int32 = 20): string | Failure; }
    `,
    "src/index.ts": `
      import type {
        PetsCreateError, PetsCreateInput, PetsCreateOutput, PetsCreateParsedInput,
      } from "./main.tsp";
      export const input: PetsCreateInput = {};
      export const limit = (parsed: PetsCreateParsedInput): number => parsed.limit;
      export const body = (output: PetsCreateOutput): string => output.body;
      export const code = (error: PetsCreateError): number => error.body.code;
      export const wrong: PetsCreateParsedInput = {};
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

test("editors follow the names of the types of operations", async () => {
  const files = {
    "src/main.tsp": editorFiles["src/main.tsp"],
    "src/index.ts": `
      import type { PetsListInput, PetsListParsedInput } from "./main.tsp";
      export const sent = (input: PetsListInput) => input.limit;
      export const parsed = (value: PetsListParsedInput) => value.limit;
    `,
  };
  const server = await LanguageServer.start(createFixture(files).dir);
  for (const file of Object.keys(files)) server.open(file);
  expect(await server.definition("src/index.ts", "input: |PetsListInput")).toEqual([
    "src/main.tsp:3: list",
  ]);
  expect(await server.hover("src/index.ts", "input: |PetsListInput")).toContain("limit?: number");
  const renamed = Object.fromEntries(
    Object.entries(files).map(([name, text]) => [name, text.replaceAll("limit", "count")]),
  );
  expect(await server.rename("src/index.ts", "value.|limit", "count")).toEqual(renamed);
  // Renaming the generated name must not change the operation that it comes from.
  const other = await server.rename("src/index.ts", "input: |PetsListInput", "Other");
  expect(other).not.toHaveProperty(["src/main.tsp"]);
  expect(await server.rename("src/main.tsp", "|list(", "other")).toEqual({});
});

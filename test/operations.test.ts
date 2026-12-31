import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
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
      method: "put";
      path: "/a/{id}";
      pathname: \`/a/\${PetId}\`;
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
    export type UpdatePetMethod = updatePet["method"];
    export type UpdatePetPath = updatePet["path"];
    export type UpdatePetPathname = updatePet["pathname"];
    export type UpdatePetInput = updatePet["input"];
    export type UpdatePetParsedInput = updatePet["parsedInput"];
    export type UpdatePetOutput = updatePet["output"];
    export type UpdatePetError = updatePet["error"];
    export interface whole {
      method: "post";
      path: "/b/{id}";
      pathname: \`/b/\${PetId}\`;
      input: {
        id: PetId;
        pet: Pet;
      };
      parsedInput: whole["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type WholeMethod = whole["method"];
    export type WholePath = whole["path"];
    export type WholePathname = whole["pathname"];
    export type WholeInput = whole["input"];
    export type WholeParsedInput = whole["parsedInput"];
    export type WholeOutput = whole["output"];
    export type WholeError = whole["error"];
    export interface uploadFile {
      method: "put";
      path: "/c";
      pathname: "/c";
      input: {
        file: Blob;
      };
      parsedInput: uploadFile["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type UploadFileMethod = uploadFile["method"];
    export type UploadFilePath = uploadFile["path"];
    export type UploadFilePathname = uploadFile["pathname"];
    export type UploadFileInput = uploadFile["input"];
    export type UploadFileParsedInput = uploadFile["parsedInput"];
    export type UploadFileOutput = uploadFile["output"];
    export type UploadFileError = uploadFile["error"];
    export interface delete_ {
      method: "get";
      path: "/d";
      pathname: "/d";
      input: {};
      parsedInput: delete_["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type DeleteMethod = delete_["method"];
    export type DeletePath = delete_["path"];
    export type DeletePathname = delete_["pathname"];
    export type DeleteInput = delete_["input"];
    export type DeleteParsedInput = delete_["parsedInput"];
    export type DeleteOutput = delete_["output"];
    export type DeleteError = delete_["error"];
    /** All operations of the program. */
    export interface Operations {
      updatePet: updatePet;
      whole: whole;
      uploadFile: uploadFile;
      delete: delete_;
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
      method: "post";
      path: "/a";
      pathname: "/a";
      input: {};
      parsedInput: create["input"];
      output: { status: 201; body: Pet; headers: { etag: string } };
      error: { status: 404; body: { message: string } } | { status: number; body: Failure };
    }
    export type CreateMethod = create["method"];
    export type CreatePath = create["path"];
    export type CreatePathname = create["pathname"];
    export type CreateInput = create["input"];
    export type CreateParsedInput = create["parsedInput"];
    export type CreateOutput = create["output"];
    export type CreateError = create["error"];
    export interface either {
      method: "get";
      path: "/b";
      pathname: "/b";
      input: {};
      parsedInput: either["input"];
      output: { status: 200; body: Pet } | { status: 202; body: Pet } | { status: 204; body: undefined };
      error: never;
    }
    export type EitherMethod = either["method"];
    export type EitherPath = either["path"];
    export type EitherPathname = either["pathname"];
    export type EitherInput = either["input"];
    export type EitherParsedInput = either["parsedInput"];
    export type EitherOutput = either["output"];
    export type EitherError = either["error"];
    export interface wrapped {
      method: "get";
      path: "/c";
      pathname: "/c";
      input: {};
      parsedInput: wrapped["input"];
      output: { status: 200; body: Pet };
      error: { status: 409; body: Failure };
    }
    export type WrappedMethod = wrapped["method"];
    export type WrappedPath = wrapped["path"];
    export type WrappedPathname = wrapped["pathname"];
    export type WrappedInput = wrapped["input"];
    export type WrappedParsedInput = wrapped["parsedInput"];
    export type WrappedOutput = wrapped["output"];
    export type WrappedError = wrapped["error"];
    export interface ranged {
      method: "get";
      path: "/d";
      pathname: "/d";
      input: {};
      parsedInput: ranged["input"];
      output: { status: number; body: { note: string } };
      error: never;
    }
    export type RangedMethod = ranged["method"];
    export type RangedPath = ranged["path"];
    export type RangedPathname = ranged["pathname"];
    export type RangedInput = ranged["input"];
    export type RangedParsedInput = ranged["parsedInput"];
    export type RangedOutput = ranged["output"];
    export type RangedError = ranged["error"];
    export interface list {
      method: "get";
      path: "/e";
      pathname: "/e";
      input: {};
      parsedInput: list["input"];
      output: { status: 200; body: Pet[] };
      error: never;
    }
    export type ListMethod = list["method"];
    export type ListPath = list["path"];
    export type ListPathname = list["pathname"];
    export type ListInput = list["input"];
    export type ListParsedInput = list["parsedInput"];
    export type ListOutput = list["output"];
    export type ListError = list["error"];
    export interface download {
      method: "get";
      path: "/f";
      pathname: "/f";
      input: {};
      parsedInput: download["input"];
      output: { status: 200; body: Blob };
      error: never;
    }
    export type DownloadMethod = download["method"];
    export type DownloadPath = download["path"];
    export type DownloadPathname = download["pathname"];
    export type DownloadInput = download["input"];
    export type DownloadParsedInput = download["parsedInput"];
    export type DownloadOutput = download["output"];
    export type DownloadError = download["error"];
    export interface unmarked {
      method: "get";
      path: "/g";
      pathname: "/g";
      input: {};
      parsedInput: unmarked["input"];
      output: { status: 400; body: { reason: string } };
      error: never;
    }
    export type UnmarkedMethod = unmarked["method"];
    export type UnmarkedPath = unmarked["path"];
    export type UnmarkedPathname = unmarked["pathname"];
    export type UnmarkedInput = unmarked["input"];
    export type UnmarkedParsedInput = unmarked["parsedInput"];
    export type UnmarkedOutput = unmarked["output"];
    export type UnmarkedError = unmarked["error"];
    export interface Pets {
      remove: {
        method: "get";
        path: "/h";
        pathname: "/h";
        input: {};
        parsedInput: Pets["remove"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
    }
    export type PetsRemoveMethod = Pets["remove"]["method"];
    export type PetsRemovePath = Pets["remove"]["path"];
    export type PetsRemovePathname = Pets["remove"]["pathname"];
    export type PetsRemoveInput = Pets["remove"]["input"];
    export type PetsRemoveParsedInput = Pets["remove"]["parsedInput"];
    export type PetsRemoveOutput = Pets["remove"]["output"];
    export type PetsRemoveError = Pets["remove"]["error"];
    /** All operations of the program. */
    export interface Operations {
      create: create;
      either: either;
      wrapped: wrapped;
      ranged: ranged;
      list: list;
      download: download;
      unmarked: unmarked;
      Pets: Pets;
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
      "base.tsp": `interface Base { list(limit?: int32 = 10): void; }`,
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
          output: undefined;
        };
        get: {
          input: {
            value: User;
          };
          parsedInput: Users["get"]["input"];
          output: undefined;
        };
        /** Removes a user. */
        delete: {
          input: {
            id: string;
          };
          parsedInput: Users["delete"]["input"];
          output: undefined;
        };
        "with-dash": {
          input: {
            [key: string]: number;
          };
          parsedInput: Users["with-dash"]["input"];
          output: undefined;
        };
      }
      export type UsersListInput = Users["list"]["input"];
      export type UsersListParsedInput = Users["list"]["parsedInput"];
      export type UsersListOutput = Users["list"]["output"];
      export type UsersGetInput = Users["get"]["input"];
      export type UsersGetParsedInput = Users["get"]["parsedInput"];
      export type UsersGetOutput = Users["get"]["output"];
      export type UsersDeleteInput = Users["delete"]["input"];
      export type UsersDeleteParsedInput = Users["delete"]["parsedInput"];
      export type UsersDeleteOutput = Users["delete"]["output"];
      export type UsersWithDashInput = Users["with-dash"]["input"];
      export type UsersWithDashParsedInput = Users["with-dash"]["parsedInput"];
      export type UsersWithDashOutput = Users["with-dash"]["output"];
      export interface ping {
        input: {
          value: User;
        };
        parsedInput: ping["input"];
        output: undefined;
      }
      export type PingInput = ping["input"];
      export type PingParsedInput = ping["parsedInput"];
      export type PingOutput = ping["output"];
    }
    /** All operations of the program. */
    export interface Operations {
      "Admin.Users": Admin.Users;
      "Admin.ping": Admin.ping;
      Base: Base;
    }
    import type { Base } from "./base.tsp";
    "
  `);
});

test("types of operations are checked", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { listPets } from "./main.tsp";
      export const sent: listPets["input"] = {};
      export const parsed: listPets["parsedInput"] = {};
    `,
    "src/main.tsp": `op listPets(limit?: int32 = 20): void;`,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

const editorFiles = {
  "src/index.ts": `
    import type { Pets } from "./main.tsp";
    export const sent = (input: Pets["list"]["input"]) => input.limit;
    export const parsed = (value: Pets["list"]["parsedInput"]) => value.limit;
  `,
  "src/main.tsp": `
    interface Pets {
      list(limit?: int32 = 20): void;
    }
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
    "src/index.ts": `
      import type { createPet } from "./main.tsp";
      export const right = (): createPet["output"] => ({ status: 201, body: { name: "" } });
      export const wrong = (): createPet["output"] => ({ status: 200, body: { name: "" } });
    `,
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      model Pet { name: string; }
      op createPet(name: string): { @statusCode _: 201; @body pet: Pet };
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

test("the types of operations have names of their own", async () => {
  expect(
    await renderFiles({
      "base.tsp": `
        model SaveInput { id: string; }
        interface Base { @TypeSpec.Http.route("/x") delete(): void; }
      `,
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
    }),
  ).toMatchInlineSnapshot(`
    "export interface ListPetsInput {
      mine: true;
    }
    export interface GetInput {
      outer: true;
    }
    export interface listPets {
      method: "post";
      path: "/";
      pathname: "/";
      input: {
        limit?: number;
      };
      parsedInput: listPets["input"] & {
        limit: number;
      };
      output: { status: 204; body: undefined };
      error: never;
    }
    export type ListPetsMethod = listPets["method"];
    export type ListPetsPath = listPets["path"];
    export type ListPetsPathname = listPets["pathname"];
    export type ListPetsParsedInput = listPets["parsedInput"];
    export type ListPetsOutput = listPets["output"];
    export type ListPetsError = listPets["error"];
    export interface pet_groups {
      delete: {
        method: "get";
        path: "/b/x";
        pathname: "/b/x";
        input: {};
        parsedInput: pet_groups["delete"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
      "with-dash": {
        method: "get";
        path: "/b";
        pathname: "/b";
        input: {};
        parsedInput: pet_groups["with-dash"]["input"];
        output: { status: 204; body: undefined };
        error: never;
      };
    }
    export type PetGroupsDeleteMethod = pet_groups["delete"]["method"];
    export type PetGroupsDeletePath = pet_groups["delete"]["path"];
    export type PetGroupsDeletePathname = pet_groups["delete"]["pathname"];
    export type PetGroupsDeleteInput = pet_groups["delete"]["input"];
    export type PetGroupsDeleteParsedInput = pet_groups["delete"]["parsedInput"];
    export type PetGroupsDeleteOutput = pet_groups["delete"]["output"];
    export type PetGroupsDeleteError = pet_groups["delete"]["error"];
    export type PetGroupsWithDashMethod = pet_groups["with-dash"]["method"];
    export type PetGroupsWithDashPath = pet_groups["with-dash"]["path"];
    export type PetGroupsWithDashPathname = pet_groups["with-dash"]["pathname"];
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
        method: "get";
        path: "/c/d";
        pathname: "/c/d";
        input: {};
        parsedInput: get["input"];
        output: { status: 204; body: undefined };
        error: never;
      }
      export type GetMethod = get["method"];
      export type GetPath = get["path"];
      export type GetPathname = get["pathname"];
      export type GetInput = get["input"];
      export type GetParsedInput = get["parsedInput"];
      export type GetOutput = get["output"];
      export type GetError = get["error"];
      export interface listPets {
        method: "post";
        path: "/c/e";
        pathname: "/c/e";
        input: {};
        parsedInput: listPets["input"];
        output: { status: 204; body: undefined };
        error: never;
      }
      export type ListPetsMethod = listPets["method"];
      export type ListPetsPath = listPets["path"];
      export type ListPetsPathname = listPets["pathname"];
      export type ListPetsInput = listPets["input"];
      export type ListPetsParsedInput = listPets["parsedInput"];
      export type ListPetsOutput = listPets["output"];
      export type ListPetsError = listPets["error"];
    }
    export interface save {
      method: "get";
      path: "/f";
      pathname: "/f";
      input: {};
      parsedInput: save["input"];
      output: { status: 204; body: undefined };
      error: never;
    }
    export type SaveMethod = save["method"];
    export type SavePath = save["path"];
    export type SavePathname = save["pathname"];
    export type SaveInput = save["input"];
    export type SaveParsedInput = save["parsedInput"];
    export type SaveOutput = save["output"];
    export type SaveError = save["error"];
    /** All operations of the program. */
    export interface Operations {
      listPets: listPets;
      "pet-groups": pet_groups;
      "Admin.get": Admin.get;
      "Admin.listPets": Admin.listPets;
      save: save;
      Base: Base;
    }
    type GetInput$1 = GetInput;
    import type { SaveInput as SaveInput$1, Base } from "./base.tsp";
    "
  `);
});

test("names of the types of operations can be imported", async () => {
  const project = createFixture({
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
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      @error model Failure { code: int32; }
      interface Pets { @post create(@query limit?: int32 = 20): string | Failure; }
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

test("editors follow the names of the types of operations", async () => {
  const files = {
    "src/index.ts": `
      import type { PetsListInput, PetsListParsedInput } from "./main.tsp";
      export const sent = (input: PetsListInput) => input.limit;
      export const parsed = (value: PetsListParsedInput) => value.limit;
    `,
    "src/main.tsp": editorFiles["src/main.tsp"],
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

test("operations have their method and path", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { Files, health } from "./main.tsp";
      import type { FilesReadMethod, FilesReadPath, Shop } from "./main.tsp";
      type Same<A, B> = [A, B] extends [B, A] ? true : false;
      export const same: [
        Same<health["method"], "get">,
        Same<health["path"], "/">,
        Same<Files["save"]["method"], "post">,
        Same<Files["save"]["path"], "/v1/files">,
        Same<FilesReadMethod, "get">,
        Same<FilesReadPath, "/v1/files/{file-id}/raw/{path}">,
        Same<Shop.PatchPath, "/shop/{id}">,
        Same<Shop.PatchMethod, "patch">,
      ] = [true, true, true, true, true, true, true, true];
      export const wrong: FilesReadMethod = "post";
    `,
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      @service @server("https://example.com/api", "main") namespace Api;
      op health(): void;
      @route("/v1/files") interface Files {
        save(@body text: string): void;
        @route("{file-id}/raw") read(
          @path \`file-id\`: string,
          @path(#{ allowReserved: true }) path: string,
          @query limit?: int32,
        ): void;
      }
      @route("/shop") namespace Shop {
        @patch(#{ implicitOptionality: true }) op patch(@path id: string, name: string): void;
      }
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error .*/g)).toEqual([
    `error TS2322: Type '"post"' is not assignable to type '"get"'.`,
  ]);
});

test("the parameters of a path can start with a colon", async () => {
  const files = {
    "src/index.ts": `
      import type { MovePath } from "./main.tsp";
      export const path: MovePath = "/pets/:petId/to/:owner-id";
    `,
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      @route("/pets/{petId}/to/{owner-id}")
      op move(@path petId: string, @path \`owner-id\`: string, @query dryRun?: boolean): void;
    `,
  };
  const project = createFixture(files);
  expect(await project.tsc("-b")).toContain(`"/pets/{petId}/to/{owner-id}"`);
  project.write({ "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp", pathStyle: "colon" }) });
  expect(await project.tsc("-b")).toBe("");
  project.write({ "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp", pathStyle: ":id" }) });
  expect(await project.tsc()).toMatch(
    /^tsconfig\.json\(1,\d+\): error tsp5: 'pathStyle' must be 'braces' or 'colon'\./,
  );
});

test("the pathname has the types of the parameters", async () => {
  const project = createFixture({
    "src/brand.ts": `
      export type PetId = string & { readonly __brand: "PetId" };
      export type Kind = "cat" | "dog";
    `,
    "src/index.ts": `
      import type { PetId } from "./brand.ts";
      import type * as Api from "./main.tsp";
      type Same<A, B> = [A, B] extends [B, A] ? true : false;
      export const same: [
        Same<Api.PlainPathname, "/plain">,
        Same<Api.TextPath, "/text/{id}/raw">,
        Same<Api.TextPathname, \`/text/\${string}/raw\`>,
        Same<Api.NumberPathname, \`/number/\${number}\`>,
        Same<Api.RenamedPathname, \`/renamed/\${number}\`>,
        Same<Api.ChoicePathname, "/choice/json/a" | "/choice/json/b" | "/choice/xml/a" | "/choice/xml/b">,
        Same<Api.BrandedPathname, \`/branded/\${PetId}/cat\` | \`/branded/\${PetId}/dog\`>,
        Same<Api.MappedPathname, \`/mapped/\${string}/\${string}\`>,
        Same<Api.OptionalPathname, "/optional" | \`/optional/\${number}\`>,
        Same<Api.OptionalBrandPathname, "/optional-brand" | \`/optional-brand/\${PetId}\`>,
        Same<Api.ListPathname, \`/list/\${string}\`>,
        Same<Api.StylesPathname, \`/styles/x.\${number};b=\${boolean};\${string}\`>,
        Same<Api.EscapedPathname, \`/\\\`$\${string}\`>,
      ] = [true, true, true, true, true, true, true, true, true, true, true, true, true];
      declare const petId: PetId;
      export const paths: [Api.NumberPathname, Api.BrandedPathname] = ["/number/1", \`/branded/\${petId}/cat\`];
      export const wrong: Api.NumberPathname = "/number/one";
      export const unbranded: Api.BrandedPathname = "/branded/1/cat";
    `,
    "src/main.tsp": `
      import "@typespec/http"; import "typespec-content-mapper";
      using Http; using TypeScript;
      enum Format { json, xml }
      @tsType("PetId", "./brand.ts") scalar PetId extends string;
      @tsType("Date") scalar Day extends plainDate;
      @route("/plain") op plain(@query q?: string): void;
      @route("/text/{+id}/raw") op text(@path id: string, @query q?: string): void;
      @route("/number/{id}") op number(@path id: int32): void;
      @route("/renamed/{pet-id}") op renamed(@path("pet-id") petId: int64): void;
      @route("/choice") op choice(@path format: Format, @path side: "a" | "b"): void;
      @route("/branded") op branded(
        @path id: PetId,
        @path @tsType("Kind", "./brand.ts") kind: string,
      ): void;
      @route("/mapped") op mapped(@path day: Day, @path @tsType("Date") at: utcDateTime): void;
      @route("/optional") op optional(@path id?: int32): void;
      @route("/optional-brand") op optionalBrand(@path id?: PetId): void;
      @route("/list") op list(@path ids: int32[]): void;
      @route("/styles/x{.a}{;b}{;c*}") op styles(
        @path a: int32,
        @path b: boolean,
        @path c: string[],
      ): void;
      @route("/\`\\\${+id}") op escaped(@path id: string): void;
    `,
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }),
  });
  const output = await project.tsc();
  expect(output.match(/error .*/g)).toEqual([
    expect.stringContaining(`'"/number/one"' is not assignable to type '\`/number/\${number}\`'`),
    expect.stringContaining(`'"/branded/1/cat"' is not assignable`),
  ]);
});

test("a wrong type of a path parameter is reported once", async () => {
  const project = createFixture({
    "src/index.ts": `import type { read } from "./main.tsp"; export type Read = read;`,
    "src/main.tsp": `
      import "@typespec/http"; import "typespec-content-mapper"; using TypeScript;
      op read(@TypeSpec.Http.path @tsType("Missing") id: string): void;
    `,
  });
  const output = await project.tsc();
  expect(output.match(/error .*/g)).toEqual(["error TS2304: Cannot find name 'Missing'."]);
});

test("the entry point exports all operations together", async () => {
  const files = {
    "a.tsp": `
      namespace A;
      @TypeSpec.Http.route("/groups") interface Groups { list(): void; }
      @TypeSpec.Http.route("/a") interface Same { list(): void; }
    `,
    "b.tsp": `
      namespace B;
      @TypeSpec.Http.route("/b") interface Same { list(): void; }
      @TypeSpec.Http.route("/c") interface \`with-dash\` { list(): void; }
      @TypeSpec.Http.route("/d") op Operations(): void;
    `,
    "main.tsp": `
      import "@typespec/http"; import "./a.tsp"; import "./b.tsp";
      namespace Api;
      model Groups {}
      op health(): void;
      namespace Admin { @TypeSpec.Http.route("/admin") interface Users { list(): void; } }
      interface Template<T> { get(value: T): void; }
    `,
  };
  const text = await renderFiles(files);
  expect(text.slice(text.indexOf("/** All"))).toMatchInlineSnapshot(`
    "/** All operations of the program. */
    export interface Operations {
      health: health;
      "Admin.Users": Admin.Users;
      Groups: Groups$1;
      "A.Same": Same;
      "B.Same": Same$1;
      "with-dash": with_dash;
      Operations: Operations$1;
    }
    import type { Groups as Groups$1, Same } from "./a.tsp";
    import type { Same as Same$1, with_dash, Operations as Operations$1 } from "./b.tsp";
    "
  `);
  expect(await renderFiles(files, "a.tsp")).not.toContain("All operations");
  const declared = await renderFiles({ "main.tsp": `model Operations {} op ping(): void;` });
  expect(declared).not.toContain("All operations");
});

test.for(["interface", "type"])("all operations can be compared with %s", async (kind) => {
  const files = {
    "src/index.ts": `
      import type { Operations } from "./main.tsp";
      type PathOf<O> = O extends { path: infer P } ? P : never;
      type Paths<T> = { [K in keyof T]: { [O in keyof T[K]]: PathOf<T[K][O]> } };
      export const paths: Paths<Operations> = {
        Groups: { list: "/groups" },
        Pets: { list: "/pets" },
      };
    `,
    "src/main.tsp": `import "@typespec/http"; import "./routes.tsp";`,
    "src/routes.tsp": `
      using TypeSpec.Http;
      @route("/groups") interface Groups { list(): void; }
      @route("/pets") interface Pets { list(): void; }
    `,
    "tsconfig.json": tsconfig({ declarationKind: kind, entrypoint: "src/main.tsp" }),
  };
  const project = createFixture(files);
  expect(await project.tsc("-b")).toBe("");
  // A new interface is noticed without a change to the entry point.
  project.write({
    "src/routes.tsp": `${files["src/routes.tsp"]} @route("/new") interface New { list(): void; }`,
  });
  expect(await project.tsc("-b")).toContain("Property 'New' is missing");
});

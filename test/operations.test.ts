import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { openProject } from "./lsp.ts";
import { renderFiles, renderFixture, renderText } from "./render.ts";

test("operations have the type of their input", async () => {
  await expect(await renderFixture("operation-inputs")).toMatchFileSnapshot(
    "fixtures/operation-inputs/main.output.ts",
  );
});

test("operations have the types of their responses", async () => {
  await expect(await renderFixture("operation-responses")).toMatchFileSnapshot(
    "fixtures/operation-responses/main.output.ts",
  );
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
  await expect(await renderFixture("interfaces")).toMatchFileSnapshot(
    "fixtures/interfaces/main.output.ts",
  );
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
  const server = await openProject(editorFiles);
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
  await expect(await renderFixture("operation-names")).toMatchFileSnapshot(
    "fixtures/operation-names/main.output.ts",
  );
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
  const server = await openProject(files);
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
  const declared = await renderText(`model Operations {} op ping(): void;`);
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

import { expect, test } from "vitest";
import { createFixture } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";

const files = {
  "src/common.tsp": `namespace Shop;
model Timestamps { createdAt: string; }
@TypeScript.tsType("(typeof Kind)[keyof typeof Kind]", "./lib/kind.ts")
enum Kind { A: "a", B: "b" }
@TypeScript.tsType("Twice", "./lib/kind.ts") enum X { A: "a", B: "b" }
@TypeScript.tsType("Twice", "./lib/kind.ts") enum Y { A: "a", B: "b" }
`,
  "src/index.ts": `import type { Pet } from "./pet.tsp";
export const f = (pet: Pet) => [pet.name, pet.note, pet.createdAt, pet.json_name];
`,
  "src/lib/kind.ts": `export const Kind = { A: "a", B: "b" } as const;
export type Twice = "a" | "b";
`,
  "src/main.tsp": `import "typespec-content-mapper"; import "./common.tsp"; import "./pet.tsp";`,
  "src/pet.tsp": `namespace Shop;
model Local { note: string; }
model Pet {
  /** 名前 🐈 */ name: string;
  @encodedName("application/json", "json_name") encoded: string;
  kind: Kind;
  ...Local;
  ...Timestamps;
}
op read(): Pet;
`,
};

const openProject = async () => {
  const server = await LanguageServer.start(createFixture(files).dir);
  for (const file of Object.keys(files)) server.open(file);
  return server;
};

test("goes to definitions in .tsp files", async () => {
  const server = await openProject();
  const definition = (text: string) => server.definition("src/index.ts", text);
  expect(await definition("pet: |Pet")).toEqual(["src/pet.tsp:3: Pet"]);
  expect(await definition("pet.|name")).toEqual(["src/pet.tsp:4: name"]);
  expect(await definition("pet.|note")).toEqual(["src/pet.tsp:2: note"]);
  expect(await definition("pet.|json_name")).toEqual(["src/pet.tsp:5: encoded"]);
  // The property itself is in another file, which the mapping of this one cannot point to.
  expect(await definition("pet.|createdAt")).toEqual(["src/pet.tsp:8: Timestamps"]);
});

test("goes from @tsType to TypeScript", async () => {
  const server = await openProject();
  expect(await server.definition("src/common.tsp", `typeof |Kind`)).toEqual([
    "src/lib/kind.ts:1: Kind",
  ]);
  expect(await server.definition("src/common.tsp", `./lib/|kind.ts`)).toEqual([
    "src/lib/kind.ts:1: ",
  ]);
});

test("shows documentation on hover", async () => {
  const server = await openProject();
  expect(await server.hover("src/index.ts", "pet.|name")).toContain("名前 🐈");
});

test("finds references from a .tsp file", async () => {
  const server = await openProject();
  expect(await server.references("src/pet.tsp", "|name: string")).toEqual([
    "src/index.ts:2: name",
    "src/pet.tsp:4: name",
  ]);
});

const replaced = (file: keyof typeof files, from: string, to: string) => ({
  [file]: files[file].replace(from, to),
});

test("renames a property in both languages", async () => {
  const server = await openProject();
  expect(await server.rename("src/index.ts", "pet.|name", "title")).toEqual({
    ...replaced("src/index.ts", "pet.name", "pet.title"),
    ...replaced("src/pet.tsp", "name: string", "title: string"),
  });
  // The TypeSpec name is not the JSON name, so it must not change along with it.
  expect(await server.rename("src/index.ts", "pet.|json_name", "other")).not.toHaveProperty([
    "src/pet.tsp",
  ]);
  expect(await server.rename("src/index.ts", "pet.|createdAt", "other")).not.toHaveProperty([
    "src/pet.tsp",
  ]);
});

test("does not rename a TypeSpec type, whose references are not mapped", async () => {
  const server = await openProject();
  expect(await server.rename("src/pet.tsp", "model |Pet", "Animal")).toEqual({});
});

test("renames a TypeScript type in every @tsType", async () => {
  const server = await openProject();
  const kind = await server.rename("src/lib/kind.ts", "const |Kind", "Role");
  expect(kind["src/common.tsp"]).toBe(
    files["src/common.tsp"].replaceAll("typeof Kind", "typeof Role"),
  );
  const twice = await server.rename("src/lib/kind.ts", "type |Twice", "Both");
  expect(twice["src/common.tsp"]).toBe(files["src/common.tsp"].replaceAll("Twice", "Both"));
});

test("applies unsaved changes to a .tsp file", async () => {
  const server = await openProject();
  expect(await server.diagnostics("src/index.ts")).toEqual([]);
  server.change("src/pet.tsp", files["src/pet.tsp"].replace("name: string", "title: string"));
  expect(await server.diagnostics("src/index.ts")).toEqual([
    "Property 'name' does not exist on type 'Pet'.",
  ]);
  server.change("src/pet.tsp", files["src/pet.tsp"].replace("Kind;", "Kindd;"));
  expect(await server.diagnostics("src/pet.tsp")).toEqual([
    "invalid-ref: Unknown identifier Kindd",
  ]);
});

test("goes to the definition of an alias", async () => {
  const aliasFiles = {
    "src/index.ts": `import type { PetId } from "./main.tsp"; export const id: PetId = "";`,
    "src/main.tsp": `alias PetId = string;`,
  };
  const server = await LanguageServer.start(createFixture(aliasFiles).dir);
  for (const file of Object.keys(aliasFiles)) server.open(file);
  expect(await server.definition("src/index.ts", "id: |PetId")).toEqual(["src/main.tsp:1: PetId"]);
});

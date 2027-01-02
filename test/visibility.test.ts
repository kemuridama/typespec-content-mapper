import { expect, test } from "vitest";
import { createFixture, withoutDetails } from "./fixture.ts";
import { openProject } from "./lsp.ts";
import { renderFiles, renderFixture, renderText, withoutOperationAliases } from "./render.ts";

const pet = `
  import "@typespec/http";
  using Http;
  model Pet {
    @visibility(Lifecycle.Read) id: string;
    @visibility(Lifecycle.Create) password?: string;
    name: string;
  }
`;

/** Without the types of operations that are not about visibility. */
const relevant = (text: string) =>
  withoutOperationAliases(text)
    .split("\n")
    .filter((line) => !/^ +(method|path|error|parsedInput): /.test(line))
    .join("\n");

test("operations only have the properties that are visible", async () => {
  await expect(relevant(await renderFixture("visibility"))).toMatchFileSnapshot(
    "fixtures/visibility/main.output.ts",
  );
});

test("types with affected types inside have a variant too", async () => {
  await expect(relevant(await renderFixture("visibility-nested"))).toMatchFileSnapshot(
    "fixtures/visibility-nested/main.output.ts",
  );
});

test("variants are imported from the file of the type", async () => {
  const files = {
    "main.tsp": `import "./pet.tsp"; import "@typespec/http"; op read(): Admin.Pet[];`,
    "pet.tsp": `namespace Admin { model Pet { @visibility(Lifecycle.Create) password: string; name: string; } }`,
  };
  expect(relevant(await renderFiles(files))).toMatchInlineSnapshot(`
    "export interface read {
      pathname: "/";
      input: {};
      output: { status: 200; body: Admin.PetRead[] };
    }
    import type { Admin } from "./pet.tsp";
    "
  `);
  expect(await renderFiles(files, "pet.tsp")).toMatchInlineSnapshot(`
    "export namespace Admin {
      export interface Pet {
        password: string;
        name: string;
      }
      export type PetRead = Omit<Pet, "password">;
    }
    "
  `);
});

test("a declared type keeps the name of a variant", async () => {
  expect(
    relevant(
      await renderText(`${pet}
        model PetRead { other: string; }
        model Omit { pet: Pet; }
        model Node { @visibility(Lifecycle.Create) secret: string; next?: Node; }
        model NodeRead {}
        op read(): { pet: Pet; omit: Omit; node: Node };
      `),
    ),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      id: string;
      password?: string;
      name: string;
    }
    export interface PetRead {
      other: string;
    }
    export interface Omit {
      pet: Pet;
    }
    export type OmitRead = { pet: { id: string; name: string } };
    export interface Node {
      secret: string;
      next?: Node;
    }
    export interface NodeRead {
    }
    export interface read {
      pathname: "/";
      input: {};
      output: { status: 200; body: { pet: { id: string; name: string }; omit: OmitRead; node: Node$1 } };
    }
    type Node$1 = { next?: Node$1 };
    "
  `);
});

test("without @typespec/http all properties are included", async () => {
  expect(
    await renderText(`
      model Pet { @visibility(Lifecycle.Create) password: string; }
      op read(pet: Pet): Pet;
    `),
  ).not.toContain("PetCreate");
});

const project = {
  "src/index.ts": `
import type { OwnerCreate, PetsCreateInput, PetsReadOutput } from "./main.tsp";
export const input: PetsCreateInput = { pet: { name: "Tama", password: "x", owner: { name: "a", friend: null } } };
export const output: PetsReadOutput = { status: 200, body: { id: "1", name: "Tama", owner: { id: "2", name: "a", friend: null } } };
export const wrong: PetsCreateInput = { pet: { id: "1", name: "Tama", owner: { name: "a", friend: null } } };
export const leaked = output.body.password;
export const f = (owner: OwnerCreate) => [owner.friend?.friend?.name, output.body.owner?.name, output.body.name];
`,
  "src/main.tsp": `
import "@typespec/http";
using TypeSpec.Http;
model Owner { @visibility(Lifecycle.Read) id: string; name: string; friend: Owner | null; }
model Pet {
  @visibility(Lifecycle.Read) id: string;
  @visibility(Lifecycle.Create) password?: string;
  name: string;
  owner?: Owner;
}
@route("/pets") interface Pets {
  @post create(@body pet: Pet): void;
  @get read(): Pet;
}
`,
};

test("tsc checks the visible properties", async () => {
  expect(withoutDetails(await createFixture(project).tsc())).toMatchInlineSnapshot(`
    "src/index.ts(5,48): error TS2353: Object literal may only specify known properties, and 'id' does not exist in type 'PetCreate'.
    src/index.ts(6,35): error TS2339: Property 'password' does not exist on type 'PetRead'."
  `);
});

test("renaming a property reaches the variants", async () => {
  const server = await openProject(project);
  const files = await server.rename("src/index.ts", "output.body.|owner", "keeper");
  expect(files["src/main.tsp"]).toContain("keeper?: Owner;");
  expect(files["src/index.ts"]).toContain("output.body.keeper?.name");
  expect(files["src/index.ts"]).toContain('name: "Tama", password: "x", keeper: {');
  expect(await server.definition("src/index.ts", "output.body.|name")).toEqual([
    "src/main.tsp:8: name",
  ]);
});

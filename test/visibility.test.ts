import { expect, test } from "vitest";
import { createFixture } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";
import { renderFiles, renderText } from "./render.ts";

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
  text
    .split("\n")
    .filter((line) => !/^export type .*\["|^ +(method|path|error|parsedInput): /.test(line))
    .join("\n")
    .replace(/\/\*\* All operations[^]*$/, "");

test("operations only have the properties that are visible", async () => {
  expect(
    relevant(
      await renderText(`${pet}
        @route("/pets") interface Pets {
          @post create(@body pet: Pet): { @statusCode _: 201; @body pet: Pet };
          @get list(): Pet[];
          @get @route("/{id}") read(@path id: string): Pet;
          @put replace(...Pet): void;
          @post @route("/form") upload(@multipartBody body: { pet: HttpPart<Pet> }): void;
          @patch(#{ implicitOptionality: false }) @route("/{id}") update(@path id: string, @body pet: Pet): void;
        }
      `),
    ),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      id: string;
      password?: string;
      name: string;
    }
    export type PetCreate = Omit<Pet, "id">;
    export type PetRead = Omit<Pet, "password">;
    export type PetUpdate = Omit<Pet, "id" | "password">;
    export interface Pets {
      create: {
        pathname: "/pets";
        input: {
          pet: PetCreate;
        };
        output: { status: 201; body: PetRead };
      };
      list: {
        pathname: "/pets";
        input: {};
        output: { status: 200; body: PetRead[] };
      };
      read: {
        pathname: \`/pets/\${string}\`;
        input: {
          id: string;
        };
        output: { status: 200; body: PetRead };
      };
      replace: {
        pathname: "/pets";
        input: {
          password?: string;
          name: string;
        };
        output: { status: 204; body: undefined };
      };
      upload: {
        pathname: "/pets/form";
        input: {
          body: { pet: PetCreate };
        };
        output: { status: 204; body: undefined };
      };
      update: {
        pathname: \`/pets/\${string}\`;
        input: {
          id: string;
          pet: PetUpdate;
        };
        output: { status: 204; body: undefined };
      };
    }
    "
  `);
});

test("types with affected types inside have a variant too", async () => {
  expect(
    relevant(
      await renderText(`${pet}
        /** Someone */
        model Owner { pets?: Pet[]; friend: Owner | null; name: string; }
        model Company extends Owner { @encodedName("application/json", "tax_id") @visibility(Lifecycle.Create) taxId: string; }
        model Pets is Pet[];
        model ByName { ...Record<Pet>; first: Pet; }
        union Any { Owner, Company, string }
        model Page<T> { items: T[]; next?: Page<T>; }
        model Same { name: string; }
        op read(): { owner: Any; all: Pets; map: ByName; page: Page<Pet>; same: Same };
      `),
    ),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      id: string;
      password?: string;
      name: string;
    }
    export type PetRead = Omit<Pet, "password">;
    /** Someone */
    export interface Owner {
      pets?: Pet[];
      friend: Owner | null;
      name: string;
    }
    /** Someone */
    export type OwnerRead = Omit<Owner, "pets" | "friend"> & { [K in keyof Pick<Owner, "pets">]: PetRead[] } & { [K in keyof Pick<Owner, "friend">]: OwnerRead | null };
    export interface Company extends Owner {
      tax_id: string;
    }
    export type CompanyRead = Omit<Company, "pets" | "friend" | "tax_id"> & { [K in keyof Pick<Company, "pets">]: PetRead[] } & { [K in keyof Pick<Company, "friend">]: OwnerRead | null };
    export type Pets = Pet[];
    export type PetsRead = PetRead[];
    export interface ByName {
      first: Pet;
      [key: string]: Pet;
    }
    export type ByNameRead = { first: PetRead; [key: string]: PetRead };
    export type Any = Owner | Company | string;
    export type AnyRead = OwnerRead | CompanyRead | string;
    export interface Same {
      name: string;
    }
    export interface read {
      pathname: "/";
      input: {};
      output: { status: 200; body: { owner: AnyRead; all: PetsRead; map: ByNameRead; page: Page; same: Same } };
    }
    "
  `);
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
  expect((await createFixture(project).tsc()).replaceAll(/^ .*\n?/gm, "")).toMatchInlineSnapshot(`
    "src/index.ts(5,48): error TS2353: Object literal may only specify known properties, and 'id' does not exist in type 'PetCreate'.
    src/index.ts(6,35): error TS2339: Property 'password' does not exist on type 'PetRead'."
  `);
});

test("renaming a property reaches the variants", async () => {
  const server = await LanguageServer.start(createFixture(project).dir);
  for (const file of Object.keys(project)) server.open(file);
  const files = await server.rename("src/index.ts", "output.body.|owner", "keeper");
  expect(files["src/main.tsp"]).toContain("keeper?: Owner;");
  expect(files["src/index.ts"]).toContain("output.body.keeper?.name");
  expect(files["src/index.ts"]).toContain('name: "Tama", password: "x", keeper: {');
  expect(await server.definition("src/index.ts", "output.body.|name")).toEqual([
    "src/main.tsp:8: name",
  ]);
});

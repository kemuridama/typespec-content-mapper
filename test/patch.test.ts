import { expect, test } from "vitest";
import { createFixture } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";
import { renderText } from "./render.ts";

const models = `
  import "@typespec/http";
  using Http;
  model Pet {
    @visibility(Lifecycle.Read) id: string;
    name: string;
    tag?: string;
    owner: Owner;
  }
  model Owner { name: string; phone?: string; }
`;

/** The type of the parameter `body` of each operation, and the aliases that the module needs. */
const bodies = (text: string) =>
  text
    .split("\n")
    .filter((line) => /^ +body: [^u]|^type /.test(line))
    .map((line) => line.trim())
    .join("\n");

test("a merge patch has optional properties, and null for those that can be removed", async () => {
  expect(
    bodies(
      await renderText(`${models}
        @patch op update(@path id: string, @body body: MergePatchUpdate<Pet>): Pet;
      `),
    ),
  ).toMatchInlineSnapshot(
    `"body: Partial<Pick<Pet, "name">> & { [K in keyof Pick<Pet, "tag">]: string | null } & { [K in keyof Pick<Pet, "owner">]?: Partial<Pick<Owner, "name">> & { [K in keyof Pick<Owner, "phone">]: string | null } };"`,
  );
});

test("a merge patch changes inherited properties, and replaces arrays", async () => {
  expect(
    bodies(
      await renderText(`${models}
        model Dog extends Pet { toys: Owner[]; byName: Record<Owner>; }
        @patch op update(@body body: MergePatchUpdate<Dog>): void;
      `),
    ),
  ).toMatchInlineSnapshot(
    `"body: Partial<Pick<Dog, "name" | "toys">> & { [K in keyof Pick<Dog, "tag">]: string | null } & { [K in keyof Pick<Dog, "owner">]?: Partial<Pick<Owner, "name">> & { [K in keyof Pick<Owner, "phone">]: string | null } } & { [K in keyof Pick<Dog, "byName">]?: { [key: string]: Partial<Pick<Owner, "name">> & { [K in keyof Pick<Owner, "phone">]: string | null } } };"`,
  );
});

test("a merge patch of a model with @discriminator only has its own properties", async () => {
  expect(
    bodies(
      await renderText(`${models}
        @discriminator("kind") model Animal { kind: string; age: int32; }
        model Cat extends Animal { kind: "cat"; }
        @patch op update(@body body: MergePatchUpdate<Animal>): void;
      `),
    ),
  ).toMatchInlineSnapshot(`"body: Pick<AnimalBase, "kind"> & Partial<Pick<AnimalBase, "age">>;"`);
});

test("a merge patch can contain itself, be spread and have a name", async () => {
  const text = await renderText(`${models}
    model Tree { value: string; parent?: Tree; children: Tree[]; }
    alias OwnerPatch = MergePatchUpdate<Owner>;
    @route("/a") @patch op a(@body body: MergePatchUpdate<Tree>): void;
    @route("/b") @patch op b(@path id: string, ...MergePatchUpdate<Owner>): void;
  `);
  expect(bodies(text)).toMatchInlineSnapshot(`
    "body: Partial<Pick<Tree, "value">> & { [K in keyof Pick<Tree, "parent">]: TreeMergePatchUpdateOrCreate | null } & { [K in keyof Pick<Tree, "children">]?: TreeMergePatchUpdateReplaceOnly[] };
    type TreeMergePatchUpdateOrCreate = Partial<Pick<Tree, "value">> & { [K in keyof Pick<Tree, "parent">]: TreeMergePatchUpdateOrCreate | null } & { [K in keyof Pick<Tree, "children">]?: TreeMergePatchUpdateReplaceOnly[] };
    type TreeMergePatchUpdateReplaceOnly = Pick<Tree, "value"> & { [K in keyof Pick<Tree, "parent">]: TreeMergePatchUpdateReplaceOnly } & { [K in keyof Pick<Tree, "children">]: TreeMergePatchUpdateReplaceOnly[] };"
  `);
  expect(text).toContain(
    'export type OwnerPatch = Partial<Pick<Owner, "name">> & { [K in keyof Pick<Owner, "phone">]: string | null };',
  );
  expect(text).toContain(
    "input: {\n    id: string;\n    name?: string;\n    phone?: string | null;\n  };",
  );
});

test("implicitOptionality makes everything in the body optional", async () => {
  const text = await renderText(`${models}
    model Shop { pets: Pet[]; boss: Owner | string; main: Pet; inline: { a: string }; }
    #suppress "@typespec/http/deprecated-implicit-optionality" "test"
    @route("/a/{id}") @patch(#{ implicitOptionality: true })
    op a(@path id: string, @query q: string, @body body: Shop): void;
    #suppress "@typespec/http/deprecated-implicit-optionality" "test"
    @route("/b/{id}") @patch(#{ implicitOptionality: true })
    op b(@path id: string, owner: Owner, limit?: int32 = 1): void;
  `);
  expect(bodies(text)).toMatchInlineSnapshot(
    `"body: { [K in keyof Pick<Shop, "pets">]?: PetUpdate[] } & { [K in keyof Pick<Shop, "boss">]?: Partial<Pick<Owner, "name" | "phone">> | string } & { [K in keyof Pick<Shop, "main">]?: Partial<Pick<Pet, "name" | "tag">> & { [K in keyof Pick<Pet, "owner">]?: Partial<Pick<Owner, "name" | "phone">> } } & { [K in keyof Pick<Shop, "inline">]?: { a?: string } };"`,
  );
  expect(text).toContain("input: {\n    id: string;\n    q: string;\n    body: ");
  expect(text).toContain(
    'input: {\n    id: string;\n    owner?: Partial<Pick<Owner, "name" | "phone">>;\n    limit?: number;\n  };\n  parsedInput: b["input"];',
  );
});

const project = {
  "src/index.ts": `
import type { UpdateInput } from "./main.tsp";
export const empty: UpdateInput["body"] = {};
export const some: UpdateInput["body"] = { name: "Tama", tag: null, owner: { phone: null } };
export const id: UpdateInput["body"] = { id: "1" };
export const removed: UpdateInput["body"] = { name: null };
`,
  "src/main.tsp": `${models}
@patch op update(@body body: MergePatchUpdate<Pet>): Pet;
`,
};

test("tsc checks a merge patch", async () => {
  const output = await createFixture(project).tsc();
  expect(output.replaceAll(/^ .*\n?/gm, "")).toMatchInlineSnapshot(`
    "src/index.ts(5,42): error TS2353: Object literal may only specify known properties, and 'id' does not exist in type 'Partial<Pick<Pet, "name">> & { tag?: string | null | undefined; } & { owner?: (Partial<Pick<Owner, "name">> & { phone?: string | null | undefined; }) | undefined; }'.
    src/index.ts(6,47): error TS2322: Type 'null' is not assignable to type 'string | undefined'."
  `);
});

test("renaming a property reaches a merge patch", async () => {
  const server = await LanguageServer.start(createFixture(project).dir);
  for (const file of Object.keys(project)) server.open(file);
  const files = await server.rename("src/index.ts", '{ |name: "Tama"', "title");
  expect(files["src/main.tsp"]).toContain("title: string;\n    tag");
  expect(files["src/index.ts"]).toContain('{ title: "Tama", tag: null');
});

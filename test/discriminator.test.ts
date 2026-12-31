import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";
import { renderFiles, renderText } from "./render.ts";

test("adds a union of the models that extend a model with @discriminator", async () => {
  expect(
    await renderText(`
      enum Kind { cat, dog: "Dog" }
      /** Some animal */
      @discriminator("kind") model Pet { kind: Kind; name: string; }
      model Cat extends Pet { kind: Kind.cat; meow: int32; }
      model Furry extends Pet { fur: string; }
      model Dog extends Furry { kind: Kind.dog; bark: string; }
      model Puppy extends Dog { age: int32; }
      model Owner { pet: Pet; }
      @discriminator("kind") model Alone { kind: string; }
    `),
  ).toMatchInlineSnapshot(`
    "export type Kind = "cat" | "Dog";
    /** Some animal */
    export interface Pet {
      kind: Kind;
      name: string;
    }
    /** Some animal */
    export type PetUnion = Cat | Dog;
    export interface Cat extends Pet {
      kind: "cat";
      meow: number;
    }
    export interface Furry extends Pet {
      fur: string;
    }
    export interface Dog extends Furry {
      kind: "Dog";
      bark: string;
    }
    export interface Puppy extends Dog {
      age: number;
    }
    export interface Owner {
      pet: Pet;
    }
    export interface Alone {
      kind: string;
    }
    "
  `);
});

test("a member with @discriminator is a union too", async () => {
  expect(
    await renderText(`
      @discriminator("kind") model Pet { kind: string; }
      model Cat extends Pet { kind: "cat"; }
      @discriminator("breed") model Dog extends Pet { kind: "dog"; breed: string; }
      model Pug extends Dog { breed: "pug"; }
      model Corgi extends Dog { breed: "corgi" | "pembroke"; }
    `),
  ).toMatch(/export type PetUnion = Cat \| DogUnion;[^]*export type DogUnion = Pug \| Corgi;/);
});

test("a declared type keeps the name of a union", async () => {
  const text = await renderText(`
    @discriminator("kind") model Pet { kind: string; }
    @discriminator("breed") model Dog extends Pet { kind: "dog"; breed: string; }
    model Pug extends Dog { breed: "pug"; }
    model DogUnion {}
  `);
  expect(text).toContain("export type PetUnion = Pug;");
  expect(text).not.toContain("export type DogUnion");
});

test("members come from other files and namespaces", async () => {
  const files = {
    "dog.tsp": `
      import "./pet.tsp";
      namespace Dogs {
        @discriminator("breed") model Dog extends Pets.Pet { kind: "dog"; breed: string; }
        model Pug extends Dog { breed: "pug"; }
      }`,
    "main.tsp": `import "./pet.tsp"; import "./dog.tsp";`,
    "pet.tsp": `
      namespace Pets {
        @discriminator("kind") model Pet { kind: string; }
        model Cat extends Pet { kind: "cat"; }
      }`,
  };
  expect(await renderFiles(files, "pet.tsp")).toMatchInlineSnapshot(`
    "export namespace Pets {
      export interface Pet {
        kind: string;
      }
      export type PetUnion = Cat | Dogs.DogUnion;
      export interface Cat extends Pet {
        kind: "cat";
      }
    }
    import type { Dogs } from "./dog.tsp";
    "
  `);
});

const project = {
  "src/index.ts": `
import type { PetUnion } from "./main.tsp";
export const f = (pet: PetUnion): string => {
  switch (pet.kind) {
    case "cat": return pet.meow;
    case "dog": return pet.bark;
    default: return pet satisfies never;
  }
};
export const wrong = (pet: PetUnion) => pet.kind === "cat" && pet.bark;
`,
  "src/main.tsp": `
@discriminator("kind") model Pet { kind: string; name: string; }
model Cat extends Pet { kind: "cat"; meow: string; }
model Dog extends Pet { kind: "dog"; bark: string; }
`,
};

test.each(["interface", "type"])("tsc narrows the union with declarationKind %s", async (kind) => {
  const files = {
    ...project,
    "tsconfig.json": tsconfig({ declarationKind: kind, entrypoint: "src/main.tsp" }),
  };
  expect((await createFixture(files).tsc()).replaceAll(/^ .*\n?/gm, "")).toMatchInlineSnapshot(
    `"src/index.ts(10,67): error TS2339: Property 'bark' does not exist on type 'Cat'."`,
  );
});

test("the definition of the union is the model with @discriminator", async () => {
  const server = await LanguageServer.start(createFixture(project).dir);
  for (const file of Object.keys(project)) server.open(file);
  expect(await server.definition("src/index.ts", "(pet: |PetUnion")).toEqual([
    "src/main.tsp:2: Pet",
  ]);
});

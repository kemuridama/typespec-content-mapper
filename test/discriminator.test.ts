import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { LanguageServer } from "./lsp.ts";
import { renderFiles, renderText } from "./render.ts";

test("a model with @discriminator is a union of the models that extend it", async () => {
  expect(
    await renderText(`
      enum Kind { cat, dog: "Dog" }
      /** Some animal */
      @discriminator("kind") model Pet { kind: Kind; name: string; friend?: Pet; }
      model Cat extends Pet { kind: Kind.cat; meow: int32; }
      model Furry extends Pet { fur: string; }
      model Dog extends Furry { kind: Kind.dog; bark: string; }
      model Puppy extends Dog { age: int32; }
      model Owner { pets: Pet[]; }
      @discriminator("kind") model Alone { kind: string; }
    `),
  ).toMatchInlineSnapshot(`
    "export type Kind = "cat" | "Dog";
    /** Some animal */
    export interface PetBase {
      kind: Kind;
      name: string;
      friend?: Pet;
    }
    /** Some animal */
    export type Pet = Cat | Dog;
    export interface Cat extends PetBase {
      kind: "cat";
      meow: number;
    }
    export interface Furry extends PetBase {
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
      pets: Pet[];
    }
    export interface Alone {
      kind: string;
    }
    "
  `);
});

test("a model in the union can be a union too", async () => {
  expect(
    await renderText(`
      @discriminator("kind") model Pet { kind: string; }
      model Cat extends Pet { kind: "cat"; }
      @discriminator("breed") model Dog extends Pet { kind: "dog"; breed: string; }
      model Pug extends Dog { breed: "pug"; }
      model Corgi extends Dog { breed: "corgi" | "pembroke"; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface PetBase {
      kind: string;
    }
    export type Pet = Cat | Dog;
    export interface Cat extends PetBase {
      kind: "cat";
    }
    export interface DogBase extends PetBase {
      kind: "dog";
      breed: string;
    }
    export type Dog = Pug | Corgi;
    export interface Pug extends DogBase {
      breed: "pug";
    }
    export interface Corgi extends DogBase {
      breed: "corgi" | "pembroke";
    }
    "
  `);
});

test("models can extend an instance of a template", async () => {
  expect(
    await renderText(`
      @discriminator("kind") model Pet { kind: string; }
      model PetOf<Kind extends string> extends Pet { kind: Kind; }
      model Cat extends PetOf<"cat"> { meow: string; }
      model Dog is PetOf<"dog">;
    `),
  ).toMatch(/export type Pet = (Cat \| Dog|Dog \| Cat);/);
});

test("a declared type keeps the name of the base", async () => {
  expect(
    await renderText(`
      @discriminator("kind") model Pet { kind: string; }
      model Cat extends Pet { kind: "cat"; }
      model PetBase {}
    `),
  ).toMatchInlineSnapshot(`
    "export interface PetBase_ {
      kind: string;
    }
    export type Pet = Cat;
    export interface Cat extends PetBase_ {
      kind: "cat";
    }
    export interface PetBase {
    }
    "
  `);
});

test("@tsType takes precedence", async () => {
  const text = await renderText(`
    import "../../../lib/main.tsp";
    @TypeScript.tsType("{ kind: string }") @discriminator("kind") model Pet { kind: string; }
    model Cat extends Pet { kind: "cat"; }
  `);
  expect(text).toContain("export type Pet = { kind: string };");
  expect(text).toContain("export interface Cat extends Pet {");
});

test("models come from other files and namespaces", async () => {
  const files = {
    "dog.tsp": `
      import "./pet.tsp";
      namespace Dogs {
        model Dog extends Pets.Pet { kind: "dog"; }
        namespace Inner { model Pet { all: Pets.Pet; } }
      }`,
    "main.tsp": `import "./pet.tsp"; import "./dog.tsp";`,
    "pet.tsp": `
      namespace Pets {
        @discriminator("kind") model Pet { kind: string; }
        namespace Cats {
          model PetBase {}
          model Pet {}
          model Cat extends Pets.Pet { kind: "cat"; friend: Pets.Pet; }
        }
      }`,
  };
  expect(await renderFiles(files, "pet.tsp")).toMatchInlineSnapshot(`
    "export namespace Pets {
      export interface PetBase {
        kind: string;
      }
      export type Pet = Cats.Cat | Dogs.Dog;
      export namespace Cats {
        export interface PetBase {
        }
        export interface Pet {
        }
        export interface Cat extends Pets.PetBase {
          kind: "cat";
          friend: Pets.Pet;
        }
      }
    }
    import type { Dogs } from "./dog.tsp";
    "
  `);
  expect(await renderFiles(files, "dog.tsp")).toMatchInlineSnapshot(`
    "export namespace Dogs {
      export interface Dog extends Pets.PetBase {
        kind: "dog";
      }
      export namespace Inner {
        export interface Pet {
          all: Pets.Pet;
        }
      }
    }
    import type { Pets } from "./pet.tsp";
    "
  `);
});

test("a namespace can hide both the model and its base", async () => {
  expect(
    await renderText(`
      @discriminator("kind") model Pet { kind: string; }
      namespace Cats {
        model PetBase {}
        model Pet {}
        model Cat extends global.Pet { kind: "cat"; friend: global.Pet; }
      }
    `),
  ).toMatchInlineSnapshot(`
    "export interface PetBase {
      kind: string;
    }
    export type Pet = Cats.Cat;
    export namespace Cats {
      export interface PetBase {
      }
      export interface Pet {
      }
      export interface Cat extends PetBase$1 {
        kind: "cat";
        friend: Pet$1;
      }
    }
    type PetBase$1 = PetBase;
    type Pet$1 = Pet;
    "
  `);
});

test("operations only have the properties that are visible", async () => {
  const text = await renderText(`
    import "@typespec/http";
    using Http;
    @discriminator("kind") model Pet { kind: string; @visibility(Lifecycle.Read) id: string; }
    model Cat extends Pet { kind: "cat"; }
    model Dog extends Pet { kind: "dog"; @visibility(Lifecycle.Create) secret: string; }
    @discriminator("type") model Event { type: string; }
    model Opened extends Event { type: "opened"; }
    model Closed extends Event { type: "closed"; @visibility(Lifecycle.Create) secret: string; }
    @post op create(@body pet: Pet): Pet;
    @get op read(): { events: Event[]; opened: Opened };
  `);
  expect(
    text
      .split("\n")
      .filter((line) =>
        /export type (Pet|Cat|Dog|Event|Opened|Closed)|^ +(output|pet): /.test(line),
      ),
  ).toMatchInlineSnapshot(`
    [
      "export type Pet = Cat | Dog;",
      "export type PetCreate = CatCreate | DogCreate;",
      "export type PetRead = Cat | DogRead;",
      "export type CatCreate = Omit<Cat, "id">;",
      "export type DogCreate = Omit<Dog, "id">;",
      "export type DogRead = Omit<Dog, "secret">;",
      "export type Event = Opened | Closed;",
      "export type EventRead = Opened | ClosedRead;",
      "export type ClosedRead = Omit<Closed, "secret">;",
      "    pet: PetCreate;",
      "  output: { status: 200; body: PetRead };",
      "  output: { status: 200; body: { events: EventRead[]; opened: Opened } };",
    ]
  `);
});

const project = {
  "src/index.ts": `
import type { Pet, ReadOutput } from "./main.tsp";
export const f = (pet: Pet): string => {
  switch (pet.kind) {
    case "cat": return pet.meow;
    case "dog": return pet.bark;
    default: return pet satisfies never;
  }
};
export const g = ({ body }: ReadOutput) => body.kind === "cat" ? body.meow : body.name;
export const wrong = (pet: Pet) => pet.kind === "cat" && pet.bark;
export const incomplete: Pet = { kind: "dog", name: "Pochi" };
`,
  "src/main.tsp": `
import "@typespec/http";
@discriminator("kind") model Pet { kind: string; name: string; friend?: Pet; }
model Cat extends Pet { kind: "cat"; meow: string; }
model Dog extends Pet { kind: "dog"; bark: string; }
op read(): Pet;
`,
};

test.each(["interface", "type"])("tsc narrows the union with declarationKind %s", async (kind) => {
  const files = {
    ...project,
    "tsconfig.json": tsconfig({ declarationKind: kind, entrypoint: "src/main.tsp" }),
  };
  expect((await createFixture(files).tsc()).replaceAll(/^ .*\n?/gm, "")).toMatchInlineSnapshot(`
    "src/index.ts(11,62): error TS2339: Property 'bark' does not exist on type 'Cat'.
    src/index.ts(12,14): error TS2322: Type '{ kind: "dog"; name: string; }' is not assignable to type 'Pet'.
    "
  `);
});

test("renaming reaches the model and the properties of all models in the union", async () => {
  const server = await LanguageServer.start(createFixture(project).dir);
  for (const file of Object.keys(project)) server.open(file);
  expect(await server.definition("src/index.ts", "(pet: |Pet")).toEqual(["src/main.tsp:3: Pet"]);
  const files = await server.rename("src/index.ts", "body.|name", "title");
  expect(files["src/main.tsp"]).toContain("title: string; friend");
  expect(files["src/index.ts"]).toContain('{ kind: "dog", title: "Pochi" }');
});

import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { renderFiles } from "./render.ts";

const options = { entrypoint: "src/main.tsp", declarationKind: "type" };

test("declares models and operations as type aliases", async () => {
  const text = `
    /** A pet. */
    model Pet { name: string; parent?: Pet; }
    model Dog extends Pet { barks: boolean; }
    model Puppy extends Dog { name: "Rex"; }
    model Empty {}
    enum Kind { A: "a" }
    namespace Admin { model Pet { outer: Dog; } }
    op read(id: string, limit?: int32 = 1): Pet;
    interface Pets { remove(id: string): void; }
  `;
  expect(await renderFiles({ "main.tsp": text }, "main.tsp", { declarationKind: "type" }))
    .toMatchInlineSnapshot(`
    "/** A pet. */
    export type Pet = {
      name: string;
      parent?: Pet;
    };
    export type Dog = Pet & {
      barks: boolean;
    };
    export type Puppy = Dog & {
      name: "Rex";
    };
    export type Empty = {
    };
    export type Kind = "a";
    export namespace Admin {
      export type Pet = {
        outer: Dog;
      };
    }
    export type read = {
      input: {
        id: string;
        limit?: number;
      };
      inputParsed: read["input"] & {
        limit: number;
      };
    };
    export type ReadInput = read["input"];
    export type ReadInputParsed = read["inputParsed"];
    export type Pets = {
      remove: {
        input: {
          id: string;
        };
        inputParsed: Pets["remove"]["input"];
      };
    };
    export type PetsRemoveInput = Pets["remove"]["input"];
    export type PetsRemoveInputParsed = Pets["remove"]["inputParsed"];
    type Inherited<T, K> = { [P in keyof T & K]: T[P] };
    type Subset<A extends B, B> = A;
    type Check = Subset<{ name: "Rex" }, Inherited<Dog, "name">>;
    "
  `);
});

test("type aliases are valid TypeScript", async () => {
  const project = createFixture({
    "tsconfig.json": tsconfig(options, { declaration: true, noUnusedLocals: true }),
    "src/main.tsp": `
      import "./other.tsp"; import "typespec-content-mapper"; import "@typespec/http";
      using TypeScript; using Http;
      model Pet { name: string; parent?: Pet; count?: numeric; \`a-b\`: string; }
      model Dog extends Pet { barks: boolean; count: int32; \`a-b\`: "x"; }
      model Inherited extends Other.Base { id: "fixed"; }
      model Open extends Pet { ...Record<string>; }
      @tsType("Date") model Moment {}
      model Event extends Moment { title: string; }
      model A extends Pet { kind: "a"; a: string; }
      model B extends Pet { kind: "b"; b: string; }
      union Either { A, B }
      namespace Admin { model Pet extends Dog { barks: true; } }
      interface Pets { @post create(@query limit?: int32 = 20, @body pet: Pet): Dog; }
    `,
    "src/other.tsp": `namespace Other; model Base { id: string; }`,
    "src/index.ts": `
      import type { Admin, Dog, Either, Event, Inherited, Pets } from "./main.tsp";
      export const record = (dog: Dog): Record<string, unknown> => dog;
      export const values = (dog: Dog): [string, number, "x"] => [dog.name, dog.count, dog["a-b"]];
      export const narrow = (either: Either) => (either.kind === "a" ? either.a : either.b);
      export const barks = (pet: Admin.Pet): true => pet.barks;
      export const time = (event: Event): number => event.getTime() + event.title.length;
      export const id = (value: Inherited): "fixed" => value.id;
      export const limit = (parsed: Pets["create"]["inputParsed"]): number => parsed.limit;
      export const created = (output: Pets["create"]["output"]): Dog => output.body;
    `,
  });
  expect(await project.tsc()).toBe("");
});

test.for(["interface", "type"])(
  "reports an override that does not fit with %s",
  async (declarationKind) => {
    const project = createFixture({
      "tsconfig.json": tsconfig({ ...options, declarationKind }),
      "src/main.tsp": `import "typespec-content-mapper"; using TypeScript;
model Base { at: string; }
model Child extends Base { @tsType("Date") at: string; }`,
      "src/index.ts": `export type { Child } from "./main.tsp";`,
    });
    expect(await project.tsc()).toMatch(
      declarationKind === "type"
        ? /^src\/main\.tsp\(3,44\): error TS2344: .*\n.*'at' are incompatible/
        : /^src\/main\.tsp\(3,7\): error TS2430: .*\n.*'at' are incompatible/,
    );
  },
);

test("tsc -b notices a change of the option", async () => {
  const project = createFixture({
    "src/main.tsp": `model Pet { name: string; }`,
    "src/index.ts": `
      import type { Pet } from "./main.tsp";
      export const record = (pet: Pet): Record<string, unknown> => pet;
    `,
  });
  expect(await project.tsc("-b")).toContain("Index signature for type 'string' is missing");
  project.write({ "tsconfig.json": tsconfig(options) });
  expect(await project.tsc("-b")).toBe("");
});

test("reports a wrong value on tsconfig.json", async () => {
  const project = createFixture({
    "tsconfig.json": tsconfig({ ...options, declarationKind: "class" }),
    "src/main.tsp": `model Pet { name: string; }`,
    "src/index.ts": `export {};`,
  });
  expect(await project.tsc()).toMatch(
    /^tsconfig\.json\(1,\d+\): error tsp5: 'declarationKind' must be 'interface' or 'type'\./,
  );
});

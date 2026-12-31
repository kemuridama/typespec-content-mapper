import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { renderFiles } from "./render.ts";

const text = `
  import "@typespec/http";
  import "../../../lib/main.tsp";
  using Http;
  model Pet { name: string; tags?: string[]; matrix: int32[][]; pair: [string, int32[]]; }
  model Dog extends Pet { owner: { ids: (string | int32)[] } | null; }
  model Names is string[];
  model Open is Record<string[]>;
  @discriminated union Event { pet: Pet, dog: Dog }
  model Custom { @TypeScript.tsType("Date[]") dates: string[]; }
  alias Pets = Pet[];
  @route("/a") @post op create(@query limit?: int32 = 1, @body pets: Pet[]): Pet[] | null;
`;

test("makes properties readonly", async () => {
  expect(await renderFiles({ "main.tsp": text }, "main.tsp", { readonlyProperties: true }))
    .toMatchInlineSnapshot(`
    "export interface Pet {
      readonly name: string;
      readonly tags?: string[];
      readonly matrix: number[][];
      readonly pair: [string, number[]];
    }
    export interface Dog extends Pet {
      readonly owner: { readonly ids: (string | number)[] } | null;
    }
    export type Names = string[];
    export interface Open {
      readonly [key: string]: string[];
    }
    export type Event = { readonly kind: "pet"; readonly value: Pet } | { readonly kind: "dog"; readonly value: Dog };
    export interface Custom {
      readonly dates: Date[];
    }
    export type Pets = Pet[];
    export interface create {
      method: "post";
      path: "/a";
      pathname: "/a";
      input: {
        readonly limit?: number;
        readonly pets: Pet[];
      };
      parsedInput: create["input"] & {
        readonly limit: number;
      };
      output: { readonly status: 200; readonly body: Pet[] | null };
      error: never;
    }
    export type CreateMethod = create["method"];
    export type CreatePath = create["path"];
    export type CreatePathname = create["pathname"];
    export type CreateInput = create["input"];
    export type CreateParsedInput = create["parsedInput"];
    export type CreateOutput = create["output"];
    export type CreateError = create["error"];
    /** All operations of the program. */
    export interface Operations {
      create: create;
    }
    "
  `);
});

test("makes arrays readonly", async () => {
  expect(await renderFiles({ "main.tsp": text }, "main.tsp", { readonlyArrays: true }))
    .toMatchInlineSnapshot(`
    "export interface Pet {
      name: string;
      tags?: readonly string[];
      matrix: readonly (readonly number[])[];
      pair: readonly [string, readonly number[]];
    }
    export interface Dog extends Pet {
      owner: { ids: readonly (string | number)[] } | null;
    }
    export type Names = readonly string[];
    export interface Open {
      [key: string]: readonly string[];
    }
    export type Event = { kind: "pet"; value: Pet } | { kind: "dog"; value: Dog };
    export interface Custom {
      dates: Date[];
    }
    export type Pets = readonly Pet[];
    export interface create {
      method: "post";
      path: "/a";
      pathname: "/a";
      input: {
        limit?: number;
        pets: readonly Pet[];
      };
      parsedInput: create["input"] & {
        limit: number;
      };
      output: { status: 200; body: readonly Pet[] | null };
      error: never;
    }
    export type CreateMethod = create["method"];
    export type CreatePath = create["path"];
    export type CreatePathname = create["pathname"];
    export type CreateInput = create["input"];
    export type CreateParsedInput = create["parsedInput"];
    export type CreateOutput = create["output"];
    export type CreateError = create["error"];
    /** All operations of the program. */
    export interface Operations {
      create: create;
    }
    "
  `);
});

test.for(["interface", "type"])("TypeScript rejects changes with %s", async (declarationKind) => {
  const project = createFixture({
    "src/index.ts": `
      import type { Dog, Open } from "./main.tsp";
      export const dog: Dog = { name: "Rex", tags: ["a"], pair: ["", 1] };
      export const read = (open: Open) => [open.name, open["other"], ...open.tags];
      dog.name = "Rex";
      dog.tags.push("b");
      dog.pair[0] = "";
    `,
    "src/main.tsp": `
      model Pet { name: string; tags: string[]; pair: [string, int32]; }
      model Dog extends Pet { name: "Rex"; tags: ("a" | "b")[]; }
      model Open extends Pet { ...Record<string>; }
    `,
    "tsconfig.json": tsconfig(
      {
        declarationKind,
        entrypoint: "src/main.tsp",
        readonlyArrays: true,
        readonlyProperties: true,
      },
      { declaration: true, noUnusedLocals: true },
    ),
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2540", "error TS2339", "error TS2540"]);
});

test("reports a wrong value on tsconfig.json", async () => {
  const project = createFixture({
    "src/index.ts": `export {};`,
    "src/main.tsp": `model Pet { name: string; }`,
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp", readonlyArrays: "yes" }),
  });
  expect(await project.tsc()).toMatch(
    /^tsconfig\.json\(1,\d+\): error tsp5: 'readonlyArrays' must be true or false\./,
  );
});

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";

const files = {
  "src/common.tsp": `namespace Shop; model Timestamps { createdAt: utcDateTime; }`,
  "src/index.ts": `
    import type { Pet } from "./pet.tsp";
    export const createdAt = (pet: Pet): string => pet.createdAt;
  `,
  "src/main.tsp": `import "./common.tsp"; import "./pet.tsp";`,
  // Relies on main.tsp to load common.tsp.
  "src/pet.tsp": `namespace Shop; model Pet { name: string; ...Timestamps; }`,
};

test("checks TypeScript against the imported types", async () => {
  const project = createFixture(files);
  expect(await project.tsc()).toBe("");

  project.write({
    "src/index.ts": `import type { Pet } from "./pet.tsp";
export const pet: Pet = { name: 1, createdAt: "" };`,
  });
  expect(await project.tsc()).toBe(
    "src/index.ts(2,27): error TS2322: Type 'number' is not assignable to type 'string'.",
  );
});

test.for([["-b"], ["-p", "."]])(
  "tsc %s notices a change in an indirect dependency",
  async (args) => {
    const project = createFixture(files);
    expect(await project.tsc(...args)).toBe("");

    project.write({ "src/common.tsp": files["src/common.tsp"].replace("createdAt", "createdOn") });
    expect(await project.tsc(...args)).toContain(
      "Property 'createdAt' does not exist on type 'Pet'",
    );

    project.write({ "src/common.tsp": files["src/common.tsp"] });
    expect(await project.tsc(...args)).toBe("");
  },
);

test("tsc -b notices when a missing import appears", async () => {
  const { "src/common.tsp": common, ...rest } = files;
  const project = createFixture(rest);
  expect(await project.tsc("-b")).toContain("import-not-found");

  project.write({ "src/common.tsp": common });
  expect(await project.tsc("-b")).toBe("");
});

test("reports a TypeSpec error at its position", async () => {
  const project = createFixture({
    ...files,
    "src/pet.tsp": `namespace Shop;\n// 絵文字 🐈 の後でも位置がずれない\nmodel Pet { /* 🐈 */ age: int33; ...Timestamps; }`,
  });
  expect(await project.tsc()).toMatch(/^src\/pet\.tsp\(3,27\): error tsp1: invalid-ref: .*int33/);
});

test("reports a TypeSpec error in a file that TypeScript does not load", async () => {
  const project = createFixture({
    ...files,
    "api/main.tsp": `import "../src/main.tsp"; model Broken { a: int33; }`,
    "tsconfig.json": tsconfig({ entrypoint: "api/main.tsp" }),
  });
  expect(await project.tsc()).toMatch(
    /^tsconfig\.json.*error tsp4: .*'api\/main\.tsp': invalid-ref/,
  );
});

test("reports a file that the entry point does not reach", async () => {
  const project = createFixture({ ...files, "src/main.tsp": `import "./common.tsp";` });
  expect(await project.tsc()).toMatch(
    /^src\/pet\.tsp\(1,1\): error tsp2: This file is not part of the TypeSpec program\./,
  );
});

test("uses main.tsp next to tsconfig.json by default", async () => {
  const project = createFixture({
    ...files,
    "main.tsp": `import "./src/main.tsp";`,
    "tsconfig.json": tsconfig(undefined),
  });
  expect(await project.tsc()).toBe("");
});

test("accepts a directory as the entry point", async () => {
  const project = createFixture({ ...files, "tsconfig.json": tsconfig({ entrypoint: "src" }) });
  expect(await project.tsc()).toBe("");
});

test("reports a wrong entry point on tsconfig.json", async () => {
  const project = createFixture({
    ...files,
    "tsconfig.json": tsconfig({ entrypoint: "nope.tsp" }),
  });
  expect(await project.tsc()).toMatch(
    /^tsconfig\.json\(1,\d+\): error tsp3: .*nope\.tsp' does not exist/,
  );

  project.write({ "tsconfig.json": tsconfig(undefined) });
  expect(await project.tsc()).toMatch(/error tsp3: .*Set the 'entrypoint' option/);
});

test("emits declaration files", async () => {
  const project = createFixture({
    ...files,
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }, { declaration: true }),
  });
  expect(await project.tsc()).toBe("");
  // The declarations stand on their own, without the .tsp files and the mapper.
  mkdirSync(join(project.dir, "consumer"));
  rmSync(join(project.dir, "src"), { recursive: true });
  project.write({
    "consumer/index.ts": `import { createdAt } from "../dist/index.js";
export const bad: number = createdAt({ name: "", createdAt: "" });`,
    "consumer/tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "nodenext",
        noEmit: true,
        skipLibCheck: false,
        strict: true,
        types: [],
      },
    }),
  });
  expect(await project.tsc("-p", "consumer")).toBe(
    "consumer/index.ts(2,14): error TS2322: Type 'string' is not assignable to type 'number'.",
  );
});

test("generated modules are valid TypeScript", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { Closed, Either, Forest, Open, Pet, delete_ } from "./main.tsp";
      export const names = (pet: Pet): string => pet.x.outer.y.outer.other.name;
      export const leaf = (forest: Forest) => forest.trees[0]!.children[0]!.value.length;
      export const open: Open = { id: "", count: 1, flag: true, more: "x" };
      export const closed: Closed = { id: "", count: 1 };
      export const narrow = (either: Either) => (either.kind === "a" ? either.a : either.b);
      export const type = (value: delete_) => value["content-type"];
    `,
    "src/main.tsp": `
      import "./other.tsp";
      namespace Shop;
      model \`delete\` { \`content-type\`: string; }
      model Pet { x: Admin.Pet; y: Admin.Audit.Log; other: Other.Pet; }
      namespace Admin {
        model Pet { outer: Shop.Pet; self?: Admin.Pet; }
        namespace Audit { model Log { outer: Shop.Pet; } }
      }
      model Tree<T> { value: T; children: Tree<T>[]; }
      model Forest { trees: Tree<string>[]; }
      model Base { id: string; count: numeric; }
      model Open extends Base { ...Record<string>; flag?: boolean; }
      model Closed extends Base { count: int32; }
      enum Kind { A: "a", B: "b" }
      model A { kind: Kind.A; a: string; }
      model B { kind: Kind.B; b: string; }
      union Either { A, B }
    `,
    "src/other.tsp": `namespace Other; model Pet { name: string; }`,
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }, { declaration: true }),
  });
  expect(await project.tsc()).toBe("");
});

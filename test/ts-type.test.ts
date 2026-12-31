import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";

const kind = `
export const Kind = { MEMBER: "member", ADMIN: "admin" } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
`;

const kindFiles = (declaration: string) => ({
  "src/api/main.tsp": `import "typespec-content-mapper"; import "./user.tsp";`,
  "src/api/user.tsp": `using TypeScript;\n${declaration}\nmodel User { kind: Kind; }`,
  "src/index.ts": `
      import type { User, Kind as ApiKind } from "./api/user.tsp";
      import { Kind } from "./lib/kind.ts";
      export const user: User = { kind: Kind.ADMIN };
      export const kind: Kind = user.kind;
      export const apiKind: ApiKind = Kind.MEMBER;
    `,
  "src/lib/kind.ts": kind,
  "tsconfig.json": tsconfig(
    { entrypoint: "src/api/main.tsp" },
    { declaration: true, noUnusedLocals: true },
  ),
});

const enumKind = `@tsType("Kind", "../lib/kind.ts")\nenum Kind { MEMBER: "member", ADMIN: "admin" }`;
const unionKind = `@tsType("Kind", "../lib/kind.ts")\nunion Kind { "member", "admin" }`;

test.for([
  ["enum", enumKind],
  ["union", unionKind],
  ["enum without a named type", enumKind.replace(`"Kind"`, `"(typeof Kind)[keyof typeof Kind]"`)],
] as const)("maps an %s to a type derived from a constant", async ([, declaration]) => {
  const project = createFixture(kindFiles(declaration));
  expect(await project.tsc()).toBe("");
});

test("reports values that only one side has", async () => {
  const files = kindFiles(enumKind.replace(`ADMIN: "admin"`, `ADMIN: "admin", GUEST: "guest"`));
  const project = createFixture(files);
  expect(await project.tsc()).toMatch(
    /^src\/api\/user\.tsp\(3,47\): error TS2344: Type '"guest"'.*$/m,
  );

  project.write(kindFiles(enumKind.replace(`, ADMIN: "admin"`, "")));
  expect(await project.tsc()).toMatch(/^src\/api\/user\.tsp\(3,6\): error TS2344: [^]*"admin"/m);

  project.write(kindFiles(unionKind.replace(`"admin"`, `"guest"`)));
  const output = await project.tsc();
  expect(output).toMatch(/^src\/api\/user\.tsp\(3,24\): error TS2344/m);
  expect(output).toMatch(/^src\/api\/user\.tsp\(3,7\): error TS2344/m);
});

test("does not check a union that is open to other values", async () => {
  const project = createFixture({
    ...kindFiles(`@tsType("Kind", "../lib/kind.ts") union Kind { "member", string }`),
  });
  expect(await project.tsc()).toBe("");
});

test("maps enums to TypeScript enums and numeric constants", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { Item } from "./main.tsp";
      import { Level, Native } from "./lib.ts";
      export const item: Item = { native: Native.A, level: Level.HIGH };
    `,
    "src/lib.ts": `
      export enum Native { A = "a", B = "b" }
      export const Level = { LOW: 1, HIGH: 2 } as const;
    `,
    "src/main.tsp": `
      import "typespec-content-mapper"; using TypeScript;
      @tsType("Native", "./lib.ts") enum Native { A: "a", B: "b" }
      @tsType("(typeof Level)[keyof typeof Level]", "./lib.ts") enum Level { LOW: 1, HIGH: 2 }
      model Item { native: Native; level: Level; }
    `,
  });
  expect(await project.tsc()).toBe("");
});

test("maps scalars, models, properties and built-in types", async () => {
  const project = createFixture({
    "src/api/common.tsp": `
      using TypeScript;
      namespace Shop;
      @tsType("Brand<string, 'Brand'>", "../lib/brand.ts") scalar PetId extends string;
      scalar DogId extends PetId;
      scalar Created extends utcDateTime;
      @tsType("GeoPoint", "../lib/brand.ts") model Location { raw: string; }
      model Place extends Location { name: string; }
      model Base {
        @tsType("Brand<string, 'Rev'>", "../lib/brand.ts") rev: string;
        @tsType("(value: string) => void") callback: string | null;
        createdAt: Created;
        @encode("unixTimestamp", int32) seconds: utcDateTime;
      }
    `,
    // The decorated property is spread into a file of another directory.
    "src/api/deep/order.tsp": `
      namespace Shop;
      model Order { ...Base; id: DogId; at?: Location; big: int64; small: int32; }
    `,
    "src/index.ts": `
      import type { Order } from "./api/deep/order.tsp";
      import type { Place } from "./api/common.tsp";
      import type { Brand } from "./lib/brand.ts";
      export const check = (order: Order, place: Place) => {
        const id: Brand<string, "Brand"> = order.id;
        const rev: Brand<string, "Rev"> = order.rev;
        const dates: Date[] = [order.createdAt, order.seconds];
        const lat: number | undefined = order.at?.lat;
        const total: [bigint, number] = [order.big, order.small];
        order.callback("x");
        return [id, rev, dates, lat, total, place.lat, place.name];
      };
    `,
    "src/lib/brand.ts": `
      export type Brand<T, K extends string> = T & { readonly brand: K };
      export interface GeoPoint { lat: number; lng: number }
      export class Handler {}
    `,
    "src/main.tsp": `
      import "typespec-content-mapper"; import "./api/common.tsp"; import "./api/deep/order.tsp";
      @@TypeScript.tsType(TypeSpec.utcDateTime, "Date");
      @@TypeScript.tsType(TypeSpec.int64, "bigint");
    `,
  });
  expect(await project.tsc()).toBe("");
});

test("scalars and aliases name the branded types of a template", async () => {
  const project = createFixture({
    "src/api/ids.tsp": `
      import "typespec-content-mapper";
      @TypeScript.tsType("Brand<string, '\${Name}'>", "../lib/brand.ts")
      scalar Branded<Name extends valueof string> extends string;
      scalar PetId extends Branded<"PetId">;
      alias UserId = Branded<"UserId">;
    `,
    "src/index.ts": `
      import type { PetId, UserId } from "./api/ids.tsp";
      import type { Pet } from "./main.tsp";
      export const right = (pet: Pet): [PetId, UserId] => [pet.id, pet.owner];
      export const wrong = (pet: Pet): PetId => pet.owner;
    `,
    "src/lib/brand.ts": `export type Brand<T, K extends string> = T & { readonly brand: K };`,
    "src/main.tsp": `import "./api/ids.tsp"; model Pet { id: PetId; owner: UserId; }`,
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322"]);
});

test("reports a wrong type or module at the decorator", async () => {
  const project = createFixture(kindFiles(enumKind.replace(`"Kind"`, `"Kinds"`)));
  expect(await project.tsc()).toMatch(/^src\/api\/user\.tsp\(2,10\): error TS2\d+: .*'Kinds'/m);

  project.write(kindFiles(enumKind.replace("kind.ts", "nope.ts")));
  expect(await project.tsc()).toMatch(/^src\/api\/user\.tsp\(2,17\): error TS2307: .*nope\.ts/m);

  project.write(kindFiles(enumKind.replace(`"Kind", "../lib/kind.ts"`, `"Nope"`)));
  expect(await project.tsc()).toMatch(/^src\/api\/user\.tsp\(2,10\): error TS2304: .*'Nope'/m);

  project.write(kindFiles(enumKind.replace(`"Kind"`, `"string"`)));
  expect(await project.tsc()).toMatch(
    /^src\/api\/user\.tsp\(2,9\): error tsp1: .*has no name to import/m,
  );
});

/** Runs `tsp compile` and returns its diagnostics and their related locations, one per line. */
const tspCompile = (dir: string, entrypoint = "src/api/main.tsp"): string[] => {
  const root = resolve(import.meta.dirname, "..");
  const tsp = join(root, "node_modules/@typespec/compiler/cmd/tsp.js");
  const args = [tsp, "compile", entrypoint, "--no-emit", "--pretty=false"];
  const { stdout } = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
  const lines = stdout.split("\n").filter((line) => /:\d+:\d+ - |^(?:error|warning) /.test(line));
  if (lines.length === 0) expect(stdout).toContain("Compilation completed successfully");
  return lines;
};

test("does not get in the way of tsp compile", () => {
  expect(tspCompile(createFixture(kindFiles(enumKind)).dir)).toEqual([]);
});

const referenceFiles = {
  "node_modules/money/index.d.ts": "export declare class Money { cents: number }",
  "node_modules/money/package.json": JSON.stringify({ name: "money", types: "index.d.ts" }),
  "src/globals.ts": "export {}; declare global { interface FromModule { a: 1 } }",
  "src/lib/brand.ts": `
    export type Brand<T, K extends string> = T & { readonly brand: K };
    type Hidden = 1;
  `,
  "src/types.d.ts": "interface Ambient { a: 1 }",
};
const referenceConfig = tsconfig(
  { entrypoint: "src/api/main.tsp" },
  { noUnusedLocals: true, paths: { "@/*": ["./src/*"] } },
);
const scalars = (...args: string[]) =>
  [
    `import "typespec-content-mapper"; using TypeScript;`,
    ...args.map((arg, index) => `@tsType(${arg}) scalar S${index} extends string;`),
  ].join("\n");
const validTypes = [
  `"Brand<string, 'A'>", "../lib/brand.ts"`,
  `"Brand<string, 'A'>", "@/lib/brand.ts"`,
  `"Money", "money"`,
  `"Date"`,
  `"Ambient"`,
  `"FromModule"`,
];

test("tsp compile accepts modules, packages, paths and global types", () => {
  const project = createFixture({
    ...referenceFiles,
    "src/api/main.tsp": scalars(...validTypes),
    "tsconfig.json": referenceConfig,
  });
  expect(tspCompile(project.dir)).toEqual([]);
});

test("tsp compile reports missing types and modules at the decorator", () => {
  const project = createFixture({
    ...referenceFiles,
    "src/api/main.tsp": scalars(
      `"Brands<string, 'A'>", "../lib/brand.ts"`,
      `"Hidden", "../lib/brand.ts"`,
      `"Brand<string>", "../lib/brand.ts"`,
      `"Brand<string, 'A'>", "../lib/nope.ts"`,
      `"Money", "moneys"`,
      `"Datee"`,
      `"Array<string"`,
      ...validTypes,
    ),
    "tsconfig.json": referenceConfig,
  });
  const found = tspCompile(project.dir).map((line) =>
    line.replace(
      /^.*main\.tsp:(\d+:\d+) - (\w+) \S+unresolved-ts-type: .*\((TS\d+)\)$/,
      "$1 $2 $3",
    ),
  );
  expect(found).toEqual([
    "2:9 error TS2724",
    "3:9 error TS2459",
    "4:9 error TS2314",
    "5:31 error TS2307",
    "6:18 error TS2307",
    "7:9 error TS2552",
    "8:9 error TS1005",
  ]);
});

test("tsp compile finds the configuration through references, and is silent without one", () => {
  const files = {
    ...referenceFiles,
    "src/api/main.tsp": scalars(`"Nope", "@/lib/brand.ts"`, ...validTypes),
    "tsconfig.app.json": referenceConfig,
    "tsconfig.json": JSON.stringify({ files: [], references: [{ path: "./tsconfig.app.json" }] }),
  };
  const project = createFixture(files);
  expect(tspCompile(project.dir)).toEqual([expect.stringMatching(/:2:9 .*'Nope'/)]);

  project.write({ "tsconfig.json": JSON.stringify({ include: ["src"] }) });
  expect(tspCompile(project.dir)).toEqual([]);
});

test("tsp compile shows where a template with a missing type is used", () => {
  const project = createFixture({
    ...referenceFiles,
    "src/api/main.tsp": `import "typespec-content-mapper"; using TypeScript;
@tsType("\${Name}", "../lib/brand.ts") scalar Id<Name extends valueof string> extends string;
model Box<Name extends valueof string> { @tsType("\${Name}", "../lib/brand.ts") value: string }
scalar Nested<Name extends valueof string> extends Id<Name>;
scalar A extends Id<"NopeA">;
scalar B extends Nested<"NopeB">;
model C { ...Box<"NopeC"> }
model D is Box<"NopeD">;
`,
    "tsconfig.json": referenceConfig,
  });
  const found = tspCompile(project.dir).map((line) =>
    line
      .replace(
        /^\s*\S*main\.tsp:(\d+:\d+) - (?:error \S+\/(\S+): .*?'(\w+)'.*|occurred .*)$/,
        "$1 $2 $3",
      )
      .trim(),
  );
  // A line without a code is where the template of the error above it is used.
  expect(found).toEqual([
    "2:9 unresolved-ts-type NopeA",
    "5:18",
    "2:9 unresolved-ts-type NopeB",
    "4:52",
    "6:18",
    "3:50 unresolved-ts-type NopeC",
    "7:14",
    "3:50 unresolved-ts-type NopeD",
    "8:12",
  ]);

  project.write({
    "src/api/main.tsp": `import "typespec-content-mapper"; using TypeScript;
@tsType("\${Name}", "../lib/brand.ts") scalar Id<Name extends valueof string> extends string;
scalar A extends Id<"string">;
`,
  });
  expect(tspCompile(project.dir)).toEqual([
    expect.stringMatching(/:2:9 .*invalid-ts-type/),
    expect.stringMatching(/:3:18 - occurred while instantiating template/),
  ]);
});

test("tsc reports a missing type only once", async () => {
  const project = createFixture(kindFiles(enumKind.replace(`"Kind"`, `"Kinds"`)));
  expect(await project.tsc()).not.toContain("unresolved-ts-type");
});

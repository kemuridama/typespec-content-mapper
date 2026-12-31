import { expect, test } from "vitest";
import { renderFiles, renderText } from "./render.ts";

test("models", async () => {
  expect(
    await renderText(`
      namespace Shop;
      /** A pet. */
      model Pet {
        /**
         * Shown in lists.
         * Not unique.
         */
        name: string;
        nickname?: string;
        \`content-type\`: "a" | "b";
        tags: string[];
        matrix: int32[][];
        mixed: (string | int32)[];
        parent: Pet | null;
        scores: Record<float32>;
        owner: { id: string; age?: int32 };
        pair: [string, int32];
        anything: unknown;
        fixed: true;
        ratio: 1.5;
        gone: never;
      }
      model Empty {}
      model Dog extends Pet { barks: boolean; }
      model Copy is Pet { extra: string; }
      model Names is string[];
      op read(): Pet;
    `),
  ).toMatchInlineSnapshot(`
    "/** A pet. */
    export interface Pet {
      /**
       * Shown in lists.
       * Not unique.
       */
      name: string;
      nickname?: string;
      "content-type": "a" | "b";
      tags: string[];
      matrix: number[][];
      mixed: (string | number)[];
      parent: Pet | null;
      scores: { [key: string]: number };
      owner: { id: string; age?: number };
      pair: [string, number];
      anything: unknown;
      fixed: true;
      ratio: 1.5;
    }
    export interface Empty {
    }
    export interface Dog extends Pet {
      barks: boolean;
    }
    /** A pet. */
    export interface Copy {
      /**
       * Shown in lists.
       * Not unique.
       */
      name: string;
      nickname?: string;
      "content-type": "a" | "b";
      tags: string[];
      matrix: number[][];
      mixed: (string | number)[];
      parent: Pet | null;
      scores: { [key: string]: number };
      owner: { id: string; age?: number };
      pair: [string, number];
      anything: unknown;
      fixed: true;
      ratio: 1.5;
      extra: string;
    }
    export type Names = string[];
    export interface read {
      input: {};
      parsedInput: read["input"];
      output: Pet;
    }
    export type ReadInput = read["input"];
    export type ReadParsedInput = read["parsedInput"];
    export type ReadOutput = read["output"];
    /** All operations of the program. */
    export interface Operations {
      read: read;
    }
    "
  `);
});

test("scalars follow the JSON representation", async () => {
  expect(
    await renderText(`
      scalar Id extends string;
      scalar UserId extends Id;
      scalar Opaque;
      @encode("unixTimestamp", int32) scalar Epoch extends utcDateTime;
      model All {
        id: UserId; opaque: Opaque; epoch: Epoch;
        i64: int64; price: decimal; f: float32; b: boolean; url: url; bytes: bytes;
        date: plainDate; time: plainTime; utc: utcDateTime; offset: offsetDateTime; dur: duration;
        unix: unixTimestamp32;
        @encode(string) big: int64;
        @encode("unixTimestamp", int32) at: utcDateTime | null;
        @encode("seconds", float32) took?: duration;
        @encode(ArrayEncoding.commaDelimited) list: string[];
        @encodedName("application/json", "json_name") renamed: string;
      }
    `),
  ).toMatchInlineSnapshot(`
    "export type Id = string;
    export type UserId = string;
    export type Opaque = unknown;
    export type Epoch = number;
    export interface All {
      id: UserId;
      opaque: Opaque;
      epoch: Epoch;
      i64: number;
      price: number;
      f: number;
      b: boolean;
      url: string;
      bytes: string;
      date: string;
      time: string;
      utc: string;
      offset: string;
      dur: string;
      unix: number;
      big: string;
      at: number | null;
      took?: number;
      list: string;
      json_name: string;
    }
    "
  `);
});

test("enums and unions", async () => {
  expect(
    await renderText(`
      /** Kind of user. */
      enum Kind { Member: "member", Admin: "admin", other }
      enum Level { Low: 1, High: 2 }
      enum Wire { @encodedName("application/json", "ready") READY }
      union Shape { circle: "circle", "square", string }
      union Account { Admin, Member }
      model Admin { kind: Kind.Admin; level: Level; }
      model Member { kind: Kind.Member; shape: Shape; }
      @discriminated union Event { admin: Admin, member: Member }
      @discriminated(#{ envelope: "none" }) union Flat { x: X, y: Y }
      model X { kind: "x" } model Y { kind: "y" }
    `),
  ).toMatchInlineSnapshot(`
    "/** Kind of user. */
    export type Kind = "member" | "admin" | "other";
    export type Level = 1 | 2;
    export type Wire = "ready";
    export type Shape = "circle" | "square" | string;
    export type Account = Admin | Member;
    export interface Admin {
      kind: "admin";
      level: Level;
    }
    export interface Member {
      kind: "member";
      shape: Shape;
    }
    export type Event = { kind: "admin"; value: Admin } | { kind: "member"; value: Member };
    export type Flat = X | Y;
    export interface X {
      kind: "x";
    }
    export interface Y {
      kind: "y";
    }
    "
  `);
});

test("templates are expanded", async () => {
  expect(
    await renderText(`
      model Page<T> { items: T[]; next?: string; }
      model Tree<T> { value: T; children: Tree<T>[]; }
      union Nested<T> { T, Nested<T>[] }
      model Pet { name: string; }
      model PetPage is Page<Pet>;
      model NamedPage extends Page<Pet> { title: string; }
      model Uses { page: Page<Pet>; tree: Tree<Pet>; nested: Nested<int32>; partial: OptionalProperties<Pet>; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      name: string;
    }
    export interface PetPage {
      items: Pet[];
      next?: string;
    }
    export interface NamedPage {
      items: Pet[];
      next?: string;
      title: string;
    }
    export interface Uses {
      page: { items: Pet[]; next?: string };
      tree: Tree;
      nested: Nested;
      partial: { name?: string };
    }
    type Tree = { value: Pet; children: Tree[] };
    type Nested = number | Nested[];
    "
  `);
});

test("aliases", async () => {
  const files = {
    "main.tsp": `
      import "./other.tsp";
      model Pet { name: string; }
      model Page<T> { items: T[]; }
      /** Pets, page by page. */
      alias PetPage = Page<Pet>;
      alias Same = Pet;
      alias Mixed = string | Pet[];
      alias Shape = { pet: Same };
      alias Loop = { children: Loop[] };
      alias List<T> = T[];
      alias Pets = List<Pet>;
      alias Far = Other.Pet;
      alias \`my-name\` = Pet.name;
      op read(): Pet;
      interface Reads { read(): Pet; }
      alias ReadAlias = read;
      alias ReadsAlias = Reads;
      alias OtherAlias = Other;
      namespace Inner { alias Pet = global.Pet; }
      namespace Nothing { alias ReadAlias = read; }
    `,
    "other.tsp": `namespace Other; model Pet {}`,
  };
  expect(await renderFiles(files)).toMatchInlineSnapshot(`
    "export interface Pet {
      name: string;
    }
    /** Pets, page by page. */
    export type PetPage = { items: Pet[] };
    export type Same = Pet;
    export type Mixed = string | Pet[];
    export type Shape = { pet: Pet };
    export type Loop = Anonymous;
    export type Pets = Pet[];
    export type Far = Pet$1;
    export type my_name = string;
    export interface read {
      input: {};
      parsedInput: read["input"];
      output: Pet;
    }
    export type ReadInput = read["input"];
    export type ReadParsedInput = read["parsedInput"];
    export type ReadOutput = read["output"];
    export interface Reads {
      read: {
        input: {};
        parsedInput: Reads["read"]["input"];
        output: Pet;
      };
    }
    export type ReadsReadInput = Reads["read"]["input"];
    export type ReadsReadParsedInput = Reads["read"]["parsedInput"];
    export type ReadsReadOutput = Reads["read"]["output"];
    export namespace Inner {
      export type Pet = Pet$2;
    }
    /** All operations of the program. */
    export interface Operations {
      read: read;
      Reads: Reads;
    }
    type Anonymous = { children: Anonymous[] };
    type Pet$2 = Pet;
    import type { Pet as Pet$1 } from "./other.tsp";
    "
  `);
});

test("index signatures accept the declared properties", async () => {
  expect(
    await renderText(`
      model Open { ...Record<string>; count?: int32; }
      model Strict is Record<string> { name: string; }
      model Derived extends Strict { more?: string; }
      model Any is Record<unknown> { name: string; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Open {
      count?: number;
      [key: string]: string | number | undefined;
    }
    export interface Strict {
      name: string;
      [key: string]: string;
    }
    export interface Derived {
      name: string;
      more?: string;
      [key: string]: string | undefined;
    }
    export interface Any {
      name: string;
      [key: string]: unknown;
    }
    "
  `);
});

test("namespace blocks become namespaces", async () => {
  expect(
    await renderText(`
      namespace Shop;
      model Pet { x: Admin.Pet; y: Admin.Audit.Log; }
      namespace Admin {
        model Pet { outer: Shop.Pet; self: Admin.Pet; }
        namespace Audit { model Log { pet: Pet; outer: Shop.Pet; } }
      }
      namespace A.B { model C {} }
      namespace OnlyOps { op ping(): void; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Pet {
      x: Admin.Pet;
      y: Admin.Audit.Log;
    }
    export namespace Admin {
      export interface Pet {
        outer: Pet$1;
        self: Pet;
      }
      export namespace Audit {
        export interface Log {
          pet: Pet;
          outer: Pet$1;
        }
      }
    }
    export namespace A {
      export namespace B {
        export interface C {
        }
      }
    }
    export namespace OnlyOps {
      export interface ping {
        input: {};
        parsedInput: ping["input"];
        output: undefined;
      }
      export type PingInput = ping["input"];
      export type PingParsedInput = ping["parsedInput"];
      export type PingOutput = ping["output"];
    }
    /** All operations of the program. */
    export interface Operations {
      "OnlyOps.ping": OnlyOps.ping;
    }
    type Pet$1 = Pet;
    "
  `);
});

test("references to other files are imported without name clashes", async () => {
  const files = {
    "a/pet.tsp": `namespace A; model Pet {} enum Color { red, blue }`,
    "b/pet.tsp": `namespace B; model Pet {} namespace Inner { model Deep {} }`,
    "main.tsp": `import "./a/pet.tsp"; import "./b/pet.tsp"; import "./user.tsp";`,
    "user.tsp": `namespace C; model Pet { a: A.Pet; b: B.Pet; deep: B.Inner.Deep; red: A.Color.red; }`,
  };
  expect(await renderFiles(files, "user.tsp")).toMatchInlineSnapshot(`
    "export interface Pet {
      a: Pet$1;
      b: Pet$2;
      deep: Inner.Deep;
      red: "red";
    }
    import type { Pet as Pet$1 } from "./a/pet.tsp";
    import type { Pet as Pet$2, Inner } from "./b/pet.tsp";
    "
  `);
});

test("names that TypeScript cannot declare are adjusted", async () => {
  expect(
    await renderText("model `my-model` {} model `delete` { a: `my-model`; constructor: string; }"),
  ).toMatchInlineSnapshot(`
    "export interface my_model {
    }
    export interface delete_ {
      a: my_model;
      constructor: string;
    }
    "
  `);
});

test("library types are expanded in place", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      model Failure { ...TypeSpec.Http.NotFoundResponse; auth: TypeSpec.Http.AuthType; body: TypeSpec.Http.File; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Failure {
      /** The status code. */
      statusCode: 404;
      auth: "http" | "apiKey" | "oauth2" | "openIdConnect" | "noAuth";
      body: { contentType?: string; filename?: string; contents: string };
    }
    "
  `);
});

test("@tsType", async () => {
  const files = {
    "api/shared.tsp": `
      @TypeScript.tsType("Kind", "../lib/kind.ts") enum Kind { A: "a", B: "b" }
      model Base { @TypeScript.tsType("default", "pkg") value: string; }
    `,
    "api/user.tsp": `
      using TypeScript;
      namespace Users;
      @tsType("Kind[\\"x\\"] | Kind", "../lib/kind.ts") model Kind {}
      model User extends Base {
        kind: Kind;
        @tsType("Lib.Kind[]", "#lib") lib: string;
        @tsType("(a: Date) => void") handler?: string;
      }
    `,
    "main.tsp": `import "../../../lib/main.tsp"; import "./api/user.tsp"; import "./api/shared.tsp";`,
  };
  expect(await renderFiles(files, "api/user.tsp")).toMatchInlineSnapshot(`
    "export type Kind = Kind$1["x"] | Kind$1;
    export interface User extends Base {
      kind: Kind;
      lib: Lib.Kind[];
      handler?: ((a: Date) => void);
    }
    import type { Kind as Kind$1 } from "../lib/kind.ts";
    import type { Base } from "./shared.tsp";
    import type { Lib } from "#lib";
    "
  `);
  expect(await renderFiles(files, "api/shared.tsp")).toMatchInlineSnapshot(`
    "export type Kind = Kind$1;
    export interface Base {
      value: default_;
    }
    type Subset<A extends B, B> = A;
    type Check = Subset<"a", \`\${Kind$1}\`>;
    type Check$1 = Subset<"b", \`\${Kind$1}\`>;
    type Check$2 = Subset<\`\${Kind$1}\`, "a" | "b">;
    import type { Kind as Kind$1 } from "../lib/kind.ts";
    import type { default as default_ } from "pkg";
    "
  `);
});

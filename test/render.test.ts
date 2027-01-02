import { expect, test } from "vitest";
import { renderFiles, renderFixture, renderText } from "./render.ts";

test("models", async () => {
  await expect(await renderFixture("models")).toMatchFileSnapshot("fixtures/models/main.output.ts");
});

test("scalars follow the JSON representation", async () => {
  await expect(await renderFixture("scalars")).toMatchFileSnapshot(
    "fixtures/scalars/main.output.ts",
  );
});

test("enums and unions", async () => {
  await expect(await renderFixture("enums-and-unions")).toMatchFileSnapshot(
    "fixtures/enums-and-unions/main.output.ts",
  );
});

test("templates are expanded", async () => {
  await expect(await renderFixture("templates")).toMatchFileSnapshot(
    "fixtures/templates/main.output.ts",
  );
});

test("aliases", async () => {
  await expect(await renderFixture("aliases")).toMatchFileSnapshot(
    "fixtures/aliases/main.output.ts",
  );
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
  await expect(await renderFixture("namespaces")).toMatchFileSnapshot(
    "fixtures/namespaces/main.output.ts",
  );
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
  await expect(await renderFixture("ts-type", "api/user.tsp")).toMatchFileSnapshot(
    "fixtures/ts-type/api/user.output.ts",
  );
  await expect(await renderFixture("ts-type", "api/shared.tsp")).toMatchFileSnapshot(
    "fixtures/ts-type/api/shared.output.ts",
  );
});

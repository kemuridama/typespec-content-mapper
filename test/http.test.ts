import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { renderFixture, renderText } from "./render.ts";

test("parts of a form have the type of their content", async () => {
  await expect(await renderFixture("form-parts")).toMatchFileSnapshot(
    "fixtures/form-parts/main.output.ts",
  );
});

test("a type named File does not hide the global one", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      model File { path: string; }
      model Upload { image: TypeSpec.Http.HttpPart<TypeSpec.Http.File>; source: File; }
    `),
  ).toMatchInlineSnapshot(`
    "export interface File {
      path: string;
    }
    export interface Upload {
      image: InstanceType<typeof globalThis.File>;
      source: File;
    }
    "
  `);
});

test("@tsType replaces the type of a file", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      import "../../../lib/main.tsp";
      using Http;
      @TypeScript.tsType("Blob") model Image extends File {}
      model Upload {
        image: HttpPart<Image>;
        @TypeScript.tsType("Uint8Array") raw: HttpPart<File>;
      }
    `),
  ).toMatchInlineSnapshot(`
    "export type Image = Blob;
    export interface Upload {
      image: Image;
      raw: Uint8Array;
    }
    "
  `);
});

test("wrong values for the parts of a form are errors", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { Upload } from "./main.tsp";
      export const right: Upload = { image: new File([], "a.png"), caption: "" };
      export const wrong: Upload = { image: 1, caption: false };
    `,
    "src/main.tsp": `
      import "@typespec/http";
      using Http;
      model Upload { image: HttpPart<File>; caption: HttpPart<string>; }
    `,
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }, { lib: ["es2024", "dom"] }),
  });
  const output = await project.tsc();
  expect(output.match(/error TS\d+/g)).toEqual(["error TS2322", "error TS2322"]);
});

import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { renderText } from "./render.ts";

test("parts of a form have the type of their content", async () => {
  expect(
    await renderText(`
      import "@typespec/http";
      using Http;
      model Address { city: string; }
      model Png extends File { contentType: "image/png"; }
      model Upload {
        image: HttpPart<File>;
        png?: HttpPart<Png>;
        more: HttpPart<File>[];
        caption: HttpPart<string>;
        address: HttpPart<Address>;
        named: HttpPart<int32, #{ name: "count" }>;
      }
    `),
  ).toMatchInlineSnapshot(`
    "export interface Address {
      city: string;
    }
    export interface Png {
      contentType: "image/png";
      /**
       * The name of the file, if any.
       *
       * In file bodies, this value comes from the \`filename\` parameter of the \`Content-Disposition\` header of the response
       * or multipart payload. In JSON bodies, this value is serialized as a field in the response.
       *
       * NOTE: By default, \`filename\` cannot be sent in request payloads and can only be sent in responses and multipart
       * payloads, as the \`Content-Disposition\` header is not valid in requests. If you want to send the \`filename\` in a request,
       * you must extend the \`File\` model and override the \`filename\` property with a different location defined by HTTP metadata
       * decorators.
       */
      filename?: string;
      /**
       * The contents of the file.
       *
       * In file bodies, this value comes from the body of the request, response, or multipart payload. In JSON bodies,
       * this value is serialized as a field in the response.
       */
      contents: string;
    }
    export interface Upload {
      image: File;
      png?: File;
      more: File[];
      caption: string;
      address: Address;
      named: number;
    }
    "
  `);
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

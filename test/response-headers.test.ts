import { expect, test } from "vitest";
import { renderFiles } from "./render.ts";

const source = `
  import "@typespec/http";
  using Http;
  model Pet { name: string; }
  model Tagged { @header eTag: string; name: string; }
  @error model Limited { @statusCode _: 429; @header retryAfter: int32; message: string; }
  @route("/pets") interface Pets {
    @post create(@body pet: Pet): {
      @statusCode _: 201;
      @header location: string;
      @header("X-Total") total?: int32;
      @header contentType: "application/json";
      @body pet: Pet;
    } | Limited;
    @get read(): Tagged | null;
    @get @route("/all") list(): Tagged[];
    @delete delete(): { @statusCode _: 204; @header("X-Id") id: string };
  }
`;

const responses = (text: string) =>
  text
    .split("\n")
    .filter((line) => /^ +(output|error): /.test(line))
    .map((line) => line.trim());

test("responses have the headers that they declare", async () => {
  expect(responses(await renderFiles({ "main.tsp": source }))).toMatchInlineSnapshot(`
    [
      "output: { status: 201; body: Pet; headers: { location: string; "x-total"?: number } };",
      "error: { status: 429; body: { message: string }; headers: { "retry-after": number } };",
      "output: { status: 200; body: { name: string }; headers: { "e-tag": string } } | { status: 200; body: null };",
      "error: never;",
      "output: { status: 200; body: Tagged[] };",
      "error: never;",
      "output: { status: 204; body: undefined; headers: { "x-id": string } };",
      "error: never;",
    ]
  `);
});

test("headers can be read-only", async () => {
  const text = await renderFiles({ "main.tsp": source }, "main.tsp", { readonlyProperties: true });
  expect(text).toContain(`readonly headers: { readonly "x-id": string }`);
});

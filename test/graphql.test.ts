import { expect, test } from "vitest";
import { renderFixture, renderText, withoutOperationAliases } from "./render.ts";

test("operations have a kind and the type of the field", async () => {
  await expect(
    withoutOperationAliases(await renderFixture("graphql-operations")),
  ).toMatchFileSnapshot("fixtures/graphql-operations/main.output.ts");
});

test("operations only have the properties that are visible", async () => {
  await expect(
    withoutOperationAliases(await renderFixture("graphql-visibility")),
  ).toMatchFileSnapshot("fixtures/graphql-visibility/main.output.ts");
});

test("GraphQL operations have no route in programs that also use HTTP", async () => {
  const text = await renderText(`
    import "@typespec/graphql";
    import "@typespec/http";
    @TypeSpec.GraphQL.query op user(id: string): string;
    @TypeSpec.Http.route("/ping") op ping(): string;
  `);
  expect(withoutOperationAliases(text)).toMatchInlineSnapshot(`
    "export interface user {
      kind: "query";
      input: {
        id: string;
      };
      parsedInput: user["input"];
      output: string;
    }
    export interface ping {
      method: "get";
      path: "/ping";
      pathname: "/ping";
      input: {};
      parsedInput: ping["input"];
      output: { status: 200; body: string };
      error: never;
    }
    "
  `);
});

import { expect, test } from "vitest";
import { createFixture, tsconfig } from "./fixture.ts";
import { renderFixture } from "./render.ts";

test("makes properties readonly", async () => {
  await expect(
    await renderFixture("readonly", "main.tsp", { readonlyProperties: true }),
  ).toMatchFileSnapshot("fixtures/readonly/properties.output.ts");
});

test("makes arrays readonly", async () => {
  await expect(
    await renderFixture("readonly", "main.tsp", { readonlyArrays: true }),
  ).toMatchFileSnapshot("fixtures/readonly/arrays.output.ts");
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

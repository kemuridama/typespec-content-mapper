import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "tsdown";
import { expect, test } from "vitest";
import { typespec } from "../src/rolldown.ts";
import { createFixture } from "./fixture.ts";

test("tsdown bundles JavaScript together with declarations", async () => {
  const project = createFixture({
    "src/index.ts": `
      import type { Pet } from "./main.tsp";
      export type { Pet };
      export const greet = (pet: Pet): string => pet.name;
    `,
    "src/main.tsp": `model Pet { name: string; }`,
  });
  await build({
    config: false,
    cwd: project.dir,
    dts: { tsgo: { runExternalCode: true } },
    entry: "src/index.ts",
    logLevel: "silent",
    outDir: "out",
    plugins: [typespec()],
  });
  const read = (extension: string) => {
    const name = readdirSync(join(project.dir, "out")).find((file) => file.endsWith(extension));
    return readFileSync(join(project.dir, "out", name!), "utf8");
  };
  expect(read(".d.mts")).toContain("interface Pet {\n  name: string;\n}");
  expect(read("index.mjs")).toContain("pet.name");
  expect(read("index.mjs")).not.toContain("tsp");
});

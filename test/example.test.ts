import { cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import { createFixture } from "./fixture.ts";

test("the example type checks", async () => {
  const project = createFixture({});
  const example = resolve(import.meta.dirname, "../examples/basic");
  for (const name of ["src", "tsconfig.json"]) {
    cpSync(join(example, name), join(project.dir, name), { recursive: true });
  }
  expect(await project.tsc()).toBe("");
});

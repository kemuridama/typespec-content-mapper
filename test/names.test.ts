import { expect, test } from "vitest";
import { renderFixture } from "./render.ts";

test("names that are the same in TypeScript stay apart", async () => {
  await expect(await renderFixture("colliding-names")).toMatchFileSnapshot(
    "fixtures/colliding-names/main.output.ts",
  );
  await expect(await renderFixture("colliding-names", "other.tsp")).toMatchFileSnapshot(
    "fixtures/colliding-names/other.output.ts",
  );
});

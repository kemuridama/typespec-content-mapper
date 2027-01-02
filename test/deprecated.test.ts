import { expect, test } from "vitest";
import { renderFixture } from "./render.ts";

test("#deprecated becomes @deprecated", async () => {
  await expect(await renderFixture("deprecated")).toMatchFileSnapshot(
    "fixtures/deprecated/main.output.ts",
  );
});

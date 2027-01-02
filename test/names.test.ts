import { expect, test } from "vitest";
import { renderFiles } from "./render.ts";

test("names that are the same in TypeScript stay apart", async () => {
  const files = {
    "main.tsp": `
      import "./other.tsp";
      model \`a-b\` { x: string; }
      model a_b { y: \`a-b\`; }
      model \`a b\` { z: a_b; }
      namespace \`n-1\` { model \`c-d\` { x: string; } }
      namespace n_1 { model c_d { x: string; } }
      namespace \`n-1\` { model c_d { x: \`c-d\`; } }
    `,
    "other.tsp": "model Other { a: `a-b`; b: `n-1`.`c-d`; }",
  };
  expect(await renderFiles(files)).toMatchInlineSnapshot(`
    "export interface a_b_ {
      x: string;
    }
    export interface a_b {
      y: a_b_;
    }
    export interface a_b__ {
      z: a_b;
    }
    export namespace n_1_ {
      export interface c_d_ {
        x: string;
      }
    }
    export namespace n_1 {
      export interface c_d {
        x: string;
      }
    }
    export namespace n_1_ {
      export interface c_d {
        x: c_d_;
      }
    }
    "
  `);
  expect(await renderFiles(files, "other.tsp")).toMatchInlineSnapshot(`
    "export interface Other {
      a: a_b_;
      b: n_1_.c_d_;
    }
    import type { a_b_, n_1_ } from "./main.tsp";
    "
  `);
});

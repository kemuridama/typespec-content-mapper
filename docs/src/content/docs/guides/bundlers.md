---
title: tsdown and Rolldown
description: Build JavaScript and declaration files that use .tsp files.
---

To build JavaScript and declaration files together, add the plugin of this package. Without it, the
bundler reads `.tsp` files as JavaScript and fails.

```ts
// tsdown.config.ts
import { defineConfig } from "tsdown";
import { typespec } from "typespec-content-mapper/rolldown";

export default defineConfig({
  entry: "./src/index.ts",
  dts: { tsgo: { runExternalCode: true } },
  plugins: [typespec()],
});
```

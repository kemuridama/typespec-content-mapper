---
title: Limitations
description: What does not work, or not as you may expect.
---

- While a `.tsp` file has an error, `tsc` does not report the type errors of your other files, as with
  a syntax error in a `.ts` file. More errors can show up once you fix it.
- Unsaved changes to a `.tsp` file only affect the types of that file. Save it to update the files
  that depend on it.
- Go to definition on a property that is spread from another file leads to the spread.
- Tools that run the type checker themselves without `--runExternalCode` cannot load `.tsp` files.

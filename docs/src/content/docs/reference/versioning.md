---
title: Versioning
description: Which changes to the generated types are breaking.
---

From 1.0.0 on, this package follows [semantic versioning](https://semver.org). Until then, anything can
change between releases.

The types that it generates are part of what the version covers. When the same `.tsp` files give other
types, and that can cause type errors in code that was right before, the change comes in a major version.

The exception is a type that was wrong, because it did not match what TypeSpec or this documentation
describes. Such a fix can come in a patch version, even if it causes type errors.

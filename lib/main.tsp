import "../dist/decorators.js";

using TypeSpec.Reflection;

namespace TypeScript;

/**
 * Represents the target as an existing TypeScript type when a `.tsp` file is imported from TypeScript.
 *
 * This only changes the type. Values are not converted.
 *
 * @param type A TypeScript type expression, such as `"Date"` or `"Brand<string, 'PetId'>"`.
 * @param from Module that exports the first name in `type`. A relative path starts at the file where
 * the decorator is written. Leave it out for global types.
 *
 * @example
 * ```typespec
 * @tsType("Kind", "../lib/kind.ts")
 * enum Kind { MEMBER: "member", ADMIN: "admin" }
 *
 * @@tsType(TypeSpec.utcDateTime, "Date");
 * ```
 */
extern dec tsType(
  target: Scalar | Model | Enum | Union | ModelProperty,
  type: valueof string,
  from?: valueof string
);

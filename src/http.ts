import type { Program, Type } from "@typespec/compiler";

/** `@typespec/http`, or `undefined` when the project does not use it. */
const http = await import("@typespec/http").catch((error: NodeJS.ErrnoException) => {
  if (error.code === "ERR_MODULE_NOT_FOUND") return undefined;
  throw error;
});

/** The type inside of `HttpPart<T>`, or `undefined` for any other type. */
export function httpPartType(program: Program, type: Type): Type | undefined {
  return http?.getHttpPart(program, type)?.type;
}

/** Whether `type` is the `File` model of `@typespec/http` or extends it. */
export function isHttpFile(program: Program, type: Type): boolean {
  return http?.isOrExtendsHttpFile(program, type) ?? false;
}

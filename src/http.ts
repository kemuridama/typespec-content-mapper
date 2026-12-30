import type { ModelProperty, Operation, Program, Type } from "@typespec/compiler";
import type { HttpOperation } from "@typespec/http";

/** `@typespec/http`, or `undefined` when the project does not use it. */
const http = await import("@typespec/http").catch((error: NodeJS.ErrnoException) => {
  if (error.code === "ERR_MODULE_NOT_FOUND") return undefined;
  throw error;
});

/** The type inside of `HttpPart<T>`, or `undefined` for any other type. */
export function httpPartType(program: Program, type: Type): Type | undefined {
  return http?.getHttpPart(program, type)?.type;
}

/** Whether `property` only says which format the body has. */
export function isContentType(program: Program, property: ModelProperty): boolean {
  if (!http?.isHeader(program, property)) return false;
  return http.getHeaderFieldName(program, property).toLowerCase() === "content-type";
}

/** How `operation` is sent, or `undefined` when the program does not import `@typespec/http`. */
export function httpOperation(program: Program, operation: Operation): HttpOperation | undefined {
  const std = program.getGlobalNamespaceType().namespaces.get("TypeSpec");
  if (!std?.namespaces.has("Http")) return undefined;
  // The problems it can return are already part of the diagnostics of the program.
  return http?.getHttpOperation(program, operation)[0];
}

/** Whether `type` is the `File` model of `@typespec/http` or extends it. */
export function isHttpFile(program: Program, type: Type): boolean {
  return http?.isOrExtendsHttpFile(program, type) ?? false;
}

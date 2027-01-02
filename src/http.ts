import type { ModelProperty, Operation, Program, Type } from "@typespec/compiler";
import type { HttpOperation, Visibility } from "@typespec/http";
import type { GraphQLKind } from "./graphql.ts";
import { optional } from "./optional.ts";

export type { Visibility };

/** `@typespec/http`, or `undefined` when the project does not use it. */
const http = await optional(import("@typespec/http"));

/** The type inside of `HttpPart<T>`, or `undefined` for any other type. */
export const httpPartType = (program: Program, type: Type): Type | undefined =>
  http?.getHttpPart(program, type)?.type;

/** Whether `property` only says which format the body has. */
export const isContentType = (program: Program, property: ModelProperty): boolean => {
  if (!http?.isHeader(program, property)) return false;
  return http.getHeaderFieldName(program, property).toLowerCase() === "content-type";
};

/** How `operation` is sent, or `undefined` when the program does not import `@typespec/http`. */
export const httpOperation = (
  program: Program,
  operation: Operation,
): HttpOperation | undefined => {
  const std = program.getGlobalNamespaceType().namespaces.get("TypeSpec");
  if (!std?.namespaces.has("Http")) return undefined;
  // The problems it can return are already part of the diagnostics of the program.
  return http?.getHttpOperation(program, operation)[0];
};

/** Whether `type` is the `File` model of `@typespec/http` or extends it. */
export const isHttpFile = (program: Program, type: Type): boolean =>
  http?.isOrExtendsHttpFile(program, type) ?? false;

/** The visibility of what clients send to `operation`, without flags that are not about visibility. */
export const requestVisibility = (
  program: Program,
  { operation, verb }: HttpOperation,
): Visibility => http!.resolveRequestVisibility(program, operation, verb) & http!.Visibility.All;

/** Whether `@patch(#{ implicitOptionality: true })` makes the body of `operation` optional. */
export const hasImplicitOptionality = (
  program: Program,
  { operation, verb }: HttpOperation,
): boolean =>
  (http!.resolveRequestVisibility(program, operation, verb) & http!.Visibility.Patch) !== 0;

/** The visibility of what servers respond with. */
export const responseVisibility = (): Visibility => http!.Visibility.Read;

/** The visibility of the parameters of a GraphQL operation, like `@typespec/graphql` has it. */
export const graphqlVisibility = (kind: GraphQLKind): Visibility => {
  const { Create, Query, Read, Update } = http!.Visibility;
  if (kind === "mutation") return Create | Update;
  return Read | Query;
};

/** Whether `@typespec/http` is installed, which everything about visibility needs. */
export const hasVisibility = http !== undefined;

export const isVisible = (
  program: Program,
  property: ModelProperty,
  visibility: Visibility,
): boolean => http!.isVisible(program, property, visibility);

/** What to add to the name of a type with this visibility, such as `Create`. */
export const visibilitySuffix = (visibility: Visibility): string =>
  http!.getVisibilitySuffix(visibility) || "None";

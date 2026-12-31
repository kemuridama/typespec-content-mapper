import type { Operation } from "@typespec/compiler";
import { libraryDecorator } from "./library.ts";

export type GraphQLKind = "query" | "mutation" | "subscription";

/** Which type of the schema has `operation` as a field, when a decorator says so. */
export const graphqlKind = (operation: Operation): GraphQLKind | undefined =>
  libraryDecorator(operation, "TypeSpec.GraphQL", ["query", "mutation", "subscription"])?.name;

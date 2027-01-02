import type { Operation, Program } from "@typespec/compiler";
import type { HttpOperation } from "@typespec/http";
import { graphqlKind } from "./graphql.ts";
import {
  graphqlVisibility,
  hasImplicitOptionality,
  hasVisibility,
  httpOperation,
  requestVisibility,
  responseVisibility,
  type Visibility,
} from "./http.ts";
import { methodKind } from "./protobuf.ts";

/** What the protocol of an operation says about it. */
export interface Protocol {
  /** How the operation is sent, when that is over plain HTTP. */
  http?: HttpOperation | undefined;
  /** What kind of operation it is, in protocols that have more than one. */
  kind?: string;
  /** The visibility of the parameters, or `undefined` for all properties. */
  input?: Visibility | undefined;
  /** Whether all properties in the body of the request are optional. */
  isPatch?: boolean;
  /** The visibility of the result, or `undefined` for all properties. */
  output?: Visibility | undefined;
}

export const protocolOf = (program: Program, operation: Operation): Protocol => {
  // Every operation has a route in programs that use HTTP, so what a decorator says comes first.
  const method = methodKind(operation);
  if (method) return { kind: method };
  const kind = graphqlKind(operation);
  if (kind) {
    // `@typespec/graphql` depends on `@typespec/http`, but not every package manager enforces that.
    if (!hasVisibility) return { kind };
    return { input: graphqlVisibility(kind), kind, output: responseVisibility() };
  }
  const http = httpOperation(program, operation);
  if (!http) return {};
  return {
    http,
    input: requestVisibility(program, http),
    isPatch: hasImplicitOptionality(program, http),
    output: responseVisibility(),
  };
};

/** The members of the type of an operation, in the order they are written. */
export const operationMembers = ({ http, kind }: Protocol): string[] => {
  if (http) return ["method", "path", "pathname", "input", "parsedInput", "output", "error"];
  return [...(kind ? ["kind"] : []), "input", "parsedInput", "output"];
};

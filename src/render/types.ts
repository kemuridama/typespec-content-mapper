import {
  getDiscriminatedUnion,
  isNullType,
  isStdNamespace,
  type Model,
  type Program,
  type Scalar,
  type Type,
} from "@typespec/compiler";
import { getTsType } from "../decorators.ts";

export const isBuiltIn = (scalar: Scalar): boolean =>
  scalar.namespace !== undefined && isStdNamespace(scalar.namespace);

/** The built-in scalar that `scalar` is or extends. Built-in ones extend each other as well. */
export const closestBuiltIn = (scalar: Scalar): Scalar => {
  let current = scalar;
  while (current.baseScalar && !isBuiltIn(current)) current = current.baseScalar;
  return current;
};

const indexerOf = (model: Model): Model["indexer"] => {
  for (let current: Model | undefined = model; current; current = current.baseModel) {
    if (current.indexer) return current.indexer;
  }
  return undefined;
};

/** The element type when `model` is an array. */
export const elementType = (model: Model): Type | undefined => {
  const indexer = indexerOf(model);
  return indexer?.key.name === "integer" ? indexer.value : undefined;
};

/** The value type when `model` accepts additional properties. */
export const additionalType = (model: Model): Type | undefined => {
  const indexer = indexerOf(model);
  return indexer?.key.name === "string" ? indexer.value : undefined;
};

export const hasProperty = (model: Model, name: string): boolean => {
  for (let current: Model | undefined = model; current; current = current.baseModel) {
    if (current.properties.has(name)) return true;
  }
  return false;
};

/**
 * The closest scalar that `scalar` extends with a TypeScript type of its own. Built-in scalars do
 * not inherit from each other: `int32` extends `int64`, but only one of them is a `bigint`.
 */
export const mappedScalar = (program: Program, scalar: Scalar): Scalar | undefined => {
  for (let current: Scalar | undefined = scalar; current; current = current.baseScalar) {
    if (getTsType(program, current)) return current;
    if (isBuiltIn(current)) return undefined;
  }
  return undefined;
};

/** Whether `type` is a union with `null`, directly or in a union inside of it. */
export const isNullable = (program: Program, type: Type): boolean => {
  if (type.kind !== "Union" || getDiscriminatedUnion(program, type)[0]) return false;
  return [...type.variants.values()].some(
    (variant) => isNullType(variant.type) || isNullable(program, variant.type),
  );
};

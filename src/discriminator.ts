import {
  getDiscriminatedUnionFromInheritance,
  getDiscriminator,
  getSourceLocation,
  type Model,
  normalizePath,
  type Program,
  type Type,
} from "@typespec/compiler";
import { SyntaxKind } from "./ast.ts";
import { declarationPath, declaredPaths, tsName } from "./names.ts";

/** The models that a model with `@discriminator` stands for. */
export interface InheritanceUnion {
  /** The name of the union, or `undefined` when the `.tsp` file declares something else as that. */
  name: string | undefined;
  members: Model[];
}

/** The union of the models that extend `type`, if it has `@discriminator` and there are any. */
export const inheritanceUnion = (program: Program, type: Type): InheritanceUnion | undefined => {
  if (type.kind !== "Model" || type.node?.kind !== SyntaxKind.ModelStatement) return undefined;
  const discriminator = getDiscriminator(program, type);
  if (!discriminator) return undefined;
  const [{ variants }] = getDiscriminatedUnionFromInheritance(program, type, discriminator);
  if (variants.size === 0) return undefined;
  const name = tsName(`${type.node.id.sv}Union`);
  const path = [...declarationPath(type.node).slice(0, -1), name].join(".");
  const file = normalizePath(getSourceLocation(type.node).file.path);
  return {
    members: [...new Set(variants.values())],
    name: declaredPaths(program, file).has(path) ? undefined : name,
  };
};

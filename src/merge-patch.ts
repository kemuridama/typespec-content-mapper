import { isTemplateDeclarationOrInstance, type Program, type Type } from "@typespec/compiler";
import { SyntaxKind } from "./ast.ts";

/**
 * The declared type that `type` is a changed copy of, or `undefined` when it is not a copy.
 * `MergePatchUpdate<T>` of `@typespec/http` makes those, and they still have the node of the original.
 */
export const patchedFrom = (program: Program, type: Type): Type | undefined => {
  if (type.kind !== "Model" && type.kind !== "Union") return undefined;
  // Only what has a name is always the same type for the same node.
  const kind = type.node?.kind;
  if (kind !== SyntaxKind.ModelStatement && kind !== SyntaxKind.UnionStatement) return undefined;
  if (isTemplateDeclarationOrInstance(type)) return undefined;
  const declared = program.checker.getTypeForNode(type.node!);
  return declared === type ? undefined : declared;
};

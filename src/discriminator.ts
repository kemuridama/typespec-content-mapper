import {
  getDiscriminator,
  isTemplateDeclaration,
  isTemplateInstance,
  type Model,
  type Program,
  type Type,
} from "@typespec/compiler";
import { getTsType } from "./decorators.ts";
import { filePathOf } from "./location.ts";
import { patchedFrom } from "./merge-patch.ts";
import { baseText, type DeclarationNode, declarationPath, declaredPaths, tsName } from "./names.ts";

/**
 * The models that `type` stands for, if it has `@discriminator` and there are models that extend
 * it. The type of such a model is a union of them.
 */
export const discriminatedModels = (program: Program, type: Type): Model[] | undefined => {
  if (type.kind !== "Model" || getTsType(program, type)) return undefined;
  const discriminator = getDiscriminator(program, type);
  // A merge patch only has the properties of the model itself.
  if (!discriminator || patchedFrom(program, type)) return undefined;
  const members = new Set<Model>();
  const visit = (model: Model, isInherited: boolean) => {
    for (const derived of model.derivedModels) {
      if (isTemplateDeclaration(derived)) continue;
      const hasValue = isInherited || derived.properties.has(discriminator.propertyName);
      // An instance of a template is only what other models extend.
      if (hasValue && !isTemplateInstance(derived)) members.add(derived);
      else visit(derived, hasValue);
    }
  };
  visit(type, false);
  return members.size > 0 ? [...members] : undefined;
};

/** The name for the properties of a model that is a union, which the models in it extend. */
export const baseNameOf = (program: Program, node: DeclarationNode): string => {
  const declared = declaredPaths(program, filePathOf(node));
  const scope = declarationPath(node).slice(0, -1);
  let name = tsName(`${baseText(node)}Base`);
  // A type that is declared in the `.tsp` file keeps its name.
  while (declared.has([...scope, name].join("."))) name += "_";
  return name;
};

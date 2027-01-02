import {
  getSourceLocation,
  isTemplateDeclarationOrInstance,
  type Model,
  type ModelProperty,
  navigateProgram,
  normalizePath,
  type Program,
  type Type,
} from "@typespec/compiler";
import { SyntaxKind } from "./ast.ts";
import { getTsType } from "./decorators.ts";
import { discriminatedModels } from "./discriminator.ts";
import { httpPartType, isVisible, type Visibility, visibilitySuffix } from "./http.ts";
import { isProjectFile } from "./location.ts";
import { patchedFrom } from "./merge-patch.ts";
import { baseText, declarationPath, declaredPaths, tsName } from "./names.ts";
import { protocolOf } from "./operation.ts";
import { streamOf } from "./stream.ts";

/**
 * What `@visibility` leaves of the types that operations use. A type that loses a property, itself
 * or somewhere inside of it, gets a variant with a name of its own, such as `PetCreate`.
 */
export class Visibilities {
  readonly #program: Program;
  /** Whether a type loses a property, by visibility. */
  readonly #affected = new Map<Visibility, Map<Type, boolean>>();
  readonly #variants = new Map<Type, Map<Visibility, string>>();
  /** Names that are declared in each file, together with the namespaces around them. */
  readonly #declared = new Map<string, Set<string>>();

  constructor(program: Program) {
    this.#program = program;
    const seen = new Map<Visibility, Set<Type>>();
    const visit = (type: Type, visibility: Visibility) => {
      const visited = seen.get(visibility) ?? new Set();
      seen.set(visibility, visited);
      for (const reached of this.#reachable(type, visibility, visited)) {
        if (this.isAffected(reached, visibility)) this.#addVariant(reached, visibility);
      }
    };
    navigateProgram(program, {
      operation: (operation) => {
        const { http, input, output } = protocolOf(program, operation);
        if (input !== undefined) visit(operation.parameters, input);
        if (output === undefined) return;
        visit(operation.returnType, output);
        for (const { body } of http?.responses.flatMap(({ responses }) => responses) ?? []) {
          const stream = body && streamOf(program, body);
          if (!stream) continue;
          const types = "item" in stream ? [stream.item] : stream.events.map(({ data }) => data);
          for (const type of types) visit(type, output);
        }
      },
    });
  }

  /** Whether `type` has a property inside of it that is not there with `visibility`. */
  isAffected(type: Type, visibility: Visibility): boolean {
    const known = this.#affected.get(visibility) ?? new Map<Type, boolean>();
    this.#affected.set(visibility, known);
    const cached = known.get(type);
    if (cached !== undefined) return cached;
    const visited = new Set<Type>();
    for (const reached of this.#reachable(type, visibility, visited)) {
      const loses =
        known.get(reached) ??
        (reached.kind === "Model" &&
          this.#propertiesOf(reached).some((p) => !isVisible(this.#program, p, visibility)));
      if (loses) {
        known.set(type, true);
        return true;
      }
    }
    // Everything that was reached cannot reach more than `type` itself does.
    for (const reached of visited) known.set(reached, false);
    return false;
  }

  /** The names of the variants of `type`. */
  variantsOf(type: Type): ReadonlyMap<Visibility, string> {
    return this.#variants.get(type) ?? new Map();
  }

  /** `type` and the types inside of it, except for those that are in `visited` already. */
  *#reachable(type: Type, visibility: Visibility, visited: Set<Type>): Generator<Type> {
    const queue = [type];
    for (let next = queue.pop(); next; next = queue.pop()) {
      if (visited.has(next)) continue;
      visited.add(next);
      yield next;
      queue.push(...this.#inside(next, visibility));
    }
  }

  #inside(type: Type, visibility: Visibility): Type[] {
    // Only TypeScript knows what is inside of a type of `@tsType`.
    if (getTsType(this.#program, type)) return [];
    const part = httpPartType(this.#program, type);
    if (part) return [part];
    switch (type.kind) {
      case "Model": {
        const visible = (property: ModelProperty) => isVisible(this.#program, property, visibility);
        const members = discriminatedModels(this.#program, type);
        if (members) return members;
        let base = type.baseModel;
        // Extending such a model does not include the other models in its union.
        while (base && discriminatedModels(this.#program, base)) base = base.baseModel;
        return [
          ...this.#propertiesOf(type).filter(visible),
          ...(base ? [base] : []),
          ...(type.indexer ? [type.indexer.value] : []),
        ];
      }
      case "Union":
        return [...type.variants.values()];
      case "ModelProperty":
      case "UnionVariant":
        return [type.type];
      case "Tuple":
        return type.values;
      default:
        return [];
    }
  }

  /** The properties of `model` and of the models it extends that are a union themselves. */
  #propertiesOf(model: Model): ModelProperty[] {
    // The models in the union have the properties, including those of `model`.
    if (discriminatedModels(this.#program, model)) return [];
    const properties = [...model.properties.values()];
    let base = model.baseModel;
    while (base && discriminatedModels(this.#program, base)) {
      properties.push(...base.properties.values());
      base = base.baseModel;
    }
    return properties;
  }

  #addVariant(type: Type, visibility: Visibility): void {
    if (type.kind !== "Model" && type.kind !== "Union") return;
    const { node } = type;
    if (node?.kind !== SyntaxKind.ModelStatement && node?.kind !== SyntaxKind.UnionStatement) {
      return;
    }
    if (isTemplateDeclarationOrInstance(type) || patchedFrom(this.#program, type)) return;
    const { file } = getSourceLocation(node);
    if (!isProjectFile(this.#program, file)) return;
    const name = tsName(`${baseText(node)}${visibilitySuffix(visibility)}`);
    const path = [...declarationPath(node).slice(0, -1), name].join(".");
    const declared = this.#declaredIn(normalizePath(file.path));
    // A type that is declared in the `.tsp` file keeps its name.
    if (declared.has(path)) return;
    declared.add(path);
    const variants = this.#variants.get(type) ?? new Map<Visibility, string>();
    this.#variants.set(type, variants.set(visibility, name));
  }

  #declaredIn(file: string): Set<string> {
    let declared = this.#declared.get(file);
    if (!declared) {
      declared = declaredPaths(this.#program, file);
      this.#declared.set(file, declared);
    }
    return declared;
  }
}

const cache = new WeakMap<Program, Visibilities>();

/** The visibilities of `program`, which all of its files share. */
export const visibilitiesOf = (program: Program): Visibilities => {
  const visibilities = cache.get(program) ?? new Visibilities(program);
  cache.set(program, visibilities);
  return visibilities;
};

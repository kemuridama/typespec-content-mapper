import {
  getSourceLocation,
  isTemplateDeclarationOrInstance,
  type ModelProperty,
  navigateProgram,
  normalizePath,
  type Program,
  type Type,
} from "@typespec/compiler";
import { type Node, SyntaxKind } from "./ast.ts";
import { getTsType } from "./decorators.ts";
import {
  httpOperation,
  httpPartType,
  isVisible,
  requestVisibility,
  responseVisibility,
  type Visibility,
  visibilitySuffix,
} from "./http.ts";
import { type DeclarationNode, declarationPath, fileItems, type Item, tsName } from "./names.ts";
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
        const http = httpOperation(program, operation);
        if (!http) return;
        visit(operation.parameters, requestVisibility(program, http));
        visit(operation.returnType, responseVisibility());
        for (const { body } of http.responses.flatMap(({ responses }) => responses)) {
          const stream = body && streamOf(program, body);
          if (!stream) continue;
          const types = "item" in stream ? [stream.item] : stream.events.map(({ data }) => data);
          for (const type of types) visit(type, responseVisibility());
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
          [...reached.properties.values()].some((p) => !isVisible(this.#program, p, visibility)));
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
        return [
          ...[...type.properties.values()].filter(visible),
          ...(type.baseModel ? [type.baseModel] : []),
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

  #addVariant(type: Type, visibility: Visibility): void {
    if (type.kind !== "Model" && type.kind !== "Union") return;
    const { node } = type;
    if (node?.kind !== SyntaxKind.ModelStatement && node?.kind !== SyntaxKind.UnionStatement) {
      return;
    }
    if (isTemplateDeclarationOrInstance(type)) return;
    const { file } = getSourceLocation(node);
    if (this.#program.getSourceFileLocationContext(file).type !== "project") return;
    const name = tsName(`${node.id.sv}${visibilitySuffix(visibility)}`);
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
      declared = new Set();
      this.#declared.set(file, declared);
      const script = this.#program.sourceFiles.get(file);
      if (script)
        addPaths(
          declared,
          fileItems(script, () => true),
        );
    }
    return declared;
  }
}

const addPaths = (paths: Set<string>, items: Item[]): void => {
  for (const item of items) {
    const node: Node = "items" in item ? item.node : item;
    paths.add(declarationPath(node as DeclarationNode).join("."));
    if ("items" in item) addPaths(paths, item.items);
  }
};

const cache = new WeakMap<Program, Visibilities>();

/** The visibilities of `program`, which all of its files share. */
export const visibilitiesOf = (program: Program): Visibilities => {
  const visibilities = cache.get(program) ?? new Visibilities(program);
  cache.set(program, visibilities);
  return visibilities;
};

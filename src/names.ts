import type { Enum, Model, Scalar, Union } from "@typespec/compiler";
import {
  SyntaxKind,
  type EnumStatementNode,
  type ModelStatementNode,
  type NamespaceStatementNode,
  type Node,
  type ScalarStatementNode,
  type TypeSpecScriptNode,
  type UnionStatementNode,
} from "./ast.ts";

/** A type that can be declared by name, and so exported from its file. */
export type NamedType = Model | Scalar | Enum | Union;

export type DeclarationNode =
  | ModelStatementNode
  | ScalarStatementNode
  | EnumStatementNode
  | UnionStatementNode;

/** A namespace block, which becomes a TypeScript namespace. */
export interface NamespaceBlock {
  node: NamespaceStatementNode;
  items: Item[];
}

export type Item = DeclarationNode | NamespaceBlock;

/** Exported declarations of a file in source order. A file-level `namespace X;` adds no nesting. */
export function fileItems(script: TypeSpecScriptNode): Item[] {
  return script.statements.flatMap(nodeItems);
}

function nodeItems(node: Node): Item[] {
  switch (node.kind) {
    case SyntaxKind.ModelStatement:
    case SyntaxKind.UnionStatement:
    case SyntaxKind.ScalarStatement:
      // A template has no type of its own until it is instantiated.
      return node.templateParameters.length > 0 ? [] : [node];
    case SyntaxKind.EnumStatement:
      return [node];
    case SyntaxKind.NamespaceStatement: {
      if (node.statements === undefined) return [];
      const children = [node.statements].flat() as Node[];
      const items = children.flatMap(nodeItems);
      return items.length > 0 ? [{ node, items }] : [];
    }
    default:
      return [];
  }
}

/** Where a declaration lives inside its generated module, such as `["Admin", "User"]`. */
export function declarationPath(node: DeclarationNode): string[] {
  const path = [tsName(node.id.sv)];
  for (let parent: Node | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.kind === SyntaxKind.NamespaceStatement) path.unshift(tsName(parent.id.sv));
  }
  return path;
}

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

/** Names that TypeScript does not accept for an interface, a type alias or a namespace. */
const RESERVED = new Set(
  [
    "any await bigint boolean break case catch class const continue debugger default delete do",
    "else enum export extends false finally for function if implements import in instanceof",
    "interface let never new null number object package private protected public return static",
    "string super switch symbol this throw true try typeof undefined unknown var void while with",
    "yield",
  ].flatMap((line) => line.split(" ")),
);

/** The TypeScript name for a TypeSpec name, which can be any text when quoted with backticks. */
export function tsName(name: string): string {
  if (RESERVED.has(name)) return `${name}_`;
  if (IDENTIFIER.test(name)) return name;
  const replaced = name.replace(/[^\p{ID_Continue}$]/gu, "_");
  return IDENTIFIER.test(replaced) ? replaced : `_${replaced}`;
}

export function propertyKey(name: string): string {
  return IDENTIFIER.test(name) ? name : JSON.stringify(name);
}

/** The names in scope in one generated module. */
export class ModuleNames {
  /** Names declared directly in each namespace, by namespace path. */
  readonly #scopes = new Map<string, Set<string>>();
  readonly #used = new Set<string>();
  readonly #imports = new Map<string, Map<string, string>>();

  constructor(items: Item[]) {
    this.#declare(items, []);
  }

  #declare(items: Item[], path: string[]): void {
    const key = path.join(".");
    const scope = this.#scopes.get(key) ?? new Set();
    this.#scopes.set(key, scope);
    for (const item of items) {
      const name = tsName(("items" in item ? item.node : item).id.sv);
      scope.add(name);
      this.#used.add(name);
      if ("items" in item) this.#declare(item.items, [...path, name]);
    }
  }

  /** Reserves a name that is not used anywhere in the module. */
  unique(base: string): string {
    let name = base;
    for (let i = 1; this.#used.has(name); i++) name = `${base}$${i}`;
    this.#used.add(name);
    return name;
  }

  /** The local name for `name` imported from `specifier`. */
  import(specifier: string, name: string): string {
    const names = this.#imports.get(specifier) ?? new Map<string, string>();
    this.#imports.set(specifier, names);
    const local = names.get(name) ?? this.unique(name);
    names.set(name, local);
    return local;
  }

  /**
   * The shortest way to write a declaration of this module from inside the namespace `from`, or
   * `undefined` when the namespaces in between declare the same names.
   */
  resolve(path: string[], from: string[]): string | undefined {
    let shared = 0;
    while (shared < path.length - 1 && shared < from.length && path[shared] === from[shared]) {
      shared++;
    }
    for (let depth = shared; depth >= 0; depth--) {
      const inner = from.slice(depth).map((_, i) => from.slice(0, depth + i + 1).join("."));
      const shadowed = inner.some((scope) => this.#scopes.get(scope)?.has(path[depth]!));
      if (!shadowed) return path.slice(depth).join(".");
    }
    return undefined;
  }

  importStatements(): string {
    let text = "";
    for (const [specifier, names] of this.#imports) {
      const list = [...names].map(([name, local]) =>
        name === local ? name : `${name} as ${local}`,
      );
      text += `import type { ${list.join(", ")} } from ${JSON.stringify(specifier)};\n`;
    }
    return text;
  }
}

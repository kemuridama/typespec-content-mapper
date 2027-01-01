import type { Enum, Model, Program, Scalar, Union } from "@typespec/compiler";
import {
  type AliasStatementNode,
  type EnumStatementNode,
  type InterfaceStatementNode,
  type ModelStatementNode,
  type NamespaceStatementNode,
  type Node,
  type OperationStatementNode,
  type ScalarStatementNode,
  SyntaxKind,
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

/** Operations, which are exported but never referred to by other types. */
export type OperationsNode = OperationStatementNode | InterfaceStatementNode;

/** A namespace block, which becomes a TypeScript namespace. */
export interface NamespaceBlock {
  node: NamespaceStatementNode;
  items: Item[];
}

export type Item = DeclarationNode | OperationsNode | AliasStatementNode | NamespaceBlock;

export const isOperations = (item: Item): item is OperationsNode =>
  !("items" in item) &&
  (item.kind === SyntaxKind.OperationStatement || item.kind === SyntaxKind.InterfaceStatement);

/**
 * Exported declarations of a file in source order. A file-level `namespace X;` adds no nesting.
 * An `alias` can also stand for something that is not a type, which `isTypeAlias` tells apart.
 */
export const fileItems = (
  script: TypeSpecScriptNode,
  isTypeAlias: (node: AliasStatementNode) => boolean,
): Item[] => script.statements.flatMap((node) => nodeItems(node, isTypeAlias));

const nodeItems = (node: Node, isTypeAlias: (node: AliasStatementNode) => boolean): Item[] => {
  switch (node.kind) {
    case SyntaxKind.ModelStatement:
    case SyntaxKind.UnionStatement:
    case SyntaxKind.ScalarStatement:
    case SyntaxKind.OperationStatement:
    case SyntaxKind.InterfaceStatement:
      // A template has no type of its own until it is instantiated.
      return node.templateParameters.length > 0 ? [] : [node];
    case SyntaxKind.EnumStatement:
      return [node];
    case SyntaxKind.AliasStatement:
      return node.templateParameters.length === 0 && isTypeAlias(node) ? [node] : [];
    case SyntaxKind.NamespaceStatement: {
      if (node.statements === undefined) return [];
      const children = [node.statements].flat() as Node[];
      const items = children.flatMap((child) => nodeItems(child, isTypeAlias));
      return items.length > 0 ? [{ items, node }] : [];
    }
    default:
      return [];
  }
};

/** Where a declaration lives inside its generated module, such as `["Admin", "User"]`. */
export const declarationPath = (node: DeclarationNode | OperationsNode): string[] => {
  const path = [tsName(node.id.sv)];
  for (let parent: Node | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.kind === SyntaxKind.NamespaceStatement) path.unshift(tsName(parent.id.sv));
  }
  return path;
};

/** The paths of everything that `file` declares, joined with dots. */
export const declaredPaths = (program: Program, file: string): Set<string> => {
  const paths = new Set<string>();
  const add = (items: Item[]) => {
    for (const item of items) {
      const node: Node = "items" in item ? item.node : item;
      paths.add(declarationPath(node as DeclarationNode).join("."));
      if ("items" in item) add(item.items);
    }
  };
  const script = program.sourceFiles.get(file);
  if (script) add(fileItems(script, () => true));
  return paths;
};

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
export const tsName = (name: string): string => {
  if (RESERVED.has(name)) return `${name}_`;
  if (IDENTIFIER.test(name)) return name;
  const replaced = name.replace(/[^\p{ID_Continue}$]/gu, "_");
  return IDENTIFIER.test(replaced) ? replaced : `_${replaced}`;
};

/** Joins names in PascalCase: `GroupsDeleteInput` for `Groups`, `delete` and `input`. */
export const pascalCase = (...names: string[]): string => {
  const words = names.flatMap((name) => name.split(/[^\p{ID_Continue}$]+/u));
  return tsName(words.map((word) => word.replace(/^./u, (first) => first.toUpperCase())).join(""));
};

export const propertyKey = (name: string): string =>
  IDENTIFIER.test(name) ? name : JSON.stringify(name);

export interface ImportedName {
  name: string;
  local: string;
}

/** The names in scope in one generated module. */
export class ModuleNames {
  /** Names declared directly in each namespace, by namespace path. */
  readonly #scopes = new Map<string, Set<string>>();
  readonly #used = new Set<string>();
  /** Imported names by module specifier. */
  readonly imports = new Map<string, ImportedName[]>();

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

  /** Adds an export to the namespace `path`. Returns `false` when that already has the name. */
  declare(name: string, path: string[]): boolean {
    const scope = this.#scopes.get(path.join("."))!;
    if (scope.has(name)) return false;
    scope.add(name);
    this.#used.add(name);
    return true;
  }

  /** Reserves a name that is not used anywhere in the module. */
  unique(base: string): string {
    let name = base;
    for (let i = 1; this.#used.has(name); i++) name = `${base}$${i}`;
    this.#used.add(name);
    return name;
  }

  /** Imports `name` from `specifier`, unless it already is. */
  import(specifier: string, name: string): ImportedName {
    const names = this.imports.get(specifier) ?? [];
    this.imports.set(specifier, names);
    let imported = names.find((existing) => existing.name === name);
    if (!imported) {
      imported = { local: this.unique(tsName(name)), name };
      names.push(imported);
    }
    return imported;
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
}

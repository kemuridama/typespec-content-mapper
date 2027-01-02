import {
  getSourceLocation,
  isTemplateDeclarationOrInstance,
  normalizePath,
  type Program,
  type SourceFile,
  type Type,
} from "@typespec/compiler";
import type { PositionEncoding } from "ts-content-mapper";
import { SyntaxKind } from "../ast.ts";
import { filePathOf, isProjectFile } from "../location.ts";
import { patchedFrom } from "../merge-patch.ts";
import { fileItems, type Item, ModuleNames } from "../names.ts";
import { type RenderOptions, renderOptionsOf } from "../options.ts";
import { type Visibilities, visibilitiesOf } from "../visibility.ts";
import { Output } from "./output.ts";

/** Private types that a module can need, in the order they are written. */
const HELPERS = {
  Inherited: "<T, K> = { [P in keyof T & K]: T[P] }",
  // Generic, because TypeScript turns the whole template into `string` with the conditional inside.
  PathValue: "<T> = T extends string | number | boolean ? T : T extends undefined ? never : string",
} as const;

type Helper = keyof typeof HELPERS;

/** The generated module for one `.tsp` file, and what everything that writes to it shares. */
export class RenderedModule {
  readonly program: Program;
  /** Path of the `.tsp` file. */
  readonly file: string;
  readonly options: Required<RenderOptions>;
  readonly items: Item[];
  readonly names: ModuleNames;
  readonly output: Output;
  readonly visibilities: Visibilities;
  /** The names of the helpers that are used. */
  readonly #helpers = new Map<Helper, string>();

  constructor(program: Program, file: string, encoding: PositionEncoding, options?: RenderOptions) {
    const script = program.sourceFiles.get(file)!;
    this.program = program;
    this.file = file;
    this.options = renderOptionsOf(options);
    this.items = fileItems(script, (node) => {
      const { kind } = program.checker.getTypeForNode(node);
      // Operations are not a type that something else could have.
      return kind !== "Operation" && kind !== "Interface" && kind !== "Namespace";
    });
    this.names = new ModuleNames(this.items);
    this.output = new Output(file, script.file.text, encoding);
    this.visibilities = visibilitiesOf(program);
  }

  /** The name of a helper type, which the module declares once something asks for it. */
  helper(helper: Helper): string {
    const name = this.#helpers.get(helper) ?? this.names.unique(helper);
    this.#helpers.set(helper, name);
    return name;
  }

  writeHelpers(): void {
    for (const helper of Object.keys(HELPERS) as Helper[]) {
      const name = this.#helpers.get(helper);
      if (name) this.output.append(`type ${name}${HELPERS[helper]};\n`);
    }
  }

  /** Whether `type` is written in the file of this module. */
  has(type: Type): boolean {
    return type.node !== undefined && filePathOf(type.node) === this.file;
  }

  /**
   * Whether `type` is exported from the module of its file. Types of libraries are not, so that
   * declaration files never point into `node_modules`.
   */
  isExported(type: Type): boolean {
    if (!type.node || !isDeclaration(type.node.kind)) return false;
    if (isTemplateDeclarationOrInstance(type) || patchedFrom(this.program, type)) return false;
    return this.isProjectFile(getSourceLocation(type.node).file);
  }

  /** Whether `file` gets a module that others can import. This file always does. */
  isProjectFile(file: SourceFile): boolean {
    return normalizePath(file.path) === this.file || isProjectFile(this.program, file);
  }
}

const isDeclaration = (kind: SyntaxKind): boolean =>
  kind === SyntaxKind.ModelStatement ||
  kind === SyntaxKind.ScalarStatement ||
  kind === SyntaxKind.EnumStatement ||
  kind === SyntaxKind.UnionStatement;

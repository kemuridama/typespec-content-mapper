import {
  type Model,
  type ModelProperty,
  type Namespace,
  type Program,
  type Type,
} from "@typespec/compiler";
import {
  type MappedCodeBuilder,
  type PositionEncoding,
  SpanMapFeature,
  stringIndexToPosition,
} from "ts-content-mapper";
import { type AliasStatementNode, type Node, SyntaxKind } from "./ast.ts";
import { getTsType } from "./decorators.ts";
import { baseNameOf, discriminatedModels } from "./discriminator.ts";
import {
  type DeclarationNode,
  isOperations,
  type Item,
  type ModuleNames,
  type NamedType,
  type NamespaceBlock,
  tsName,
} from "./names.ts";
import type { RenderOptions } from "./options.ts";
import { externalMessage, isInPackage } from "./protobuf.ts";
import { Assertions } from "./render/assertions.ts";
import { Imports } from "./render/imports.ts";
import { RenderedModule } from "./render/module.ts";
import { ObjectWriter } from "./render/object-writer.ts";
import { OperationWriter } from "./render/operation-writer.ts";
import { type Output, TYPE_NAME_FEATURES } from "./render/output.ts";
import { unionOf } from "./render/text.ts";
import { TypeText } from "./render/type-text.ts";
import { additionalType, elementType } from "./render/types.ts";

export interface RenderedFile {
  builder: MappedCodeBuilder;
  /** Converts an index in the `.tsp` text to the position encoding of the protocol. */
  position: (index: number) => number;
}

/**
 * Renders the types declared in `file` as a TypeScript module. The one of `entrypoint` also exports
 * all operations of the program together.
 */
export const render = (
  program: Program,
  file: string,
  encoding: PositionEncoding,
  options?: RenderOptions,
  entrypoint?: string,
): RenderedFile => {
  const module = new RenderedModule(program, file, encoding, options);
  new Renderer(module).render({ isEntrypoint: file === entrypoint });
  const { builder } = module.output;
  return {
    builder,
    position: (index) => stringIndexToPosition(builder.originalText, index, encoding),
  };
};

/** Writes the declarations of a module, and everything that they turn out to need. */
class Renderer {
  readonly #module: RenderedModule;
  readonly #program: Program;
  readonly #names: ModuleNames;
  readonly #output: Output;
  readonly #imports: Imports;
  readonly #types: TypeText;
  readonly #objects: ObjectWriter;
  readonly #assertions: Assertions;
  readonly #operations: OperationWriter;
  /** Whether the names of `Omit` and `Pick` are free, once a variant needs them. */
  #hasUtilities: boolean | undefined;
  /** Name of the type parameter in variants, once it is needed. */
  #key: string | undefined;

  constructor(module: RenderedModule) {
    this.#module = module;
    this.#program = module.program;
    this.#names = module.names;
    this.#output = module.output;
    this.#imports = new Imports(module);
    this.#types = new TypeText(module, this.#imports);
    this.#objects = new ObjectWriter(module, this.#types);
    this.#assertions = new Assertions(module, this.#imports, this.#types);
    this.#operations = new OperationWriter(module, this.#types, this.#objects);
  }

  render({ isEntrypoint }: { isEntrypoint: boolean }): void {
    const { items } = this.#module;
    // All names come before anything is written, because they can hide others.
    this.#declareVariants(items, []);
    this.#operations.declareAliases(items, []);
    if (isEntrypoint) this.#operations.addAll();

    this.#writeItems(items, []);
    this.#operations.writeAll();
    this.#types.writeAliases();
    this.#module.writeHelpers();
    this.#assertions.write();
    this.#imports.write();
    this.#output.append("export {};\n");
  }

  #declareVariants(items: Item[], scope: string[]): void {
    for (const item of items) {
      if ("items" in item) {
        this.#declareVariants(item.items, [...scope, tsName(item.node.id.sv)]);
      } else {
        const type = this.#program.checker.getTypeForNode(item);
        // An alias has the type that it stands for, which another declaration writes.
        if (type.node !== item) continue;
        for (const name of this.#module.visibilities.variantsOf(type).values()) {
          this.#names.declare(name, scope);
        }
        if (type.kind === "Model" && discriminatedModels(this.#program, type)) {
          this.#names.declare(baseNameOf(this.#program, item as DeclarationNode), scope);
        }
      }
    }
  }

  #writeItems(items: Item[], scope: string[]): void {
    const indent = "  ".repeat(scope.length);
    for (const item of items) {
      if ("items" in item) {
        this.#output.append(`${indent}export namespace `);
        this.#output.writeName(item.node.id, tsName(item.node.id.sv), TYPE_NAME_FEATURES);
        this.#output.append(" {\n");
        this.#writeItems(item.items, [...scope, tsName(item.node.id.sv)]);
        this.#output.append(`${indent}}\n`);
      } else {
        const write = () => this.#writeItem(item, scope, indent);
        this.#types.seenWith(undefined, write, isInPackage(this.#namespaceOf(item)));
      }
    }
  }

  #writeItem(item: Exclude<Item, NamespaceBlock>, scope: string[], indent: string): void {
    if (isOperations(item)) this.#operations.write(item, scope, indent);
    else if (item.kind === SyntaxKind.AliasStatement) this.#writeAlias(item, scope, indent);
    else this.#writeDeclaration(item, scope, indent);
  }

  #namespaceOf(node: Node): Namespace | undefined {
    let parent = node.parent;
    while (parent && parent.kind !== SyntaxKind.NamespaceStatement) {
      // A `namespace X;` at the top of a file is next to what is in it.
      if (parent.kind === SyntaxKind.TypeSpecScript) parent = parent.inScopeNamespaces[0];
      else parent = parent.parent;
    }
    return parent && (this.#program.checker.getTypeForNode(parent) as Namespace);
  }

  #writeDeclaration(node: DeclarationNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node) as NamedType;
    this.#objects.writeDoc(type, indent);
    const tsType = getTsType(this.#program, type);
    if (tsType?.from !== undefined) this.#assertions.checkLiterals(type, tsType);
    const isUnion = discriminatedModels(this.#program, type) !== undefined;
    if (type.kind === "Model" && isUnion) {
      const name = baseNameOf(this.#program, node);
      this.#objects.writeHead(node, indent, name, SpanMapFeature.Definition);
      this.#writeObjectBody(type, scope, indent);
      this.#objects.writeDoc(type, indent);
    }
    const isObject = type.kind === "Model" && !elementType(type) && !externalMessage(type);
    if (isObject && !tsType && !isUnion) {
      this.#objects.writeHead(node, indent);
      this.#writeObjectBody(type, scope, indent);
    } else {
      this.#output.append(`${indent}export type `);
      this.#output.writeName(node.id, tsName(node.id.sv), TYPE_NAME_FEATURES);
      this.#output.write(` = ${this.#types.definition(type, scope)};\n`);
    }
    for (const [visibility, name] of this.#module.visibilities.variantsOf(type)) {
      this.#objects.writeDoc(type, indent);
      this.#output.append(`${indent}export type `);
      this.#output.writeName(node.id, name, SpanMapFeature.Definition);
      const text = this.#types.seenWith(visibility, () => this.#variant(type, scope));
      this.#output.write(` = ${text};\n`);
    }
  }

  /**
   * What the current visibility leaves of an exported type. Based on that type rather than written
   * out, so that renaming a property reaches both.
   */
  #variant(type: NamedType, scope: string[]): string {
    if (type.kind !== "Model" || elementType(type) || discriminatedModels(this.#program, type)) {
      return this.#types.definition(type, scope);
    }
    // An index signature has to cover the other properties, and `Omit` would drop those.
    if (additionalType(type)) return this.#types.definition(type, scope);
    this.#hasUtilities ??= ["Omit", "Pick"].every((name) => this.#names.unique(name) === name);
    if (!this.#hasUtilities) return this.#types.definition(type, scope);

    const { visibility } = this.#types;
    const [all, properties] = this.#types.seenWith(undefined, () => [
      this.#types.reference(type, scope),
      this.#types.objectShape(type, false).properties,
    ]);
    const omitted: string[] = [];
    const changed: string[] = [];
    for (const property of properties) {
      const isLeft = this.#types.isVisible(property);
      if (isLeft && !this.#module.visibilities.isAffected(this.#valueOf(property), visibility!)) {
        continue;
      }
      const name = JSON.stringify(this.#types.propertyName(property));
      omitted.push(name);
      if (!isLeft) continue;
      this.#key ??= this.#names.unique("K");
      const text = this.#types.propertyText(property, scope);
      changed.push(` & { [${this.#key} in keyof Pick<${all}, ${name}>]: ${text} }`);
    }
    return `Omit<${all}, ${unionOf(omitted)}>${changed.join("")}`;
  }

  /** What decides the type of `property`: itself when it has `@tsType`, or else its type. */
  #valueOf(property: ModelProperty): Type {
    return getTsType(this.#program, property) ? property : property.type;
  }

  #writeObjectBody(model: Model, scope: string[], indent: string): void {
    const shape = this.#types.objectShape(model, true);
    if (shape.base) {
      const base = this.#types.baseName(shape.base, scope);
      if (this.#module.options.declarationKind === "type") {
        this.#output.write(` ${base} &`);
        this.#assertions.checkOverrides(shape.base, shape.properties, model);
      } else {
        this.#output.write(` extends ${base}`);
      }
    }
    this.#output.append(" {\n");
    this.#objects.writeMembers(shape, model, scope, `${indent}  `);
    this.#objects.writeEnd(indent);
  }

  /** An `alias` only exists as a name: other types refer to what it stands for. */
  #writeAlias(node: AliasStatementNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node);
    // The compiler only knows the documentation of the type that the alias stands for.
    const docs = node.docs?.flatMap(({ content }) => content.map(({ text }) => text));
    this.#output.writeDoc(docs?.join("\n"), this.#objects.deprecation(node), indent);
    this.#output.append(`${indent}export type `);
    this.#output.writeName(node.id, tsName(node.id.sv), TYPE_NAME_FEATURES);
    this.#output.write(` = ${this.#types.text(type, scope)};\n`);
  }
}

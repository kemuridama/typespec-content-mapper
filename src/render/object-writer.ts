import {
  getDeprecationDetails,
  getDoc,
  type Model,
  type ModelProperty,
  type Program,
  type Type,
} from "@typespec/compiler";
import { SpanMapFeature } from "ts-content-mapper";
import { type AliasStatementNode, type Node, SyntaxKind } from "../ast.ts";
import { type DeclarationNode, declaredName, type OperationsNode, propertyKey } from "../names.ts";
import type { RenderedModule } from "./module.ts";
import { type Output, TYPE_NAME_FEATURES } from "./output.ts";
import type { ObjectShape, TypeText } from "./type-text.ts";

/** Writes declarations of object types, with mappings from their names and properties. */
export class ObjectWriter {
  readonly #module: RenderedModule;
  readonly #program: Program;
  readonly #types: TypeText;
  readonly #output: Output;

  constructor(module: RenderedModule, types: TypeText) {
    this.#module = module;
    this.#program = module.program;
    this.#types = types;
    this.#output = module.output;
  }

  /** Starts the declaration of an object type, up to and including its name. */
  writeHead(
    node: DeclarationNode | OperationsNode,
    indent: string,
    name = declaredName(node),
    features = TYPE_NAME_FEATURES,
  ): void {
    this.#output.append(`${indent}export ${this.#module.options.declarationKind} `);
    this.#output.writeName(node.id, name, features);
    if (this.#module.options.declarationKind === "type") this.#output.append(" =");
  }

  writeEnd(indent: string): void {
    this.#output.append(
      this.#module.options.declarationKind === "type" ? `${indent}};\n` : `${indent}}\n`,
    );
  }

  /** Writes the properties of `model`. With `required`, none of them is optional. */
  writeMembers(
    shape: ObjectShape,
    model: Model,
    scope: string[],
    indent: string,
    required = false,
  ): void {
    for (const property of shape.properties) {
      this.writeDoc(this.#types.documentedBy(property), indent);
      this.#output.append(`${indent}${this.#types.propertyModifier}`);
      this.#writePropertyKey(property, model);
      this.#output.write(
        `${this.#types.isOptional(property) && !required ? "?" : ""}: ${this.#types.propertyText(property, scope)};\n`,
      );
    }
    if (shape.additional) {
      this.#output.write(`${indent}${this.#types.indexSignature(shape, scope)};\n`);
    }
  }

  #writePropertyKey(property: ModelProperty, model: Model): void {
    const key = propertyKey(this.#types.propertyName(property));
    // The field of a `oneof` has the node of its variant.
    const node = property.node as Node | undefined;
    // A property that comes from another file has no position in this one.
    const hasId = node?.kind === SyntaxKind.ModelProperty || node?.kind === SyntaxKind.UnionVariant;
    if (hasId && node.id && this.#module.has(property)) {
      this.#output.writeName(node.id, key);
    } else {
      const source = this.#sourceOf(property, model);
      if (source) {
        this.#output.builder.appendAtom(key, source.pos, source.end, SpanMapFeature.Definition);
      } else {
        this.#output.append(key);
      }
    }
  }

  /** The `...Source` or `is Source` of `model` that brings in a property of another file. */
  #sourceOf(property: ModelProperty, model: Model): Node | undefined {
    if (model.node?.kind !== SyntaxKind.ModelStatement) return undefined;
    const sources: Node[] = model.node.properties.flatMap((node) =>
      node.kind === SyntaxKind.ModelSpreadProperty ? node.target : [],
    );
    if (model.node.is) sources.push(model.node.is);
    return sources.find((node) => {
      const type = this.#program.checker.getTypeForNode(node);
      return (
        type.kind === "Model" && type.properties.get(property.name) === property.sourceProperty
      );
    });
  }

  writeDoc(type: Type, indent: string): void {
    this.#output.writeDoc(getDoc(this.#program, type), this.deprecation(type), indent);
  }

  /** The message of `#deprecated`. */
  deprecation(target: Type | AliasStatementNode): string | undefined {
    return getDeprecationDetails(this.#program, target)?.message;
  }
}
